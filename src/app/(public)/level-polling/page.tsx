'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Award,
  Check,
  ChevronLeft,
  ChevronRight,
  Crown,
  Flame,
  Grid3X3,
  Layers,
  Search,
  Share2,
  SkipForward,
  Sparkles,
  Trophy,
  Undo2,
  UserCheck,
  Users,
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
type ActiveTab = 'vote' | 'gallery' | 'tierlist';
type GalleryLayout = 'spotlight' | 'grid';

const LIGHT_WAVE_INTERVAL_SEC = 60;
const VOTER_KEY_STORAGE = 'dlob_level_poll_voter_key';
const SKIPPED_STORAGE = 'dlob_level_poll_skipped_ids';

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
  const [activeTab, setActiveTab] = useState<ActiveTab>('vote');

  // Voter identity & progress
  const [voterKey, setVoterKey] = useState('');
  const [mySelfVote, setMySelfVote] = useState<{ targetMemberId: string; tier: PollTier } | null>(null);
  const [showSelfModal, setShowSelfModal] = useState(false);
  const [selfSelectedPlayerId, setSelfSelectedPlayerId] = useState('');
  const [selfSearch, setSelfSearch] = useState('');
  const [savingSelf, setSavingSelf] = useState(false);

  // Vote Deck state
  const [skippedIds, setSkippedIds] = useState<Set<string>>(new Set());
  const [selectedBadge, setSelectedBadge] = useState<PollBadgeId | null>(null);
  const [hoveredTier, setHoveredTier] = useState<PollTier | null>(null);
  const [deckJumpQuery, setDeckJumpQuery] = useState('');
  const [pinnedDeckPlayerId, setPinnedDeckPlayerId] = useState<string | null>(null);
  const [voteHistory, setVoteHistory] = useState<string[]>([]);
  const [flyDirection, setFlyDirection] = useState<'right' | 'left'>('right');
  const [submittingVote, setSubmittingVote] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Gallery & Tier List state
  const [galleryLayout, setGalleryLayout] = useState<GalleryLayout>('spotlight');
  const [galleryTierFilter, setGalleryTierFilter] = useState<'ALL' | DisplayTier>('ALL');
  const [gallerySearch, setGallerySearch] = useState('');
  const [galleryVisibleCount, setGalleryVisibleCount] = useState(24);
  const [spotlightIndex, setSpotlightIndex] = useState(0);
  const [inspectedPlayer, setInspectedPlayer] = useState<PollPlayerCardData | null>(null);

  // 60-Second Synchronized Traveling Light Wave Clock
  const [lightWaveKey, setLightWaveKey] = useState(0);
  const [secondsToNextWave, setSecondsToNextWave] = useState(LIGHT_WAVE_INTERVAL_SEC);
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
    setSecondsToNextWave(LIGHT_WAVE_INTERVAL_SEC);
    setTimeout(() => setRailPulseActive(false), 2600);
  }, []);

  // Initialize voterKey + skipped list from localStorage
  useEffect(() => {
    setVoterKey(getOrCreateVoterKey());
    try {
      const rawSkipped = window.localStorage.getItem(SKIPPED_STORAGE);
      if (rawSkipped) {
        const parsed = JSON.parse(rawSkipped);
        if (Array.isArray(parsed)) setSkippedIds(new Set(parsed));
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  // 60-second automatic light-wave scheduler + initial welcome sweep after 1.8s
  useEffect(() => {
    const initialTimer = setTimeout(() => {
      triggerLightWave();
    }, 1800);

    const countdownInterval = setInterval(() => {
      setSecondsToNextWave((prev) => {
        if (prev <= 1) {
          triggerLightWave();
          return LIGHT_WAVE_INTERVAL_SEC;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      clearTimeout(initialTimer);
      clearInterval(countdownInterval);
    };
  }, [triggerLightWave]);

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

  // Auto-select logged in user in Self Assessment modal
  useEffect(() => {
    if (user?.id && !selfSelectedPlayerId) {
      setSelfSelectedPlayerId(user.id);
    }
  }, [user?.id, selfSelectedPlayerId]);

  // Build smart voting queue: unvoted & not skipped & not self, prioritizing players with photos & active matches
  const deckQueue = useMemo(() => {
    const selfId = user?.id || mySelfVote?.targetMemberId || null;
    const unvoted = players.filter((p) => {
      if (selfId && p.id === selfId) return false;
      if (p.myVote) return false;
      if (skippedIds.has(p.id)) return false;
      return true;
    });

    // Prioritize players with photos or matches so voters immediately recognize regulars
    const ordered = [...unvoted].sort((a, b) => {
      if (Boolean(b.avatarUrl) !== Boolean(a.avatarUrl)) return b.avatarUrl ? 1 : -1;
      if (b.totalMatches !== a.totalMatches) return b.totalMatches - a.totalMatches;
      if (b.totalVotes !== a.totalVotes) return b.totalVotes - a.totalVotes;
      return a.name.localeCompare(b.name);
    });

    if (pinnedDeckPlayerId) {
      const pinned = players.find((p) => p.id === pinnedDeckPlayerId);
      if (pinned) {
        return [pinned, ...ordered.filter((p) => p.id !== pinned.id)];
      }
    }
    return ordered;
  }, [players, skippedIds, user?.id, mySelfVote?.targetMemberId, pinnedDeckPlayerId]);

  const activeDeckPlayer = deckQueue[0] || null;
  const nextDeckPlayers = deckQueue.slice(1, 3);

  const myVotedCount = useMemo(() => players.filter((p) => Boolean(p.myVote)).length, [players]);

  // Quick jump search results in Vote Deck mode
  const deckJumpSuggestions = useMemo(() => {
    const q = deckJumpQuery.trim().toLowerCase();
    if (!q) return [];
    const selfId = user?.id || mySelfVote?.targetMemberId || null;
    return players
      .filter((p) => p.id !== selfId && p.name.toLowerCase().includes(q))
      .slice(0, 6);
  }, [deckJumpQuery, players, user?.id, mySelfVote?.targetMemberId]);

  // Cast vote on active deck card
  const handleCastVote = async (tier: PollTier) => {
    if (!activeDeckPlayer || submittingVote) return;
    const target = activeDeckPlayer;
    const badgeToSubmit = selectedBadge;

    setSubmittingVote(true);
    setFlyDirection('right');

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
          badge: badgeToSubmit,
          isSelfVote: false,
        }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Gagal menyimpan suara');

      const badgeMeta = getBadgeMeta(badgeToSubmit);
      showToast(
        `${target.name} → ${getTierMeta(tier).label}${badgeMeta ? ` ${badgeMeta.emoji}` : ''}`
      );

      setVoteHistory((prev) => [target.id, ...prev.slice(0, 19)]);
      setPinnedDeckPlayerId(null);
      setSelectedBadge(null);
      setHoveredTier(null);

      // Optimistically mark as voted then refresh live aggregates silently
      setPlayers((prev) =>
        prev.map((p) =>
          p.id === target.id
            ? {
                ...p,
                myVote: { tier, badge: badgeToSubmit },
              }
            : p
        )
      );
      await fetchPollingData(true);
    } catch (err: any) {
      showToast(err?.message || 'Gagal menyimpan suara');
    } finally {
      setSubmittingVote(false);
    }
  };

  // Skip player ("Belum pernah main bareng")
  const handleSkipPlayer = () => {
    if (!activeDeckPlayer) return;
    setFlyDirection('left');
    const targetId = activeDeckPlayer.id;
    setPinnedDeckPlayerId(null);
    setSelectedBadge(null);
    setHoveredTier(null);
    setVoteHistory((prev) => [targetId, ...prev.slice(0, 19)]);
    setSkippedIds((prev) => {
      const next = new Set(prev);
      next.add(targetId);
      try {
        window.localStorage.setItem(SKIPPED_STORAGE, JSON.stringify(Array.from(next)));
      } catch {
        // ignore
      }
      return next;
    });
  };

  // Undo last skipped or voted card to re-evaluate
  const handleUndo = () => {
    if (voteHistory.length === 0) return;
    const [lastId, ...rest] = voteHistory;
    setVoteHistory(rest);
    setSkippedIds((prev) => {
      if (!prev.has(lastId)) return prev;
      const next = new Set(prev);
      next.delete(lastId);
      try {
        window.localStorage.setItem(SKIPPED_STORAGE, JSON.stringify(Array.from(next)));
      } catch {
        // ignore
      }
      return next;
    });
    setPinnedDeckPlayerId(lastId);
    const prevPlayer = players.find((p) => p.id === lastId);
    setSelectedBadge(prevPlayer?.myVote?.badge || null);
  };

  const handleResetSkipped = () => {
    setSkippedIds(new Set());
    try {
      window.localStorage.removeItem(SKIPPED_STORAGE);
    } catch {
      // ignore
    }
    showToast('Daftar pemain yang dilewati sudah di-reset!');
  };

  // Submit Self-Assessment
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

  // Filtered Gallery Players
  const galleryPlayers = useMemo(() => {
    const q = gallerySearch.trim().toLowerCase();
    return players.filter((p) => {
      if (galleryTierFilter !== 'ALL' && p.consensusTier !== galleryTierFilter) return false;
      if (q && !p.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [players, galleryTierFilter, gallerySearch]);

  // Clamp spotlight index when filter changes
  useEffect(() => {
    setSpotlightIndex(0);
    setGalleryVisibleCount(24);
  }, [galleryTierFilter, gallerySearch, branchFilter]);

  // Keyboard navigation in Spotlight mode
  useEffect(() => {
    if (activeTab !== 'gallery' || galleryLayout !== 'spotlight' || galleryPlayers.length === 0) {
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        setSpotlightIndex((i) => (i + 1) % galleryPlayers.length);
      } else if (e.key === 'ArrowLeft') {
        setSpotlightIndex((i) => (i - 1 + galleryPlayers.length) % galleryPlayers.length);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeTab, galleryLayout, galleryPlayers.length]);

  // DLOB Awards: top holder of each badge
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
    const text = `🏸 *POLLING LEVEL PEMAIN DLOB & DLBC!*\n\nYuk ikutan voting seru-seruan tentuin Tier kartu FIFA teman-teman mabar (S / A / B / C / Fun) + kasih julukan (⚡ Smash Petir, 🧱 Tembok, 🎯 Raja Netting, 🔥 Carry, 😂 Hype Man)!\n\nCek kartu kamu & langsung vote di sini (cuma 30 detik):\n${url}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  const formattedCountdown = `0:${String(secondsToNextWave).padStart(2, '0')}`;

  return (
    <main className="min-h-[100dvh] bg-[#07090f] text-white pt-24 sm:pt-28 pb-24 relative overflow-x-clip">
      {/* Subtle Ambient Stadium Lighting */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden z-0">
        <div className="absolute -top-32 left-1/4 w-[540px] h-[540px] rounded-full bg-amber-500/10 blur-[130px]" />
        <div className="absolute top-1/3 -right-24 w-[480px] h-[480px] rounded-full bg-emerald-500/10 blur-[130px]" />
        <div className="absolute bottom-0 left-0 w-[440px] h-[440px] rounded-full bg-[#4382C8]/12 blur-[130px]" />
      </div>

      {/* Floating Toast Notification */}
      <AnimatePresence>
        {toastMsg && (
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.95 }}
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-full bg-zinc-900/95 border border-amber-400/35 text-xs font-bold text-white shadow-[0_12px_40px_rgba(0,0,0,0.65)] backdrop-blur-md flex items-center gap-2 whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span>{toastMsg}</span>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* ================================================================ */}
        {/* HERO HEADER & CONTROLS                                           */}
        {/* ================================================================ */}
        <section className="text-center max-w-3xl mx-auto space-y-4">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/[0.06] border border-white/12 text-[11px] font-mono uppercase tracking-wider text-amber-300">
              <Crown className="w-3.5 h-3.5" />
              DLOB × DLBC Player Tier Cards
            </span>

            {/* 60-Second Light Wave Indicator + Manual Preview Trigger */}
            <button
              type="button"
              onClick={triggerLightWave}
              title="Cahaya kilau otomatis berjalan di antara kartu setiap 1 menit — klik untuk lihat sekarang"
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/10 hover:bg-amber-500/20 border border-amber-400/30 text-[11px] font-mono text-amber-200 transition-colors cursor-pointer"
            >
              <Sparkles className={`w-3 h-3 text-amber-300 ${railPulseActive ? 'animate-spin' : ''}`} />
              <span>Kilau Kartu · {formattedCountdown}</span>
            </button>
          </div>

          <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black tracking-tight leading-[1.05]">
            Polling Level{' '}
            <span className="bg-gradient-to-r from-amber-300 via-yellow-200 to-emerald-300 bg-clip-text text-transparent">
              Warga DLOB
            </span>
          </h1>

          <p className="text-sm sm:text-base text-zinc-400 leading-relaxed max-w-2xl mx-auto">
            Nilai level teman mabar kamu lewat deck kartu gaya FIFA — pilih tier{' '}
            <span className="text-amber-300 font-semibold">S / A / B / C / Fun</span>, tambah 1 tap{' '}
            <span className="text-emerald-300 font-semibold">badge julukan</span>, lalu lihat kartu
            koleksinya &amp; share ke grup WA!
          </p>

          {/* Compact Live Metrics & Quick Actions */}
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <div className="flex items-center gap-4 px-4 py-2 rounded-2xl bg-white/[0.04] border border-white/10 text-xs font-mono">
              <span className="text-zinc-300">
                <strong className="text-white">{stats.totalPlayers}</strong> Member
              </span>
              <span className="text-white/20">·</span>
              <span className="text-zinc-300">
                <strong className="text-emerald-400">{stats.totalVoters}</strong> Voter
              </span>
              <span className="text-white/20">·</span>
              <span className="text-zinc-300">
                <strong className="text-amber-300">{stats.totalVotesCast}</strong> Suara
              </span>
            </div>

            <button
              type="button"
              onClick={() => setShowSelfModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-xs font-bold text-white transition-colors cursor-pointer"
            >
              <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
              {mySelfVote
                ? `Tebakan Dirimu: ${getTierMeta(mySelfVote.tier).label}`
                : 'Tebak Level Diri Sendiri'}
            </button>

            <button
              type="button"
              onClick={handleSharePollLink}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-black transition-colors shadow-[0_0_24px_rgba(16,185,129,0.28)] cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              Bagikan ke Grup WA
            </button>
          </div>
        </section>

        {/* ================================================================ */}
        {/* NAVIGATION TABS & BRANCH FILTER BAR                              */}
        {/* ================================================================ */}
        <div className="mt-8 flex flex-col sm:flex-row items-center justify-between gap-3 p-2 rounded-2xl bg-zinc-900/80 border border-white/10 backdrop-blur-md">
          {/* Primary Mode Tabs */}
          <div className="flex items-center gap-1.5 w-full sm:w-auto">
            {[
              { id: 'vote' as const, label: 'Vote Kartu', icon: Flame },
              { id: 'gallery' as const, label: 'Galeri Kartu', icon: Layers },
              { id: 'tierlist' as const, label: 'Tier List & Awards', icon: Trophy },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    isActive
                      ? 'bg-white text-zinc-950 shadow-md'
                      : 'text-zinc-400 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Branch Filter Pills */}
          <div className="flex items-center gap-1 w-full sm:w-auto justify-center bg-black/40 p-1 rounded-xl border border-white/5">
            {[
              { id: 'all' as const, label: 'Semua Cabang' },
              { id: 'dlob-pusat' as const, label: 'DLOB Pusat' },
              { id: 'dlob-cikupa' as const, label: 'DLBC Cikupa' },
            ].map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => setBranchFilter(b.id)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                  branchFilter === b.id
                    ? b.id === 'dlob-cikupa'
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      : b.id === 'dlob-pusat'
                      ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                      : 'bg-white/15 text-white border border-white/20'
                    : 'text-zinc-400 hover:text-white border border-transparent'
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
          <div className="mt-16 flex flex-col items-center justify-center gap-4">
            <div className="w-[295px] h-[430px] rounded-[24px] bg-zinc-900/80 border border-white/10 animate-pulse" />
            <p className="text-xs font-mono text-zinc-400">Memuat kartu member DLOB &amp; DLBC...</p>
          </div>
        ) : activeTab === 'vote' ? (
          /* ================================================================ */
          /* TAB 1: MODE VOTE — CARD DECK + 1-TAP JULUKAN BADGE               */
          /* ================================================================ */
          <section className="mt-8 max-w-2xl mx-auto">
            {/* Progress + Quick Search Jump */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 mb-6">
              <div className="flex items-center gap-2.5 text-xs text-zinc-400">
                <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-mono font-bold">
                  {myVotedCount} Dinilai
                </span>
                <span className="font-mono">· Sisa {deckQueue.length} kartu</span>
              </div>

              {/* Quick Jump to any specific member */}
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={deckJumpQuery}
                  onChange={(e) => setDeckJumpQuery(e.target.value)}
                  placeholder="Cari nama teman buat dinilai..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-zinc-900/90 border border-white/10 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-amber-400/50"
                />
                {deckJumpSuggestions.length > 0 && (
                  <div className="absolute left-0 right-0 top-full mt-1.5 rounded-xl bg-zinc-900 border border-white/15 shadow-2xl overflow-hidden z-40">
                    {deckJumpSuggestions.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setPinnedDeckPlayerId(p.id);
                          setSelectedBadge(p.myVote?.badge || null);
                          setDeckJumpQuery('');
                        }}
                        className="w-full px-3 py-2 text-left text-xs hover:bg-white/10 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                      >
                        <span className="font-semibold text-white truncate">{p.name}</span>
                        <span className="text-[10px] font-mono text-zinc-400 shrink-0">
                          {p.myVote ? `Sudah: ${p.myVote.tier}` : p.branchId === 'dlob-cikupa' ? 'DLBC' : 'DLOB'}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {activeDeckPlayer ? (
              <div className="flex flex-col items-center">
                {/* 3D Stacked Deck Stage with 60s Traveling Light Beam Across Stacked Cards */}
                <div className="relative w-full flex items-center justify-center py-4 min-h-[470px] sm:min-h-[505px]">
                  {/* Luminous Traveling Energy Rail Behind the Card Stack (fires every 60s) */}
                  <div className="pointer-events-none absolute left-4 right-4 top-1/2 -translate-y-1/2 h-[2px] bg-white/[0.04] overflow-hidden rounded-full">
                    {railPulseActive && (
                      <div
                        className="dlob-rail-beam h-full w-1/2 rounded-full"
                        style={{
                          background:
                            'linear-gradient(90deg, transparent, rgba(251,191,36,0.9), rgba(255,255,255,1), rgba(16,185,129,0.9), transparent)',
                          boxShadow: '0 0 18px rgba(251,191,36,0.8)',
                        }}
                      />
                    )}
                  </div>

                  {/* Back Peeking Cards (Card 3 & Card 2) — light wave hits them in stagger! */}
                  {nextDeckPlayers[1] && (
                    <div className="pointer-events-none absolute opacity-35 scale-[0.86] translate-x-10 sm:translate-x-16 rotate-[6deg] transition-all duration-500">
                      <LevelPlayerCard
                        player={nextDeckPlayers[1]}
                        flippable={false}
                        isVoteDeckCard
                        size="lg"
                        lightWaveKey={lightWaveKey}
                        lightWaveDelayMs={340}
                      />
                    </div>
                  )}

                  {nextDeckPlayers[0] && (
                    <div className="pointer-events-none absolute opacity-55 scale-[0.93] -translate-x-8 sm:-translate-x-14 -rotate-[4deg] transition-all duration-500">
                      <LevelPlayerCard
                        player={nextDeckPlayers[0]}
                        flippable={false}
                        isVoteDeckCard
                        size="lg"
                        lightWaveKey={lightWaveKey}
                        lightWaveDelayMs={170}
                      />
                    </div>
                  )}

                  {/* Top Active Card */}
                  <AnimatePresence mode="popLayout" custom={flyDirection}>
                    <motion.div
                      key={activeDeckPlayer.id}
                      initial={{ opacity: 0, scale: 0.92, y: 24 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{
                        opacity: 0,
                        x: flyDirection === 'right' ? 240 : -240,
                        rotate: flyDirection === 'right' ? 14 : -14,
                        scale: 0.9,
                      }}
                      transition={{ type: 'spring', stiffness: 320, damping: 26 }}
                      className="relative z-20"
                    >
                      <LevelPlayerCard
                        player={activeDeckPlayer}
                        previewTier={hoveredTier || activeDeckPlayer.myVote?.tier || null}
                        previewBadge={selectedBadge}
                        flippable={false}
                        isVoteDeckCard
                        size="lg"
                        lightWaveKey={lightWaveKey}
                        lightWaveDelayMs={0}
                      />
                    </motion.div>
                  </AnimatePresence>
                </div>

                {/* STEP 1 (OPTIONAL 1-TAP): BADGE JULUKAN */}
                <div className="w-full mt-4 p-4 rounded-2xl bg-zinc-900/75 border border-white/10 backdrop-blur-md space-y-4">
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
                        1. Opsional · 1 Tap Badge Julukan
                      </span>
                      {selectedBadge && (
                        <button
                          type="button"
                          onClick={() => setSelectedBadge(null)}
                          className="text-[10px] font-mono text-zinc-400 hover:text-white cursor-pointer"
                        >
                          Hapus badge
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2 justify-center">
                      {POLL_BADGES.map((badge) => {
                        const active = selectedBadge === badge.id;
                        return (
                          <button
                            key={badge.id}
                            type="button"
                            onClick={() => setSelectedBadge(active ? null : badge.id)}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-all cursor-pointer active:scale-95 ${
                              active
                                ? `${badge.colorClass} ring-2 ring-white/50 scale-[1.03] shadow-lg`
                                : 'bg-white/[0.04] text-zinc-300 border-white/10 hover:bg-white/[0.09]'
                            }`}
                          >
                            <span>{badge.emoji}</span>
                            <span>{badge.shortLabel}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* STEP 2 (1-TAP VOTE): CHOOSE TIER */}
                  <div className="pt-3 border-t border-white/10">
                    <p className="text-[11px] font-mono uppercase tracking-wider text-zinc-400 mb-2.5 text-center">
                      2. Tap Level {activeDeckPlayer.name} (Langsung Simpan &amp; Lanjut)
                    </p>
                    <div className="grid grid-cols-5 gap-1.5 sm:gap-2.5">
                      {[...POLL_TIERS].reverse().map((t) => {
                        const isPreviousPick = activeDeckPlayer.myVote?.tier === t.id;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            disabled={submittingVote}
                            onMouseEnter={() => setHoveredTier(t.id)}
                            onMouseLeave={() => setHoveredTier(null)}
                            onClick={() => handleCastVote(t.id)}
                            className={`group relative flex flex-col items-center justify-center py-2.5 sm:py-3 px-1 rounded-xl bg-gradient-to-b ${t.buttonBg} font-black shadow-lg transition-all hover:scale-[1.04] active:scale-95 disabled:opacity-50 cursor-pointer ${
                              isPreviousPick ? `ring-2 ${t.buttonActiveRing}` : ''
                            }`}
                          >
                            <span className="font-mono text-base sm:text-lg leading-none">
                              {t.shortLabel}
                            </span>
                            <span className="text-[9px] sm:text-[10px] font-bold opacity-85 mt-1 truncate max-w-full px-0.5">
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
                  </div>

                  {/* Secondary Deck Actions: Undo & Skip */}
                  <div className="flex items-center justify-between pt-2 border-t border-white/5">
                    <button
                      type="button"
                      onClick={handleUndo}
                      disabled={voteHistory.length === 0}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-zinc-400 hover:text-white hover:bg-white/5 disabled:opacity-30 transition-colors cursor-pointer"
                    >
                      <Undo2 className="w-3.5 h-3.5" />
                      Kembali
                    </button>

                    <button
                      type="button"
                      onClick={handleSkipPlayer}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold text-zinc-300 hover:text-white bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 transition-colors cursor-pointer"
                    >
                      <span>Lewati (Belum pernah main bareng)</span>
                      <SkipForward className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              /* Completed All Cards in Queue */
              <div className="my-12 p-8 rounded-3xl bg-zinc-900/80 border border-white/10 text-center space-y-4">
                <div className="w-14 h-14 rounded-2xl bg-emerald-500/20 border border-emerald-400/35 flex items-center justify-center mx-auto">
                  <Check className="w-7 h-7 text-emerald-400" />
                </div>
                <h2 className="text-xl font-black text-white">Semua Kartu Sudah Kamu Cek!</h2>
                <p className="text-sm text-zinc-400 max-w-md mx-auto">
                  Keren! Kamu sudah menilai <strong className="text-white">{myVotedCount}</strong>{' '}
                  pemain. Sekarang yuk lihat koleksi kartu hasil konsensus warga DLOB &amp; bagikan ke
                  grup WA!
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab('gallery')}
                    className="px-5 py-2.5 rounded-xl bg-white text-zinc-950 font-black text-xs hover:bg-zinc-200 transition-colors cursor-pointer"
                  >
                    Lihat Galeri Kartu
                  </button>
                  {skippedIds.size > 0 && (
                    <button
                      type="button"
                      onClick={handleResetSkipped}
                      className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold text-xs transition-colors cursor-pointer"
                    >
                      Tampilkan Lagi {skippedIds.size} yang Dilewati
                    </button>
                  )}
                </div>
              </div>
            )}
          </section>
        ) : activeTab === 'gallery' ? (
          /* ================================================================ */
          /* TAB 2: GALERI KARTU — SPOTLIGHT & GRID WITH 60s LIGHT RAIL       */
          /* ================================================================ */
          <section className="mt-8 space-y-6">
            {/* Filter & View Switcher Toolbar */}
            <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
              {/* Tier Filters */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
                {(
                  [
                    { id: 'ALL', label: 'Semua' },
                    { id: 'S', label: 'Tier S' },
                    { id: 'A', label: 'Tier A' },
                    { id: 'B', label: 'Tier B' },
                    { id: 'C', label: 'Tier C' },
                    { id: 'FUN', label: 'Fun' },
                    { id: 'UNRATED', label: 'Baru' },
                  ] as Array<{ id: 'ALL' | DisplayTier; label: string }>
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setGalleryTierFilter(item.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap border transition-colors cursor-pointer ${
                      galleryTierFilter === item.id
                        ? 'bg-amber-400 text-zinc-950 border-amber-300'
                        : 'bg-zinc-900/80 text-zinc-400 border-white/10 hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {/* Search + Layout Toggle */}
              <div className="flex items-center gap-2">
                <div className="relative flex-1 md:w-56">
                  <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={gallerySearch}
                    onChange={(e) => setGallerySearch(e.target.value)}
                    placeholder="Cari kartu pemain..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-zinc-900 border border-white/10 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-amber-400/50"
                  />
                </div>

                <div className="flex items-center bg-zinc-900 p-1 rounded-xl border border-white/10 shrink-0">
                  <button
                    type="button"
                    onClick={() => setGalleryLayout('spotlight')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer ${
                      galleryLayout === 'spotlight'
                        ? 'bg-white text-zinc-950'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                    title="Mode Panggung 3D"
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Stage</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setGalleryLayout('grid')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer ${
                      galleryLayout === 'grid'
                        ? 'bg-white text-zinc-950'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                    title="Mode Grid Koleksi"
                  >
                    <Grid3X3 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Grid</span>
                  </button>
                </div>
              </div>
            </div>

            {galleryPlayers.length === 0 ? (
              <div className="py-16 text-center rounded-3xl bg-zinc-900/60 border border-white/10 text-sm text-zinc-400">
                Tidak ada pemain yang cocok dengan filter ini.
              </div>
            ) : galleryLayout === 'spotlight' ? (
              /* SPOTLIGHT 3-CARD INTERACTIVE STAGE WITH TRAVELING LIGHT BEAM */
              <div className="relative py-8 sm:py-12 rounded-3xl bg-zinc-950/70 border border-white/10 overflow-hidden">
                {/* Luminous Horizontal Beam Rail Connecting the 3 Cards (fires every 60s) */}
                <div className="pointer-events-none absolute left-0 right-0 top-1/2 -translate-y-1/2 h-[3px] bg-white/[0.04] overflow-hidden">
                  {railPulseActive && (
                    <div
                      className="dlob-rail-beam h-full w-1/3"
                      style={{
                        background:
                          'linear-gradient(90deg, transparent, rgba(251,191,36,0.95), rgba(255,255,255,1), rgba(16,185,129,0.95), transparent)',
                        boxShadow: '0 0 24px rgba(251,191,36,0.85)',
                      }}
                    />
                  )}
                </div>

                <div className="relative z-10 flex items-center justify-center gap-4 sm:gap-8 px-4">
                  {/* Left Neighbor Card */}
                  {galleryPlayers.length > 1 && (
                    <div
                      onClick={() =>
                        setSpotlightIndex(
                          (spotlightIndex - 1 + galleryPlayers.length) % galleryPlayers.length
                        )
                      }
                      className="hidden md:block opacity-55 hover:opacity-80 scale-[0.82] -rotate-[5deg] transition-all duration-300 cursor-pointer"
                    >
                      <LevelPlayerCard
                        player={
                          galleryPlayers[
                            (spotlightIndex - 1 + galleryPlayers.length) % galleryPlayers.length
                          ]
                        }
                        flippable={false}
                        size="md"
                        lightWaveKey={lightWaveKey}
                        lightWaveDelayMs={0}
                      />
                    </div>
                  )}

                  {/* Center Active Spotlight Card (Flippable 3D!) */}
                  <div className="relative z-20">
                    <LevelPlayerCard
                      player={galleryPlayers[spotlightIndex]}
                      flippable={true}
                      size="lg"
                      lightWaveKey={lightWaveKey}
                      lightWaveDelayMs={180}
                    />
                  </div>

                  {/* Right Neighbor Card */}
                  {galleryPlayers.length > 2 && (
                    <div
                      onClick={() =>
                        setSpotlightIndex((spotlightIndex + 1) % galleryPlayers.length)
                      }
                      className="hidden md:block opacity-55 hover:opacity-80 scale-[0.82] rotate-[5deg] transition-all duration-300 cursor-pointer"
                    >
                      <LevelPlayerCard
                        player={galleryPlayers[(spotlightIndex + 1) % galleryPlayers.length]}
                        flippable={false}
                        size="md"
                        lightWaveKey={lightWaveKey}
                        lightWaveDelayMs={360}
                      />
                    </div>
                  )}
                </div>

                {/* Stage Navigation Controls */}
                <div className="relative z-20 mt-7 flex items-center justify-center gap-4">
                  <button
                    type="button"
                    onClick={() =>
                      setSpotlightIndex(
                        (spotlightIndex - 1 + galleryPlayers.length) % galleryPlayers.length
                      )
                    }
                    className="p-2.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white transition-colors cursor-pointer"
                    aria-label="Kartu sebelumnya"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <div className="text-center">
                    <p className="text-xs font-mono text-zinc-300">
                      {spotlightIndex + 1} / {galleryPlayers.length}
                    </p>
                    <p className="text-[10px] text-zinc-500 mt-0.5">
                      Tap kartu tengah untuk Flip 3D · Simpan PNG · Share WA
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setSpotlightIndex((spotlightIndex + 1) % galleryPlayers.length)
                    }
                    className="p-2.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white transition-colors cursor-pointer"
                    aria-label="Kartu berikutnya"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </div>
              </div>
            ) : (
              /* GRID KOLEKSI VIEW WITH SEQUENTIAL 60s TRAVELING LIGHT WAVE */
              <div className="space-y-6">
                <div className="relative">
                  {/* Subtle top traveling light rail indicator */}
                  <div className="pointer-events-none h-[2px] w-full bg-white/[0.04] rounded-full overflow-hidden mb-6">
                    {railPulseActive && (
                      <div
                        className="dlob-rail-beam h-full w-1/3"
                        style={{
                          background:
                            'linear-gradient(90deg, transparent, rgba(251,191,36,0.9), rgba(255,255,255,1), rgba(16,185,129,0.9), transparent)',
                        }}
                      />
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 place-items-center">
                    {galleryPlayers.slice(0, galleryVisibleCount).map((p, idx) => (
                      <LevelPlayerCard
                        key={p.id}
                        player={p}
                        flippable={true}
                        size="md"
                        lightWaveKey={lightWaveKey}
                        lightWaveDelayMs={(idx % 12) * 165}
                      />
                    ))}
                  </div>
                </div>

                {galleryVisibleCount < galleryPlayers.length && (
                  <div className="flex justify-center pt-2">
                    <button
                      type="button"
                      onClick={() => setGalleryVisibleCount((c) => c + 24)}
                      className="px-6 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-white transition-colors cursor-pointer"
                    >
                      Tampilkan Lebih Banyak ({galleryPlayers.length - galleryVisibleCount} tersisa)
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>
        ) : (
          /* ================================================================ */
          /* TAB 3: PAPAN TIER LIST & DLOB AWARDS                             */
          /* ================================================================ */
          <section className="mt-8 space-y-8">
            {/* DLOB Awards Spotlight (5 Badge Leaders) */}
            <div>
              <div className="flex items-center gap-2 mb-3">
                <Award className="w-4 h-4 text-amber-400" />
                <h2 className="text-sm font-black uppercase tracking-wider text-white">
                  DLOB Awards · Pemilik Julukan Terbanyak
                </h2>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {badgeAwards.map(({ badge, winner, count }) => (
                  <button
                    key={badge.id}
                    type="button"
                    disabled={!winner}
                    onClick={() => winner && setInspectedPlayer(winner)}
                    className="p-3.5 rounded-2xl bg-zinc-900/80 border border-white/10 hover:border-white/25 text-left transition-all disabled:opacity-60 cursor-pointer"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xl">{badge.emoji}</span>
                      {count > 0 && (
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-white/10 text-zinc-200">
                          {count} suara
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-black text-white mt-2">{badge.label}</p>
                    <p className="text-[11px] text-amber-300 font-bold mt-1 truncate">
                      {winner ? winner.name : 'Belum ada pemenang'}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            {/* Classic Tier List Rows */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-emerald-400" />
                  Papan Tier Konsensus Warga
                </h2>
                <span className="text-[11px] font-mono text-zinc-400">
                  Klik nama pemain untuk buka kartu FIFA-nya
                </span>
              </div>

              {POLL_TIERS.map((tier) => {
                const tierPlayers = players.filter((p) => p.consensusTier === tier.id);
                return (
                  <div
                    key={tier.id}
                    className="rounded-2xl bg-zinc-900/75 border border-white/10 overflow-hidden flex flex-col sm:flex-row"
                  >
                    {/* Tier Label Column */}
                    <div
                      className="sm:w-44 p-4 flex sm:flex-col items-center sm:items-start justify-between sm:justify-center gap-1 shrink-0"
                      style={{
                        background: tier.surfaceGradient,
                        borderRight: '1px solid rgba(255,255,255,0.08)',
                      }}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="font-mono text-2xl font-black"
                          style={{ color: tier.secondaryHex }}
                        >
                          {tier.shortLabel}
                        </span>
                        <div>
                          <p className="text-xs font-black text-white">{tier.title}</p>
                          <p className="text-[10px] text-zinc-400">{tierPlayers.length} pemain</p>
                        </div>
                      </div>
                    </div>

                    {/* Players List in Tier */}
                    <div className="flex-1 p-3.5 flex flex-wrap gap-2 items-center">
                      {tierPlayers.length === 0 ? (
                        <span className="text-xs text-zinc-500 italic px-2">
                          Belum ada pemain masuk {tier.label} — yuk mulai voting!
                        </span>
                      ) : (
                        tierPlayers.map((p) => {
                          const topBadge = getBadgeMeta(p.topBadge);
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => setInspectedPlayer(p)}
                              className="inline-flex items-center gap-2 pl-1.5 pr-3 py-1.5 rounded-full bg-black/50 hover:bg-white/10 border border-white/12 transition-all cursor-pointer"
                            >
                              {p.avatarUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={p.avatarUrl}
                                  alt={p.name}
                                  className="w-6 h-6 rounded-full object-cover border border-white/20"
                                />
                              ) : (
                                <span
                                  className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-black"
                                  style={{
                                    backgroundColor: tier.badgeBg,
                                    color: tier.badgeText,
                                  }}
                                >
                                  {p.name.slice(0, 2).toUpperCase()}
                                </span>
                              )}
                              <span className="text-xs font-bold text-white">{p.name}</span>
                              {p.ovr && (
                                <span
                                  className="font-mono text-[10px] font-black"
                                  style={{ color: tier.secondaryHex }}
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
      {/* MODAL 1: SELF-ASSESSMENT ("TEBAK LEVEL DIRI SENDIRI")            */}
      {/* ================================================================ */}
      <AnimatePresence>
        {showSelfModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
            onClick={() => setShowSelfModal(false)}
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-3xl bg-zinc-900 border border-white/15 p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-wider text-emerald-400">
                    Self-Rating Twist
                  </span>
                  <h3 className="text-lg font-black text-white mt-0.5">
                    Menurutmu, Kamu di Level Mana?
                  </h3>
                  <p className="text-xs text-zinc-400 mt-1">
                    Tebakanmu akan dibandingkan dengan suara warga DLOB di sisi belakang kartumu!
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSelfModal(false)}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Pick own name */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-zinc-300 block">Pilih Namamu</label>
                <input
                  type="text"
                  value={selfSearch}
                  onChange={(e) => setSelfSearch(e.target.value)}
                  placeholder="Ketik namamu..."
                  className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-white/10 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-emerald-400"
                />
                <select
                  value={selfSelectedPlayerId}
                  onChange={(e) => setSelfSelectedPlayerId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-zinc-800 border border-white/10 text-xs text-white focus:outline-none focus:border-emerald-400"
                >
                  <option value="">-- Pilih Nama Member --</option>
                  {players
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

              {/* Pick Self Tier */}
              <div className="space-y-2">
                <label className="text-xs font-bold text-zinc-300 block">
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

      {/* ================================================================ */}
      {/* MODAL 2: FULL CARD INSPECTOR (FROM TIER LIST / AWARDS)           */}
      {/* ================================================================ */}
      <AnimatePresence>
        {inspectedPlayer && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setInspectedPlayer(null)}
            className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex flex-col items-center justify-center p-4 gap-4"
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="flex flex-col items-center gap-4"
            >
              <LevelPlayerCard
                player={inspectedPlayer}
                flippable={true}
                size="lg"
                lightWaveKey={lightWaveKey}
                lightWaveDelayMs={0}
              />
              <button
                type="button"
                onClick={() => setInspectedPlayer(null)}
                className="px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                Tutup
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}
