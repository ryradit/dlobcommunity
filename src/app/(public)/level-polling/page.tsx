'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowDownAZ,
  Award,
  Check,
  ChevronLeft,
  ChevronRight,
  Grid3X3,
  RotateCw,
  Search,
  Share2,
  Sparkles,
  Trophy,
  UserCheck,
  X,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import LevelPlayerCard from '@/components/LevelPlayerCard';
import {
  DisplayTier,
  POLL_BADGES,
  POLL_TIERS,
  PollBadgeId,
  PollPlayerCardData,
  PollTier,
  getBadgeMeta,
  getTierMeta,
} from '@/lib/levelPollingConfig';

type BranchFilter = 'all' | 'dlob-pusat' | 'dlob-cikupa';
type ActiveTab = 'list' | 'tierlist';
type SortMode = 'alpha' | 'ovr';

const LIGHT_WAVE_INTERVAL_MS = 60_000;
const VOTER_KEY_STORAGE = 'dlob_level_poll_voter_key';

/** Silent background 60-second light-wave scheduler — zero UI badges & zero per-second re-renders */
function SilentLightWaveScheduler({ onWaveTrigger }: { onWaveTrigger: () => void }) {
  useEffect(() => {
    const initialTimer = setTimeout(() => {
      onWaveTrigger();
    }, 1500);

    const interval = setInterval(() => {
      onWaveTrigger();
    }, LIGHT_WAVE_INTERVAL_MS);

    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
    };
  }, [onWaveTrigger]);

  return null;
}

function getOrCreateVoterKey(): string {
  if (typeof window === 'undefined') return '';
  let key = window.localStorage.getItem(VOTER_KEY_STORAGE);
  if (!key) {
    key = `guest:${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(VOTER_KEY_STORAGE, key);
  }
  return key;
}

export default function LevelPollingPublicPage() {
  const { user } = useAuth();

  // Data state
  const [players, setPlayers] = useState<PollPlayerCardData[]>([]);
  const [stats, setStats] = useState({
    totalPlayers: 0,
    totalVoters: 0,
    totalVotesCast: 0,
    ratedPlayers: 0,
  });
  const [loading, setLoading] = useState(true);
  const [branchFilter, setBranchFilter] = useState<BranchFilter>('all');
  const [activeTab, setActiveTab] = useState<ActiveTab>('list');
  const [sortMode, setSortMode] = useState<SortMode>('alpha');

  // List filter & search state
  const [searchQuery, setSearchQuery] = useState('');
  const [tierFilter, setTierFilter] = useState<'ALL' | DisplayTier>('ALL');
  const [letterFilter, setLetterFilter] = useState<string>('ALL');

  // Voter identity & self-assessment state
  const [voterKey, setVoterKey] = useState('');
  const [mySelfVote, setMySelfVote] = useState<{ targetMemberId: string; tier: PollTier } | null>(
    null
  );
  const [showSelfModal, setShowSelfModal] = useState(false);
  const [selfSelectedPlayerId, setSelfSelectedPlayerId] = useState('');
  const [selfSearch, setSelfSearch] = useState('');
  const [savingSelf, setSavingSelf] = useState(false);

  // Selected player card modal (Polling + 3D Flip + PNG/WA)
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const [selectedBadges, setSelectedBadges] = useState<PollBadgeId[]>([]);
  const [hoveredTier, setHoveredTier] = useState<PollTier | null>(null);
  const [submittingVote, setSubmittingVote] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // 60-Second Synchronized Traveling Light Wave Clock (isolated from per-second re-renders)
  const [lightWaveKey, setLightWaveKey] = useState(0);
  const [railPulseActive, setRailPulseActive] = useState(false);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMsg(null), 2600);
  }, []);

  const triggerLightWave = useCallback(() => {
    setLightWaveKey((k) => k + 1);
    setRailPulseActive(true);
    setTimeout(() => setRailPulseActive(false), 2400);
  }, []);

  useEffect(() => {
    setVoterKey(getOrCreateVoterKey());
  }, []);

  // Fetch polling data
  const fetchPollingData = useCallback(
    async (silent = false) => {
      try {
        if (!silent) setLoading(true);
        const key = voterKey || getOrCreateVoterKey();
        const {
          data: { session },
        } = await supabase.auth.getSession();

        const headers: Record<string, string> = {};
        if (session?.access_token) {
          headers.Authorization = `Bearer ${session.access_token}`;
        }

        const res = await fetch(
          `/api/level-polling?branch=${encodeURIComponent(branchFilter)}&voterKey=${encodeURIComponent(key)}`,
          { headers }
        );
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Gagal memuat polling');

        setPlayers(json.players || []);
        setStats(
          json.stats || {
            totalPlayers: 0,
            totalVoters: 0,
            totalVotesCast: 0,
            ratedPlayers: 0,
          }
        );
        if (json.mySelfVote) setMySelfVote(json.mySelfVote);
      } catch (err) {
        console.error('Error fetching level polling:', err);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [branchFilter, voterKey]
  );

  useEffect(() => {
    fetchPollingData();
  }, [fetchPollingData]);

  useEffect(() => {
    if (user?.id && !selfSelectedPlayerId) {
      setSelfSelectedPlayerId(user.id);
    }
  }, [user?.id, selfSelectedPlayerId]);

  // Alphabetical & Searchable list of players
  const filteredPlayers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = players.filter((p) => {
      if (tierFilter !== 'ALL' && p.consensusTier !== tierFilter) return false;
      if (q && !p.name.toLowerCase().includes(q)) return false;
      if (letterFilter !== 'ALL') {
        const firstChar = p.name.trim().charAt(0).toUpperCase();
        if (firstChar !== letterFilter) return false;
      }
      return true;
    });

    if (sortMode === 'alpha') {
      return [...list].sort((a, b) => a.name.localeCompare(b.name, 'id'));
    }

    return [...list].sort((a, b) => {
      if ((b.ovr || 0) !== (a.ovr || 0)) return (b.ovr || 0) - (a.ovr || 0);
      if (b.totalVotes !== a.totalVotes) return b.totalVotes - a.totalVotes;
      return a.name.localeCompare(b.name, 'id');
    });
  }, [players, searchQuery, tierFilter, letterFilter, sortMode]);

  // Available starting letters for the A–Z quick filter bar
  const availableLetters = useMemo(() => {
    const set = new Set<string>();
    players.forEach((p) => {
      const ch = p.name.trim().charAt(0).toUpperCase();
      if (ch && /[A-Z]/.test(ch)) set.add(ch);
    });
    return Array.from(set).sort();
  }, [players]);

  const myVotedCount = useMemo(() => players.filter((p) => Boolean(p.myVote)).length, [players]);

  const selectedPlayer = useMemo(
    () => (selectedPlayerId ? players.find((p) => p.id === selectedPlayerId) || null : null),
    [players, selectedPlayerId]
  );

  const selectedPlayerIndex = useMemo(() => {
    if (!selectedPlayerId) return -1;
    return filteredPlayers.findIndex((p) => p.id === selectedPlayerId);
  }, [filteredPlayers, selectedPlayerId]);

  const openPlayerModal = useCallback((player: PollPlayerCardData) => {
    setSelectedPlayerId(player.id);
    setSelectedBadges(
      player.myVote?.badges && player.myVote.badges.length > 0
        ? player.myVote.badges.slice(0, 2)
        : player.myVote?.badge
        ? [player.myVote.badge]
        : []
    );
    setHoveredTier(null);
  }, []);

  const stepSelectedPlayer = useCallback(
    (delta: number) => {
      if (filteredPlayers.length === 0 || selectedPlayerIndex === -1) return;
      const nextIdx = (selectedPlayerIndex + delta + filteredPlayers.length) % filteredPlayers.length;
      const nextPlayer = filteredPlayers[nextIdx];
      setSelectedPlayerId(nextPlayer.id);
      setSelectedBadges(
        nextPlayer.myVote?.badges && nextPlayer.myVote.badges.length > 0
          ? nextPlayer.myVote.badges.slice(0, 2)
          : nextPlayer.myVote?.badge
          ? [nextPlayer.myVote.badge]
          : []
      );
      setHoveredTier(null);
    },
    [filteredPlayers, selectedPlayerIndex]
  );

  const toggleBadgeSelection = (badgeId: PollBadgeId) => {
    setSelectedBadges((prev) => {
      if (prev.includes(badgeId)) {
        return prev.filter((id) => id !== badgeId);
      }
      if (prev.length >= 2) {
        // Keep max 2: replace the oldest selected badge smoothly
        return [prev[1], badgeId];
      }
      return [...prev, badgeId];
    });
  };

  // Keyboard navigation inside modal
  useEffect(() => {
    if (!selectedPlayerId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedPlayerId(null);
      else if (e.key === 'ArrowRight') stepSelectedPlayer(1);
      else if (e.key === 'ArrowLeft') stepSelectedPlayer(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedPlayerId, stepSelectedPlayer]);

  // Cast vote inside the player card modal (supports up to 2 optional badges)
  const handleCastVote = async (tier: PollTier) => {
    if (!selectedPlayer || submittingVote) return;
    const target = selectedPlayer;
    const isSelf = Boolean(user?.id && user.id === target.id);
    const badgesToSubmit = isSelf ? [] : selectedBadges.slice(0, 2);

    setSubmittingVote(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (session?.access_token) {
        headers.Authorization = `Bearer ${session.access_token}`;
      }

      const res = await fetch('/api/level-polling', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          voterKey: voterKey || getOrCreateVoterKey(),
          voterName: user?.user_metadata?.full_name || null,
          targetMemberId: target.id,
          targetMemberName: target.name,
          branchId: target.branchId,
          tier,
          badge: badgesToSubmit[0] || null,
          badges: badgesToSubmit,
          isSelfVote: isSelf,
        }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Gagal menyimpan suara');

      const badgeEmojis = badgesToSubmit
        .map((id) => getBadgeMeta(id)?.emoji)
        .filter(Boolean)
        .join('');

      if (isSelf) {
        setMySelfVote({ targetMemberId: target.id, tier });
        showToast(`Tebakan dirimu (${target.name}): ${getTierMeta(tier).label} tersimpan!`);
      } else {
        showToast(
          `${target.name} → ${getTierMeta(tier).label}${badgeEmojis ? ` ${badgeEmojis}` : ''}`
        );
        setPlayers((prev) =>
          prev.map((p) =>
            p.id === target.id
              ? {
                  ...p,
                  myVote: {
                    tier,
                    badge: badgesToSubmit[0] || null,
                    badges: badgesToSubmit,
                  },
                }
              : p
          )
        );
      }

      setHoveredTier(null);
      await fetchPollingData(true);
    } catch (err: any) {
      showToast(err?.message || 'Gagal menyimpan suara');
    } finally {
      setSubmittingVote(false);
    }
  };

  // Submit Self-Assessment modal
  const handleSaveSelfTier = async (tier: PollTier) => {
    const target = players.find((p) => p.id === selfSelectedPlayerId);
    if (!target || savingSelf) return;
    setSavingSelf(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`;

      const res = await fetch('/api/level-polling', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          voterKey: voterKey || getOrCreateVoterKey(),
          voterName: target.name,
          targetMemberId: target.id,
          targetMemberName: target.name,
          branchId: target.branchId,
          tier,
          badge: null,
          isSelfVote: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Gagal menyimpan tebakan');

      setMySelfVote({ targetMemberId: target.id, tier });
      setShowSelfModal(false);
      showToast(`Tebakan diri (${target.name}): ${getTierMeta(tier).label} tersimpan!`);
      await fetchPollingData(true);
    } catch (err: any) {
      showToast(err?.message || 'Gagal menyimpan tebakan diri');
    } finally {
      setSavingSelf(false);
    }
  };

  const badgeAwards = useMemo(() => {
    return POLL_BADGES.map((b) => {
      let winner: PollPlayerCardData | null = null;
      let bestCount = 0;
      players.forEach((p) => {
        const c = p.badgeCounts[b.id] || 0;
        if (c > bestCount) {
          bestCount = c;
          winner = p;
        }
      });
      return { badge: b, winner: winner as PollPlayerCardData | null, count: bestCount };
    });
  }, [players]);

  const handleSharePollLink = () => {
    const url =
      typeof window !== 'undefined'
        ? `${window.location.origin}/level-polling`
        : 'https://www.dlobcommunity.com/level-polling';
    const text = `🏸 *POLLING LEVEL PEMAIN DLOB & DLBC!*\n\nYuk cari nama teman mabar kamu lalu klik kartunya buat voting Tier FIFA (S / A / B / C / Fun) + kasih 1-tap badge julukan (⚡ Smash Petir, 🧱 Tembok, 🎯 Raja Netting, 🔥 Carry, 😂 Hype Man)!\n\nLangsung pilih kartu & vote di sini:\n${url}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  const isSelectedSelf = Boolean(selectedPlayer && user?.id && user.id === selectedPlayer.id);

  return (
    <main className="min-h-[100dvh] bg-gradient-to-b from-[#eff7ff] via-white to-[#f2f8ff] text-zinc-950 pb-24 relative overflow-x-clip">
      {/* Floating Toast Notification */}
      <AnimatePresence>
        {toastMsg && (
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.95 }}
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[60] px-5 py-2.5 rounded-full bg-[#1e5cb3] border border-sky-300/60 text-xs font-bold text-white shadow-[0_14px_34px_rgba(36,116,199,0.45)] backdrop-blur-md flex items-center gap-2 whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5 text-yellow-300" />
            <span>{toastMsg}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ================================================================ */}
      {/* BRIGHT SKY-BLUE & WHITE HERO BANNER                              */}
      {/* ================================================================ */}
      <section className="relative pt-24 sm:pt-28 pb-16 sm:pb-20 overflow-hidden bg-[#2474c7]">
        <div
          className="absolute inset-0 bg-cover bg-center opacity-85"
          style={{
            backgroundImage: 'url("/badminton-hero-pure-sky.webp")',
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#1d62b5]/55 via-[#2474c7]/40 to-[#2474c7]/90" />

        <div className="pointer-events-none absolute -top-24 right-1/4 w-[420px] h-[420px] rounded-full bg-yellow-300/20 blur-3xl" />
        <div className="pointer-events-none absolute bottom-0 left-1/4 w-[380px] h-[380px] rounded-full bg-cyan-300/25 blur-3xl" />

        <SilentLightWaveScheduler onWaveTrigger={triggerLightWave} />

        <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-4">
          <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black tracking-tight leading-[1.05] text-white drop-shadow-[0_4px_16px_rgba(12,48,99,0.38)]">
            Polling Level <span className="text-yellow-300">Warga DLOB!</span>
          </h1>

          <p className="text-sm sm:text-base text-sky-50/95 font-medium leading-relaxed max-w-2xl mx-auto drop-shadow-[0_2px_8px_rgba(12,48,99,0.28)]">
            Cari &amp; klik kartu pemain yang ingin kamu nilai — pilih tier{' '}
            <span className="font-extrabold text-yellow-200">S / A / B / C / Fun</span> + hingga 2{' '}
            <span className="font-extrabold text-emerald-200">badge julukan</span>, lalu flip kartu
            untuk cek detail &amp; share ke grup WA!
          </p>

          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            <div className="flex items-center gap-3.5 px-4 py-2 rounded-full bg-white/15 border border-white/35 backdrop-blur-md text-xs font-mono text-white shadow-sm">
              <span>
                <strong className="text-white">{stats.totalPlayers}</strong> Member
              </span>
              <span className="text-white/40">·</span>
              <span>
                <strong className="text-yellow-200">{stats.totalVoters}</strong> Voter
              </span>
              <span className="text-white/40">·</span>
              <span>
                <strong className="text-emerald-200">{stats.totalVotesCast}</strong> Suara
              </span>
            </div>

            <button
              type="button"
              onClick={() => setShowSelfModal(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white text-[#1d5eb0] hover:bg-sky-50 text-xs font-extrabold transition-all shadow-lg hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
            >
              <UserCheck className="w-3.5 h-3.5 text-emerald-500" />
              {mySelfVote
                ? `Tebakan Dirimu: ${getTierMeta(mySelfVote.tier).label}`
                : 'Tebak Level Diri Sendiri'}
            </button>

            <button
              type="button"
              onClick={handleSharePollLink}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-emerald-400 hover:bg-emerald-300 text-emerald-950 text-xs font-black transition-all shadow-lg hover:scale-[1.02] active:scale-[0.98] cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              Bagikan ke Grup WA
            </button>
          </div>
        </div>

        <div className="pointer-events-none absolute -bottom-px inset-x-0 h-8 bg-[#eff7ff] rounded-t-[2rem]" />
      </section>

      {/* ================================================================ */}
      {/* MAIN CONTENT CONTAINER (WIDE FOR 6-PER-ROW COLLECTIBLE GRID)     */}
      {/* ================================================================ */}
      <div className="relative z-10 max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 -mt-4">
        {/* TOP NAVIGATION & BRANCH FILTER BAR */}
        <div className="flex flex-col md:flex-row items-center justify-between gap-3 p-2.5 rounded-2xl bg-white border border-sky-100 shadow-[0_12px_36px_-12px_rgba(36,116,199,0.2)]">
          {/* Mode Tabs */}
          <div className="flex items-center gap-1.5 w-full md:w-auto">
            {[
              { id: 'list' as const, label: 'Daftar Kartu Pemain (A–Z)', icon: Grid3X3 },
              { id: 'tierlist' as const, label: 'Tier List & Awards', icon: Trophy },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex-1 md:flex-none flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                    isActive
                      ? 'bg-[#2474c7] text-white shadow-md shadow-[#2474c7]/25'
                      : 'text-slate-600 hover:text-[#2474c7] hover:bg-sky-50'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Branch Filter Pills */}
          <div className="flex items-center gap-1 w-full md:w-auto justify-center bg-sky-50/80 p-1 rounded-xl border border-sky-100">
            {[
              { id: 'all' as const, label: 'Semua Cabang' },
              { id: 'dlob-pusat' as const, label: 'DLOB Pusat' },
              { id: 'dlob-cikupa' as const, label: 'DLBC Cikupa' },
            ].map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => {
                  setBranchFilter(b.id);
                  setLetterFilter('ALL');
                }}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-extrabold transition-colors cursor-pointer ${
                  branchFilter === b.id
                    ? b.id === 'dlob-cikupa'
                      ? 'bg-emerald-500 text-white shadow-xs'
                      : b.id === 'dlob-pusat'
                      ? 'bg-[#2474c7] text-white shadow-xs'
                      : 'bg-white text-zinc-900 shadow-xs border border-sky-200/80'
                    : 'text-slate-600 hover:text-zinc-950'
                }`}
              >
                {b.label}
              </button>
            ))}
          </div>
        </div>

        {/* ================================================================ */}
        {/* LOADING STATE                                                    */}
        {/* ================================================================ */}
        {loading ? (
          <div className="mt-8 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
            {Array.from({ length: 12 }).map((_, i) => (
              <div
                key={i}
                className="w-full h-[288px] rounded-[18px] bg-sky-100/80 border border-sky-200 animate-pulse"
              />
            ))}
          </div>
        ) : activeTab === 'list' ? (
          /* ================================================================ */
          /* TAB 1: ALPHABETICAL 6-PER-ROW COLLECTIBLE FIFA CARD GRID         */
          /* ================================================================ */
          <section className="mt-6 space-y-5">
            {/* Search, Sort, Tier Filter & My Progress Toolbar */}
            <div className="p-4 rounded-2xl bg-white border border-sky-100 shadow-sm space-y-3.5">
              <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-3 justify-between">
                {/* Search Input */}
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 text-[#2474c7] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      if (e.target.value.trim()) setLetterFilter('ALL');
                    }}
                    placeholder="Cari nama pemain (misal: Abdul, Edi, Wahyu)..."
                    className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-sky-50/70 border border-sky-200 text-xs sm:text-sm text-zinc-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-[#2474c7] focus:ring-2 focus:ring-sky-200"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-zinc-800 hover:bg-slate-100 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Tier Filter Pills + Sort Toggle + Progress Counter */}
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                    {(
                      [
                        { id: 'ALL', label: 'Semua' },
                        { id: 'S', label: 'S' },
                        { id: 'A', label: 'A' },
                        { id: 'B', label: 'B' },
                        { id: 'C', label: 'C' },
                        { id: 'FUN', label: 'Fun' },
                        { id: 'UNRATED', label: 'Baru' },
                      ] as Array<{ id: 'ALL' | DisplayTier; label: string }>
                    ).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setTierFilter(item.id)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold border transition-colors cursor-pointer whitespace-nowrap ${
                          tierFilter === item.id
                            ? 'bg-[#2474c7] text-white border-[#2474c7] shadow-2xs'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-[#2474c7] hover:text-[#2474c7]'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>

                  {/* Sort Toggle (A-Z default vs Highest OVR) */}
                  <div className="flex items-center bg-sky-50 p-1 rounded-xl border border-sky-200/80">
                    <button
                      type="button"
                      onClick={() => setSortMode('alpha')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold flex items-center gap-1 cursor-pointer ${
                        sortMode === 'alpha'
                          ? 'bg-white text-[#2474c7] shadow-2xs'
                          : 'text-slate-500 hover:text-zinc-900'
                      }`}
                    >
                      <ArrowDownAZ className="w-3.5 h-3.5" />
                      <span>A–Z</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSortMode('ovr')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold flex items-center gap-1 cursor-pointer ${
                        sortMode === 'ovr'
                          ? 'bg-white text-[#2474c7] shadow-2xs'
                          : 'text-slate-500 hover:text-zinc-900'
                      }`}
                    >
                      <Trophy className="w-3 h-3" />
                      <span>Top OVR</span>
                    </button>
                  </div>

                  <span className="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-mono font-bold">
                    {myVotedCount} Dinilai Kamu
                  </span>
                </div>
              </div>

              {/* A–Z Quick Alphabet Filter Strip */}
              <div className="flex items-center gap-1 overflow-x-auto pt-2.5 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setLetterFilter('ALL')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-extrabold transition-colors cursor-pointer shrink-0 ${
                    letterFilter === 'ALL'
                      ? 'bg-[#2474c7] text-white'
                      : 'bg-sky-50/70 text-slate-600 hover:bg-sky-100'
                  }`}
                >
                  SEMUA ({players.length})
                </button>
                {availableLetters.map((letter) => (
                  <button
                    key={letter}
                    type="button"
                    onClick={() => {
                      setLetterFilter(letterFilter === letter ? 'ALL' : letter);
                      setSearchQuery('');
                    }}
                    className={`w-7 h-7 rounded-lg text-[11px] font-mono font-extrabold flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                      letterFilter === letter
                        ? 'bg-[#2474c7] text-white shadow-xs'
                        : 'bg-slate-50 text-slate-600 hover:bg-sky-100 hover:text-[#2474c7]'
                    }`}
                  >
                    {letter}
                  </button>
                ))}
              </div>
            </div>

            {/* Info Header & Traveling 60s Light Rail Above the 6-Column Grid */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-600 px-1">
                <span>
                  Menampilkan <strong className="text-zinc-950">{filteredPlayers.length}</strong>{' '}
                  kartu pemain · <span className="text-[#2474c7] font-semibold">Klik kartu mana saja untuk memberi polling</span>
                </span>
                {(searchQuery || tierFilter !== 'ALL' || letterFilter !== 'ALL') && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setTierFilter('ALL');
                      setLetterFilter('ALL');
                    }}
                    className="text-xs font-bold text-[#2474c7] hover:underline cursor-pointer"
                  >
                    Reset Filter
                  </button>
                )}
              </div>

              {/* Luminous 60s Traveling Light Rail */}
              <div className="pointer-events-none h-[3px] w-full bg-sky-100 rounded-full overflow-hidden">
                {railPulseActive && (
                  <div
                    className="dlob-rail-beam h-full w-1/3"
                    style={{
                      background:
                        'linear-gradient(90deg, transparent, #2474C7, #38BDF8, #F59E0B, transparent)',
                      boxShadow: '0 0 18px rgba(36,116,199,0.75)',
                    }}
                  />
                )}
              </div>
            </div>

            {/* 6-COLUMN COLLECTIBLE FIFA CARD GRID (2 -> 3 -> 4 -> 5 -> 6 per row) */}
            {filteredPlayers.length === 0 ? (
              <div className="py-16 text-center rounded-3xl bg-white border border-sky-100 space-y-2">
                <p className="text-sm font-bold text-zinc-800">
                  Pemain &ldquo;{searchQuery}&rdquo; tidak ditemukan
                </p>
                <p className="text-xs text-slate-500">
                  Coba ubah kata kunci pencarian atau pilih tab &ldquo;Semua Cabang&rdquo;.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3.5 sm:gap-4">
                {filteredPlayers.map((player, idx) => {
                  // Stagger left-to-right across the 6 cards per row, rippling gently down rows
                  const col = idx % 6;
                  const row = Math.floor(idx / 6);
                  const waveDelay = col * 145 + (row % 5) * 90;

                  return (
                    <LevelPlayerCard
                      key={player.id}
                      player={player}
                      size="grid"
                      flippable={false}
                      lightWaveKey={lightWaveKey}
                      lightWaveDelayMs={waveDelay}
                      onSelectPlayer={openPlayerModal}
                    />
                  );
                })}
              </div>
            )}
          </section>
        ) : (
          /* ================================================================ */
          /* TAB 2: PAPAN TIER LIST & DLOB AWARDS                             */
          /* ================================================================ */
          <section className="mt-8 space-y-8">
            {/* DLOB Awards Spotlight */}
            <div>
              <div className="flex items-center gap-2 mb-3">
                <Award className="w-4 h-4 text-amber-500" />
                <h2 className="text-sm font-black uppercase tracking-wider text-zinc-900">
                  DLOB Awards · Pemilik Julukan Terbanyak
                </h2>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {badgeAwards.map(({ badge, winner, count }) => (
                  <button
                    key={badge.id}
                    type="button"
                    disabled={!winner}
                    onClick={() => winner && openPlayerModal(winner)}
                    className={`p-4 rounded-2xl border text-left transition-all shadow-sm hover:shadow-md disabled:opacity-70 cursor-pointer ${badge.lightChipClass}`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-2xl">{badge.emoji}</span>
                      {count > 0 && (
                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-white/90 text-zinc-800 shadow-2xs">
                          {count} suara
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-black text-zinc-950 mt-2">{badge.label}</p>
                    <p className="text-xs text-[#2474c7] font-extrabold mt-1 truncate">
                      {winner ? winner.name : 'Belum ada pemenang'}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            {/* Classic Colorful Tier List Rows */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-black uppercase tracking-wider text-zinc-900 flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-[#2474c7]" />
                  Papan Tier Konsensus Warga
                </h2>
                <span className="text-[11px] font-mono text-slate-500">
                  Klik nama pemain untuk buka kartu &amp; vote
                </span>
              </div>

              {POLL_TIERS.map((tier) => {
                const tierPlayers = players
                  .filter((p) => p.consensusTier === tier.id)
                  .sort((a, b) => a.name.localeCompare(b.name, 'id'));
                return (
                  <div
                    key={tier.id}
                    className={`rounded-2xl border overflow-hidden flex flex-col sm:flex-row shadow-sm ${tier.rowTintBg}`}
                  >
                    <div
                      className="sm:w-48 p-4 flex sm:flex-col items-center sm:items-start justify-between sm:justify-center gap-1 shrink-0 text-white"
                      style={{
                        background: tier.surfaceGradient,
                      }}
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-2xl font-black text-white drop-shadow-xs">
                          {tier.shortLabel}
                        </span>
                        <div>
                          <p className="text-xs font-black text-white">{tier.title}</p>
                          <p className="text-[10px] text-white/85 font-mono">
                            {tierPlayers.length} pemain
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="flex-1 p-3.5 bg-white/75 flex flex-wrap gap-2 items-center">
                      {tierPlayers.length === 0 ? (
                        <span className="text-xs text-slate-400 italic px-2">
                          Belum ada pemain masuk {tier.label} — klik kartu di daftar untuk mulai
                          voting!
                        </span>
                      ) : (
                        tierPlayers.map((p) => {
                          const topBadge = getBadgeMeta(p.topBadge);
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => openPlayerModal(p)}
                              className="inline-flex items-center gap-2 pl-1.5 pr-3 py-1.5 rounded-full bg-white hover:bg-sky-50 border border-slate-200 hover:border-[#2474c7]/50 shadow-2xs transition-all cursor-pointer"
                            >
                              {p.avatarUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={p.avatarUrl}
                                  alt={p.name}
                                  className="w-6 h-6 rounded-full object-cover border border-slate-200"
                                />
                              ) : (
                                <span
                                  className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-black text-white"
                                  style={{
                                    background: tier.surfaceGradient,
                                  }}
                                >
                                  {p.name.slice(0, 2).toUpperCase()}
                                </span>
                              )}
                              <span className="text-xs font-bold text-zinc-900">{p.name}</span>
                              {p.ovr && (
                                <span
                                  className="font-mono text-[10px] font-black"
                                  style={{ color: tier.accentHex }}
                                >
                                  {p.ovr}
                                </span>
                              )}
                              {topBadge && <span className="text-xs">{topBadge.emoji}</span>}
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>

      {/* ================================================================ */}
      {/* MODAL 1: PLAYER POLLING & 3D FLIP CARD MODAL (ON CARD CLICK)     */}
      {/* ================================================================ */}
      <AnimatePresence>
        {selectedPlayer && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSelectedPlayerId(null)}
            className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0, y: 16 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.94, opacity: 0, y: 12 }}
              transition={{ type: 'spring', stiffness: 300, damping: 26 }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-4xl rounded-[2rem] bg-gradient-to-br from-[#eff7ff] via-white to-[#f0fdf8] border border-sky-200/90 shadow-2xl p-4 sm:p-7 my-auto"
            >
              {/* Modal Top Bar: Prev / Position / Close */}
              <div className="flex items-center justify-between gap-3 pb-4 mb-5 border-b border-sky-100">
                <div className="flex items-center gap-2">
                  {filteredPlayers.length > 1 && selectedPlayerIndex !== -1 && (
                    <>
                      <button
                        type="button"
                        onClick={() => stepSelectedPlayer(-1)}
                        className="p-2 rounded-xl bg-white hover:bg-sky-50 border border-sky-200 text-[#2474c7] shadow-2xs transition-colors cursor-pointer"
                        title="Pemain sebelumnya (←)"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => stepSelectedPlayer(1)}
                        className="p-2 rounded-xl bg-white hover:bg-sky-50 border border-sky-200 text-[#2474c7] shadow-2xs transition-colors cursor-pointer"
                        title="Pemain berikutnya (→)"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </>
                  )}
                  <div className="pl-1">
                    <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#2474c7]">
                      Polling Kartu Pemain
                      {selectedPlayerIndex !== -1
                        ? ` · ${selectedPlayerIndex + 1} / ${filteredPlayers.length}`
                        : ''}
                    </p>
                    <h2 className="text-base sm:text-lg font-black text-zinc-950 leading-tight">
                      {selectedPlayer.name}
                    </h2>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedPlayerId(null)}
                  className="p-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-500 hover:text-zinc-950 transition-colors cursor-pointer"
                  aria-label="Tutup"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* 2-Column Content: Large Flippable FIFA Card (Left) + Voting Controls (Right) */}
              <div className="grid grid-cols-1 md:grid-cols-[auto_1fr] gap-6 sm:gap-8 items-center">
                {/* Left: Large 3D Flippable FIFA Card */}
                <div className="flex flex-col items-center gap-2.5">
                  <LevelPlayerCard
                    player={selectedPlayer}
                    previewTier={hoveredTier}
                    previewBadges={selectedBadges.length > 0 ? selectedBadges : null}
                    flippable={true}
                    isVoteModalPreview={Boolean(hoveredTier || selectedBadges.length > 0)}
                    size="lg"
                    lightWaveKey={lightWaveKey}
                    lightWaveDelayMs={0}
                  />
                  <p className="text-[11px] font-mono text-slate-500 flex items-center gap-1.5">
                    <RotateCw className="w-3 h-3 text-[#2474c7]" />
                    Tap kartu untuk balik 3D (Detail Suara · Simpan PNG · Share WA)
                  </p>
                </div>

                {/* Right: Polling Panel */}
                <div className="space-y-5">
                  {/* Status Banner if user already voted */}
                  {selectedPlayer.myVote && !isSelectedSelf && (
                    <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs font-bold text-emerald-800">
                        <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>
                          Kamu sudah memilih{' '}
                          <strong>{getTierMeta(selectedPlayer.myVote.tier).label}</strong>
                          {selectedPlayer.myVote.badges && selectedPlayer.myVote.badges.length > 0
                            ? ` + ${selectedPlayer.myVote.badges
                                .map((id) => {
                                  const m = getBadgeMeta(id);
                                  return m ? `${m.emoji} ${m.shortLabel}` : '';
                                })
                                .filter(Boolean)
                                .join(', ')}`
                            : ''}
                        </span>
                      </div>
                      <span className="text-[10px] font-mono text-emerald-700">Bisa diubah</span>
                    </div>
                  )}

                  {isSelectedSelf && (
                    <div className="p-3 rounded-2xl bg-sky-50 border border-sky-200 text-xs text-[#1d5eb0] font-semibold">
                      Ini adalah kartumu sendiri! Pilihanmu di bawah akan tersimpan sebagai{' '}
                      <strong>Tebakan Level Diri Sendiri</strong> (tidak ikut dihitung ke rata-rata
                      suara warga).
                    </div>
                  )}

                  {/* Step 1: Optional Max-2 Julukan Badges */}
                  {!isSelectedSelf && (
                    <div className="p-4 rounded-2xl bg-white border border-sky-100 shadow-xs space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#2474c7]">
                          1. Opsional · Pilih Maks. 2 Badge Julukan ({selectedBadges.length}/2)
                        </span>
                        {selectedBadges.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setSelectedBadges([])}
                            className="text-[11px] font-mono font-semibold text-slate-400 hover:text-zinc-900 cursor-pointer"
                          >
                            Hapus
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {POLL_BADGES.map((badge) => {
                          const active = selectedBadges.includes(badge.id);
                          return (
                            <button
                              key={badge.id}
                              type="button"
                              onClick={() => toggleBadgeSelection(badge.id)}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-all cursor-pointer active:scale-95 ${
                                active
                                  ? `${badge.colorClass} ring-2 ring-[#2474c7]/45 scale-[1.03] shadow-sm`
                                  : badge.lightChipClass
                              }`}
                            >
                              <span>{badge.emoji}</span>
                              <span>{badge.shortLabel}</span>
                              {active && <Check className="w-3 h-3" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Step 2: 1-Tap Tier Selection */}
                  <div className="p-4 rounded-2xl bg-white border border-sky-100 shadow-xs space-y-3">
                    <p className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-600">
                      {isSelectedSelf
                        ? 'Pilih Level Versi Diri Sendiri'
                        : `2. Pilih Level untuk ${selectedPlayer.name}`}
                    </p>

                    <div className="grid grid-cols-5 gap-2">
                      {[...POLL_TIERS].reverse().map((t) => {
                        const isPicked = isSelectedSelf
                          ? mySelfVote?.tier === t.id
                          : selectedPlayer.myVote?.tier === t.id;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            disabled={submittingVote}
                            onMouseEnter={() => setHoveredTier(t.id)}
                            onMouseLeave={() => setHoveredTier(null)}
                            onClick={() => handleCastVote(t.id)}
                            className={`flex flex-col items-center justify-center py-3 px-1 rounded-2xl bg-gradient-to-b ${t.buttonBg} font-black shadow-md transition-all hover:scale-[1.05] active:scale-95 disabled:opacity-50 cursor-pointer ${
                              isPicked ? `ring-2 ring-offset-2 ${t.buttonActiveRing}` : ''
                            }`}
                          >
                            <span className="font-mono text-base sm:text-lg leading-none">
                              {t.shortLabel}
                            </span>
                            <span className="text-[9px] font-bold opacity-90 mt-1 truncate max-w-full px-0.5">
                              {t.id === 'S'
                                ? 'Boss'
                                : t.id === 'A'
                                ? 'Gacor'
                                : t.id === 'B'
                                ? 'Solid'
                                : t.id === 'C'
                                ? 'Naik'
                                : 'Cardio'}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Tier Legend Hints */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-2 border-t border-slate-100 text-[11px] text-slate-500">
                      {POLL_TIERS.map((t) => (
                        <div key={t.id} className="flex items-center gap-1.5">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: t.accentHex }}
                          />
                          <strong className="text-zinc-800">{t.shortLabel}:</strong>
                          <span className="truncate">{t.tagline}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Quick Next Player Footer */}
                  {filteredPlayers.length > 1 && selectedPlayerIndex !== -1 && (
                    <div className="flex items-center justify-between pt-1">
                      <button
                        type="button"
                        onClick={() => setSelectedPlayerId(null)}
                        className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-slate-700 transition-colors cursor-pointer"
                      >
                        Kembali ke Daftar
                      </button>
                      <button
                        type="button"
                        onClick={() => stepSelectedPlayer(1)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2474c7] hover:bg-[#1d5eb0] text-white text-xs font-extrabold shadow-sm transition-colors cursor-pointer"
                      >
                        <span>Pemain Berikutnya</span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ================================================================ */}
      {/* MODAL 2: SELF-ASSESSMENT ("TEBAK LEVEL DIRI SENDIRI")            */}
      {/* ================================================================ */}
      <AnimatePresence>
        {showSelfModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setShowSelfModal(false)}
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-3xl bg-white border border-sky-100 p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#2474c7]">
                    Self-Rating Twist
                  </span>
                  <h3 className="text-lg font-black text-zinc-950 mt-0.5">
                    Menurutmu, Kamu di Level Mana?
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Tebakanmu akan dibandingkan dengan suara warga DLOB di sisi belakang kartumu!
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSelfModal(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-zinc-900 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-700 block">Pilih Namamu</label>
                <input
                  type="text"
                  value={selfSearch}
                  onChange={(e) => setSelfSearch(e.target.value)}
                  placeholder="Ketik namamu..."
                  className="w-full px-3 py-2 rounded-xl bg-sky-50/60 border border-sky-200 text-xs text-zinc-900 placeholder-slate-400 focus:outline-none focus:border-[#2474c7]"
                />
                <select
                  value={selfSelectedPlayerId}
                  onChange={(e) => setSelfSelectedPlayerId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-white border border-sky-200 text-xs text-zinc-900 focus:outline-none focus:border-[#2474c7]"
                >
                  <option value="">-- Pilih Nama Member --</option>
                  {[...players]
                    .sort((a, b) => a.name.localeCompare(b.name, 'id'))
                    .filter((p) =>
                      selfSearch.trim()
                        ? p.name.toLowerCase().includes(selfSearch.trim().toLowerCase())
                        : true
                    )
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.branchId === 'dlob-cikupa' ? 'DLBC' : 'DLOB'})
                      </option>
                    ))}
                </select>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-bold text-slate-700 block">
                  Tap Level Versi Diri Sendiri
                </label>
                <div className="grid grid-cols-5 gap-2">
                  {[...POLL_TIERS].reverse().map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      disabled={!selfSelectedPlayerId || savingSelf}
                      onClick={() => handleSaveSelfTier(t.id)}
                      className={`py-2.5 rounded-xl bg-gradient-to-b ${t.buttonBg} font-mono font-black text-sm shadow-md transition-transform hover:scale-105 active:scale-95 disabled:opacity-40 cursor-pointer`}
                    >
                      {t.shortLabel}
                    </button>
                  ))}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}
