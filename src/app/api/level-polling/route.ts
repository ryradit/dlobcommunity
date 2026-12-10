import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import crypto from 'crypto';
import {
  PollBadgeId,
  PollPlayerCardData,
  PollTier,
  TIER_SCORE_MAP,
  scoreToOvr,
  scoreToTier,
  upgradeAvatarUrl,
} from '@/lib/levelPollingConfig';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

const FALLBACK_VOTES_KEY = 'dlob_level_polling_votes';
const EXTRA_BADGES_KEY = 'dlob_level_polling_extra_badges';

// Short-lived in-memory cache for match stats so rapid votes/loads stay snappy
let cachedMatchStats: {
  at: number;
  data: Record<string, { totalMatches: number; wins: number }>;
} | null = null;
const MATCH_STATS_TTL_MS = 60_000;

const VALID_TIERS: PollTier[] = ['S', 'A', 'B', 'C', 'FUN'];
const VALID_BADGES: PollBadgeId[] = ['smash', 'defense', 'netting', 'carry', 'hype'];

interface StoredVote {
  id: string;
  voter_key: string;
  voter_user_id: string | null;
  voter_name: string | null;
  target_member_id: string;
  target_member_name: string;
  branch_id: string;
  tier: PollTier;
  badge: PollBadgeId | null;
  badges?: PollBadgeId[] | null;
  is_self_vote: boolean;
  created_at: string;
  updated_at: string;
}

function getSupabaseAdmin() {
  return createClient(supabaseUrl, supabaseServiceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

function isMissingVotesTableError(err: any): boolean {
  if (!err) return false;
  const msg = String(err.message || err.details || '').toLowerCase();
  const code = String(err.code || '');
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    (msg.includes('player_level_votes') &&
      (msg.includes('does not exist') || msg.includes('schema cache') || msg.includes('could not find')))
  );
}

function isMissingBadgesColumnError(err: any): boolean {
  if (!err) return false;
  const msg = String(err.message || err.details || '').toLowerCase();
  const code = String(err.code || '');
  return (
    code === '42703' ||
    code === 'PGRST204' ||
    (msg.includes('badges') && (msg.includes('column') || msg.includes('schema cache') || msg.includes('does not exist')))
  );
}

function sanitizeBadges(input: unknown, fallbackSingle?: unknown): PollBadgeId[] {
  const arr: PollBadgeId[] = [];
  if (Array.isArray(input)) {
    for (const item of input) {
      if (typeof item === 'string' && VALID_BADGES.includes(item as PollBadgeId)) {
        if (!arr.includes(item as PollBadgeId)) arr.push(item as PollBadgeId);
      }
      if (arr.length >= 2) break;
    }
  }
  if (
    arr.length === 0 &&
    typeof fallbackSingle === 'string' &&
    VALID_BADGES.includes(fallbackSingle as PollBadgeId)
  ) {
    arr.push(fallbackSingle as PollBadgeId);
  }
  return arr;
}

async function readFallbackVotes(supabaseAdmin: ReturnType<typeof getSupabaseAdmin>): Promise<StoredVote[]> {
  const { data } = await supabaseAdmin
    .from('app_settings')
    .select('value')
    .eq('key', FALLBACK_VOTES_KEY)
    .maybeSingle();

  if (!data?.value) return [];
  try {
    const parsed = JSON.parse(data.value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function writeFallbackVotes(
  supabaseAdmin: ReturnType<typeof getSupabaseAdmin>,
  votes: StoredVote[]
) {
  const { error } = await supabaseAdmin
    .from('app_settings')
    .upsert(
      {
        key: FALLBACK_VOTES_KEY,
        value: JSON.stringify(votes),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'key' }
    );
  if (error) throw error;
}

async function readExtraBadgesMap(
  supabaseAdmin: ReturnType<typeof getSupabaseAdmin>
): Promise<Record<string, PollBadgeId[]>> {
  const { data } = await supabaseAdmin
    .from('app_settings')
    .select('value')
    .eq('key', EXTRA_BADGES_KEY)
    .maybeSingle();

  if (!data?.value) return {};
  try {
    const parsed = JSON.parse(data.value);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

async function writeExtraBadgesMap(
  supabaseAdmin: ReturnType<typeof getSupabaseAdmin>,
  map: Record<string, PollBadgeId[]>
) {
  await supabaseAdmin
    .from('app_settings')
    .upsert(
      {
        key: EXTRA_BADGES_KEY,
        value: JSON.stringify(map),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'key' }
    );
}

async function loadAllVotes(supabaseAdmin: ReturnType<typeof getSupabaseAdmin>): Promise<{
  votes: StoredVote[];
  extraBadgesMap: Record<string, PollBadgeId[]>;
  storageMode: 'table' | 'fallback';
}> {
  const [tableRes, extraBadgesMap] = await Promise.all([
    supabaseAdmin.from('player_level_votes').select('*'),
    readExtraBadgesMap(supabaseAdmin),
  ]);

  if (tableRes.error && isMissingVotesTableError(tableRes.error)) {
    const fallback = await readFallbackVotes(supabaseAdmin);
    return { votes: fallback, extraBadgesMap, storageMode: 'fallback' };
  }
  if (tableRes.error) throw tableRes.error;

  return {
    votes: (tableRes.data || []) as StoredVote[],
    extraBadgesMap,
    storageMode: 'table',
  };
}

async function resolveOptionalUser(req: NextRequest, supabaseAdmin: ReturnType<typeof getSupabaseAdmin>) {
  const authHeader = req.headers.get('authorization');
  if (!authHeader) return null;
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!token) return null;
  const { data: { user } } = await supabaseAdmin.auth.getUser(token);
  return user || null;
}

// GET /api/level-polling?branch=all|dlob-pusat|dlob-cikupa&voterKey=...
export async function GET(req: NextRequest) {
  try {
    if (!supabaseUrl || !supabaseServiceKey) {
      return NextResponse.json({ error: 'Database service not configured' }, { status: 500 });
    }

    const supabaseAdmin = getSupabaseAdmin();
    const searchParams = req.nextUrl.searchParams;
    const branch = searchParams.get('branch') || 'all';
    const rawVoterKey = (searchParams.get('voterKey') || '').trim();
    const authUser = await resolveOptionalUser(req, supabaseAdmin);
    const effectiveVoterKey = authUser ? `user:${authUser.id}` : rawVoterKey;

    const useCachedStats =
      cachedMatchStats !== null && Date.now() - cachedMatchStats.at < MATCH_STATS_TTL_MS;

    const [profilesRes, matchesRes, votesRes] = await Promise.all([
      supabaseAdmin
        .from('profiles')
        .select('id, full_name, avatar_url, branch_id, can_switch_branch, is_active, is_test_account')
        .eq('is_active', true)
        .order('full_name', { ascending: true }),
      useCachedStats
        ? Promise.resolve({ data: null, error: null })
        : supabaseAdmin
            .from('matches')
            .select('team1_player1, team1_player2, team2_player1, team2_player2, winner')
            .limit(2000),
      loadAllVotes(supabaseAdmin),
    ]);

    if (profilesRes.error) throw profilesRes.error;

    let statMap: Record<string, { totalMatches: number; wins: number }>;
    if (useCachedStats && cachedMatchStats) {
      statMap = cachedMatchStats.data;
    } else {
      statMap = {};
      const addMatchStat = (name: string | null | undefined, won: boolean) => {
        const key = (name || '').trim().toLowerCase();
        if (!key) return;
        if (!statMap[key]) statMap[key] = { totalMatches: 0, wins: 0 };
        statMap[key].totalMatches += 1;
        if (won) statMap[key].wins += 1;
      };

      (matchesRes.data || []).forEach((m: any) => {
        const t1Won = m.winner === 'team1';
        const t2Won = m.winner === 'team2';
        addMatchStat(m.team1_player1, t1Won);
        addMatchStat(m.team1_player2, t1Won);
        addMatchStat(m.team2_player1, t2Won);
        addMatchStat(m.team2_player2, t2Won);
      });

      cachedMatchStats = { at: Date.now(), data: statMap };
    }

    const { votes: allVotes, extraBadgesMap } = votesRes;

    const resolveVoteBadges = (v: StoredVote): PollBadgeId[] => {
      if (Array.isArray(v.badges) && v.badges.length > 0) {
        return sanitizeBadges(v.badges);
      }
      const key = `${v.voter_key}::${v.target_member_id}`;
      if (extraBadgesMap[key] && extraBadgesMap[key].length > 0) {
        return sanitizeBadges(extraBadgesMap[key]);
      }
      return sanitizeBadges(undefined, v.badge);
    };

    const seenNames = new Set<string>();
    const filteredProfiles = (profilesRes.data || []).filter((p: any) => {
      if (p.is_test_account) return false;
      const cleanName = (p.full_name || '').trim();
      if (!cleanName) return false;
      const lower = cleanName.toLowerCase();
      if (seenNames.has(lower)) return false;

      const pBranch = p.branch_id || 'dlob-pusat';
      if (branch === 'dlob-cikupa' && pBranch !== 'dlob-cikupa' && !p.can_switch_branch) {
        return false;
      }
      if (branch === 'dlob-pusat' && pBranch !== 'dlob-pusat' && !p.can_switch_branch) {
        return false;
      }

      seenNames.add(lower);
      return true;
    });

    const votesByTarget: Record<string, StoredVote[]> = {};
    const distinctVoters = new Set<string>();
    let totalCommunityVotes = 0;

    allVotes.forEach((v) => {
      if (!votesByTarget[v.target_member_id]) votesByTarget[v.target_member_id] = [];
      votesByTarget[v.target_member_id].push(v);
      if (!v.is_self_vote) {
        distinctVoters.add(v.voter_key);
        totalCommunityVotes += 1;
      }
    });

    const players: PollPlayerCardData[] = filteredProfiles.map((p: any) => {
      const name = p.full_name.trim();
      const stats = statMap[name.toLowerCase()] || { totalMatches: 0, wins: 0 };
      const winRate = stats.totalMatches > 0 ? Math.round((stats.wins / stats.totalMatches) * 100) : 0;

      const targetVotes = votesByTarget[p.id] || [];
      const communityVotes = targetVotes.filter((v) => !v.is_self_vote);
      const selfVote = targetVotes.find((v) => v.is_self_vote);

      const tierCounts: Record<PollTier, number> = { S: 0, A: 0, B: 0, C: 0, FUN: 0 };
      const badgeCounts: Record<PollBadgeId, number> = {
        smash: 0,
        defense: 0,
        netting: 0,
        carry: 0,
        hype: 0,
      };

      let scoreSum = 0;
      communityVotes.forEach((v) => {
        if (VALID_TIERS.includes(v.tier)) {
          tierCounts[v.tier] += 1;
          scoreSum += TIER_SCORE_MAP[v.tier];
        }
        const vBadges = resolveVoteBadges(v);
        vBadges.forEach((b) => {
          badgeCounts[b] += 1;
        });
      });

      const totalVotes = communityVotes.length;
      const avgScore = totalVotes > 0 ? Number((scoreSum / totalVotes).toFixed(2)) : null;
      const consensusTier = avgScore !== null ? scoreToTier(avgScore) : 'UNRATED';
      const ovr = avgScore !== null ? scoreToOvr(avgScore) : null;

      const sortedBadges = (Object.keys(badgeCounts) as PollBadgeId[])
        .map((id) => ({ id, count: badgeCounts[id] }))
        .filter((item) => item.count > 0)
        .sort((a, b) => b.count - a.count);

      const topBadge = sortedBadges[0]?.id || null;
      const topBadgeCount = sortedBadges[0]?.count || 0;
      const topBadges = sortedBadges.slice(0, 2);

      const myVoteRow = effectiveVoterKey
        ? communityVotes.find(
            (v) => v.voter_key === effectiveVoterKey || (rawVoterKey && v.voter_key === rawVoterKey)
          )
        : undefined;

      const myBadges = myVoteRow ? resolveVoteBadges(myVoteRow) : [];

      return {
        id: p.id,
        name,
        avatarUrl: upgradeAvatarUrl(p.avatar_url),
        branchId: p.branch_id || 'dlob-pusat',
        canSwitchBranch: Boolean(p.can_switch_branch),
        totalMatches: stats.totalMatches,
        wins: stats.wins,
        winRate,
        totalVotes,
        avgScore,
        ovr,
        consensusTier,
        tierCounts,
        badgeCounts,
        topBadge,
        topBadgeCount,
        topBadges,
        selfTier: selfVote ? selfVote.tier : null,
        myVote: myVoteRow
          ? { tier: myVoteRow.tier, badge: myBadges[0] || null, badges: myBadges }
          : null,
      };
    });

    players.sort((a, b) => a.name.localeCompare(b.name, 'id'));

    const mySelfVote = effectiveVoterKey
      ? allVotes.find(
          (v) =>
            v.is_self_vote &&
            (v.voter_key === effectiveVoterKey || (rawVoterKey && v.voter_key === rawVoterKey))
        )
      : null;

    return NextResponse.json({
      players,
      stats: {
        totalPlayers: players.length,
        totalVoters: distinctVoters.size,
        totalVotesCast: totalCommunityVotes,
        ratedPlayers: players.filter((p) => p.totalVotes > 0).length,
      },
      mySelfVote: mySelfVote
        ? { targetMemberId: mySelfVote.target_member_id, tier: mySelfVote.tier }
        : null,
      currentUserId: authUser?.id || null,
      storageMode: votesRes.storageMode,
    });
  } catch (err: any) {
    console.error('[API Level Polling GET] Error:', err);
    return NextResponse.json(
      { error: err?.message || 'Gagal memuat data polling level' },
      { status: 500 }
    );
  }
}

// POST /api/level-polling — cast or update a vote (tier + up to 2 optional badges)
export async function POST(req: NextRequest) {
  try {
    if (!supabaseUrl || !supabaseServiceKey) {
      return NextResponse.json({ error: 'Database service not configured' }, { status: 500 });
    }

    const supabaseAdmin = getSupabaseAdmin();
    const authUser = await resolveOptionalUser(req, supabaseAdmin);
    const body = await req.json();

    const targetMemberId = String(body.targetMemberId || '').trim();
    const targetMemberName = String(body.targetMemberName || '').trim();
    const tier = body.tier as PollTier;
    const branchId = body.branchId === 'dlob-cikupa' ? 'dlob-cikupa' : 'dlob-pusat';
    const rawVoterKey = String(body.voterKey || '').trim();
    const voterName = body.voterName ? String(body.voterName).trim().slice(0, 60) : null;

    if (!targetMemberId || !targetMemberName) {
      return NextResponse.json({ error: 'Data pemain tidak valid' }, { status: 400 });
    }
    if (!VALID_TIERS.includes(tier)) {
      return NextResponse.json({ error: 'Tier tidak valid' }, { status: 400 });
    }

    const voterKey = authUser
      ? `user:${authUser.id}`
      : rawVoterKey || `anon:${crypto.randomUUID()}`;

    const isSelfVote = Boolean(body.isSelfVote) || (authUser !== null && authUser.id === targetMemberId);
    const badges = isSelfVote ? [] : sanitizeBadges(body.badges, body.badge);
    const primaryBadge = badges[0] || null;
    const nowIso = new Date().toISOString();

    const baseRecord: StoredVote = {
      id: crypto.randomUUID(),
      voter_key: voterKey,
      voter_user_id: authUser?.id || null,
      voter_name: voterName,
      target_member_id: targetMemberId,
      target_member_name: targetMemberName,
      branch_id: branchId,
      tier,
      badge: primaryBadge,
      badges,
      is_self_vote: isSelfVote,
      created_at: nowIso,
      updated_at: nowIso,
    };

    // Try upserting with badges column first
    const { error } = await supabaseAdmin
      .from('player_level_votes')
      .upsert(baseRecord, { onConflict: 'voter_key,target_member_id' });

    if (error && isMissingBadgesColumnError(error)) {
      // Table exists without `badges` column yet — save primary badge in table & full array in extra badges map
      const { badges: _omit, ...withoutBadgesCol } = baseRecord;
      const { error: retryErr } = await supabaseAdmin
        .from('player_level_votes')
        .upsert(withoutBadgesCol, { onConflict: 'voter_key,target_member_id' });
      if (retryErr) throw retryErr;

      const extraMap = await readExtraBadgesMap(supabaseAdmin);
      const mapKey = `${voterKey}::${targetMemberId}`;
      if (badges.length > 0) {
        extraMap[mapKey] = badges;
      } else {
        delete extraMap[mapKey];
      }
      await writeExtraBadgesMap(supabaseAdmin, extraMap);
      return NextResponse.json({ success: true, vote: baseRecord, storageMode: 'table' });
    }

    if (error && isMissingVotesTableError(error)) {
      const existing = await readFallbackVotes(supabaseAdmin);
      const idx = existing.findIndex(
        (v) =>
          v.voter_key === voterKey &&
          v.target_member_id === targetMemberId &&
          v.is_self_vote === isSelfVote
      );
      if (idx !== -1) {
        existing[idx] = {
          ...existing[idx],
          tier,
          badge: primaryBadge,
          badges,
          voter_name: voterName || existing[idx].voter_name,
          updated_at: nowIso,
        };
      } else {
        existing.push(baseRecord);
      }
      await writeFallbackVotes(supabaseAdmin, existing);
      return NextResponse.json({ success: true, vote: baseRecord, storageMode: 'fallback' });
    }

    if (error) throw error;
    return NextResponse.json({ success: true, vote: baseRecord, storageMode: 'table' });
  } catch (err: any) {
    console.error('[API Level Polling POST] Error:', err);
    return NextResponse.json(
      { error: err?.message || 'Gagal menyimpan suara' },
      { status: 500 }
    );
  }
}
