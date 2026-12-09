'use client';

import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Crown, Download, RotateCw, Share2, Sparkles, Trophy, Users } from 'lucide-react';
import {
  DisplayTier,
  POLL_BADGES,
  POLL_TIERS,
  PollBadgeId,
  PollPlayerCardData,
  PollTier,
  getBadgeMeta,
  getSelfVsCommunityVerdict,
  getTierMeta,
  scoreToOvr,
  TIER_SCORE_MAP,
} from '@/lib/levelPollingConfig';

interface LevelPlayerCardProps {
  player: PollPlayerCardData;
  /** Override displayed tier (e.g. live preview during voting) */
  previewTier?: DisplayTier | null;
  /** Override displayed badge (e.g. live 1-tap badge preview during voting) */
  previewBadge?: PollBadgeId | null;
  /** Allow 3D flip on click to reveal vote breakdown & PNG download */
  flippable?: boolean;
  /** Increments every 60 seconds to trigger the traveling light beam sweep */
  lightWaveKey?: number;
  /** Stagger delay in ms so the light travels sequentially across adjacent cards */
  lightWaveDelayMs?: number;
  /** Card size preset */
  size?: 'lg' | 'md' | 'sm';
  /** Show compact voting preview hint */
  isVoteDeckCard?: boolean;
  className?: string;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'DL';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function LevelPlayerCard({
  player,
  previewTier = null,
  previewBadge = null,
  flippable = true,
  lightWaveKey = 0,
  lightWaveDelayMs = 0,
  size = 'md',
  isVoteDeckCard = false,
  className = '',
}: LevelPlayerCardProps) {
  const [isFlipped, setIsFlipped] = useState(false);
  const [beamActive, setBeamActive] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [imgError, setImgError] = useState(false);
  const frontCaptureRef = useRef<HTMLDivElement>(null);

  // Trigger staggered light-beam sweep whenever the 60s wave ticks
  useEffect(() => {
    if (lightWaveKey <= 0) return;
    let endTimer: ReturnType<typeof setTimeout> | null = null;
    const startTimer = setTimeout(() => {
      setBeamActive(true);
      endTimer = setTimeout(() => {
        setBeamActive(false);
      }, 1450);
    }, lightWaveDelayMs);

    return () => {
      clearTimeout(startTimer);
      if (endTimer) clearTimeout(endTimer);
    };
  }, [lightWaveKey, lightWaveDelayMs]);

  // Reset image error if player changes (important in Card Deck mode)
  useEffect(() => {
    setImgError(false);
    setIsFlipped(false);
  }, [player.id]);

  const activeTier: DisplayTier = previewTier || player.consensusTier;
  const tierMeta = getTierMeta(activeTier);

  const displayedOvr = previewTier && previewTier !== 'UNRATED'
    ? scoreToOvr(TIER_SCORE_MAP[previewTier])
    : player.ovr;

  const activeBadgeId = previewBadge !== null ? previewBadge : player.topBadge;
  const activeBadge = getBadgeMeta(activeBadgeId);

  const branchLabel = player.canSwitchBranch
    ? 'DLOB + DLBC'
    : player.branchId === 'dlob-cikupa'
    ? 'DLBC'
    : 'DLOB';

  const branchBadgeClass = player.canSwitchBranch
    ? 'bg-amber-400/20 text-amber-200 border-amber-300/40'
    : player.branchId === 'dlob-cikupa'
    ? 'bg-emerald-400/20 text-emerald-200 border-emerald-300/40'
    : 'bg-sky-400/20 text-sky-200 border-sky-300/40';

  const sizeClasses =
    size === 'lg'
      ? 'w-[295px] sm:w-[325px] h-[430px] sm:h-[468px]'
      : size === 'sm'
      ? 'w-[225px] h-[332px]'
      : 'w-full max-w-[276px] h-[404px]';

  const verdict = getSelfVsCommunityVerdict(player.selfTier, player.consensusTier);

  const topBadgesSorted = POLL_BADGES.map((b) => ({
    ...b,
    count: player.badgeCounts[b.id] || 0,
  }))
    .filter((b) => b.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, 3);

  const handleDownloadPng = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!frontCaptureRef.current || downloading) return;
    setDownloading(true);
    const wasFlipped = isFlipped;
    try {
      if (wasFlipped) {
        setIsFlipped(false);
        await new Promise((r) => setTimeout(r, 420));
      }
      const html2canvas = (await import('html2canvas')).default;
      const canvas = await html2canvas(frontCaptureRef.current, {
        useCORS: true,
        allowTaint: false,
        backgroundColor: null,
        scale: 2.5,
        logging: false,
      });
      const link = document.createElement('a');
      const safeName = player.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      link.download = `dlob-card-${safeName}-${activeTier.toLowerCase()}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    } catch (err) {
      console.error('Failed to export card PNG:', err);
      alert('Gagal menyimpan gambar kartu. Coba lagi ya!');
    } finally {
      setDownloading(false);
    }
  };

  const handleShareWa = (e: React.MouseEvent) => {
    e.stopPropagation();
    const tierText = activeTier === 'UNRATED' ? 'Belum Dinilai' : `${tierMeta.label} (${tierMeta.title})`;
    const ovrText = displayedOvr ? `${displayedOvr} OVR` : 'Mystery OVR';
    const badgeText = activeBadge ? ` · Julukan: ${activeBadge.emoji} ${activeBadge.label}` : '';
    const url = typeof window !== 'undefined' ? `${window.location.origin}/level-polling` : 'https://www.dlobcommunity.com/level-polling';
    const text = `🏸 Kartu Level DLOB Community!\n\nPemain: *${player.name}* (${branchLabel})\nLevel Versi Warga: *${tierText}* — *${ovrText}*${badgeText}\nTotal Suara: ${player.totalVotes} voter\n\nIkutan vote & cek kartu kamu juga di sini:\n${url}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  const showPhoto = Boolean(player.avatarUrl) && !imgError;

  return (
    <div
      className={`relative select-none ${sizeClasses} ${className}`}
      style={{ perspective: '1250px' }}
    >
      {/* Ambient Outer Glow Behind Card */}
      <div
        className="pointer-events-none absolute -inset-2 rounded-[28px] blur-xl transition-opacity duration-700"
        style={{
          background: tierMeta.glowRgba,
          opacity: beamActive ? 0.72 : activeTier === 'S' ? 0.42 : 0.22,
        }}
      />

      {/* 3D Flip Container */}
      <motion.div
        animate={{ rotateY: isFlipped ? 180 : 0 }}
        transition={{ type: 'spring', stiffness: 240, damping: 24 }}
        onClick={() => {
          if (flippable) setIsFlipped((prev) => !prev);
        }}
        className={`relative w-full h-full preserve-3d ${flippable ? 'cursor-pointer' : ''}`}
      >
        {/* ================================================================ */}
        {/* FRONT FACE — FIFA COLLECTIBLE PLAYER CARD                         */}
        {/* ================================================================ */}
        <div
          ref={frontCaptureRef}
          className="absolute inset-0 backface-hidden rounded-[24px] p-[2.5px] shadow-2xl overflow-hidden"
          style={{
            background: tierMeta.borderGradient,
          }}
        >
          {/* Traveling Light Rim Pulse (fires on 60s wave) */}
          {beamActive && (
            <div
              className="pointer-events-none absolute inset-0 rounded-[24px] dlob-card-rim-glow z-30"
              style={{
                boxShadow: `inset 0 0 24px ${tierMeta.secondaryHex}, 0 0 28px ${tierMeta.accentHex}`,
              }}
            />
          )}

          {/* Inner Metallic Card Body */}
          <div
            className="relative w-full h-full rounded-[21.5px] overflow-hidden flex flex-col justify-between"
            style={{
              background: tierMeta.surfaceGradient,
            }}
          >
            {/* Holographic / Metallic Foil Sheen */}
            <div
              className={`pointer-events-none absolute inset-0 dlob-holo-foil ${
                activeTier === 'S' ? 'opacity-95' : 'opacity-65'
              }`}
              style={{
                backgroundImage: tierMeta.foilGradient,
              }}
            />

            {/* Subtle Badminton Court Geometry Watermark */}
            <div className="pointer-events-none absolute inset-0 opacity-[0.08]">
              <div className="absolute top-6 left-4 right-4 bottom-24 border border-white/60 rounded-xl" />
              <div className="absolute top-1/2 left-4 right-4 h-px bg-white/60" />
              <div className="absolute top-6 bottom-24 left-1/2 w-px bg-white/40" />
            </div>

            {/* 60-SECOND TRAVELING LIGHT BEAM SWEEP */}
            {beamActive && (
              <div className="pointer-events-none absolute inset-0 overflow-hidden z-30">
                <div
                  className="dlob-card-light-beam absolute -top-12 -bottom-12 w-24"
                  style={{
                    background: `linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.12) 22%, rgba(255,255,255,0.88) 50%, ${tierMeta.secondaryHex} 62%, transparent 100%)`,
                    filter: 'blur(2px)',
                  }}
                />
              </div>
            )}

            {/* TOP HEADER + FIFA LEFT STAT COLUMN + RIGHT PORTRAIT ZONE */}
            <div className="relative flex-1 px-4 pt-4 pb-1 flex">
              {/* FIFA Top-Left Stat Column (OVR, Tier, Branch, Badge Icon) */}
              <div className="relative z-20 flex flex-col items-center w-[72px] shrink-0 pt-1">
                {/* OVR Score */}
                <span
                  className="font-mono text-[42px] sm:text-[46px] font-black leading-[0.88] tracking-tighter drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)]"
                  style={{ color: tierMeta.secondaryHex }}
                >
                  {displayedOvr ?? '--'}
                </span>

                {/* Tier Letter */}
                <span
                  className="mt-1 font-mono text-sm font-black uppercase tracking-[0.2em]"
                  style={{ color: tierMeta.accentHex }}
                >
                  {activeTier === 'UNRATED' ? 'NEW' : activeTier === 'FUN' ? 'FUN' : `TIER ${activeTier}`}
                </span>

                {/* Engraved Divider */}
                <div
                  className="w-8 h-[1.5px] my-2 opacity-60"
                  style={{ background: tierMeta.secondaryHex }}
                />

                {/* Branch Crest */}
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[9px] font-mono font-bold tracking-wider border text-center leading-tight ${branchBadgeClass}`}
                >
                  {branchLabel}
                </span>

                {/* Tier S Crown or Active Badge Icon */}
                <div className="mt-2.5 flex flex-col items-center gap-1.5">
                  {activeTier === 'S' && (
                    <div className="w-8 h-8 rounded-full bg-amber-400/20 border border-amber-300/50 flex items-center justify-center shadow-[0_0_14px_rgba(251,191,36,0.45)]">
                      <Crown className="w-4 h-4 text-amber-200" />
                    </div>
                  )}
                  {activeBadge && (
                    <div
                      className="w-9 h-9 rounded-full bg-black/45 border border-white/20 flex items-center justify-center text-base shadow-lg backdrop-blur-xs"
                      title={activeBadge.label}
                    >
                      <span>{activeBadge.emoji}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* FIFA Hero Portrait Stage (Right / Center-Right) */}
              <div className="relative flex-1 flex items-end justify-center -ml-3 -mr-2 overflow-visible">
                {/* Spotlight Halo Behind Portrait */}
                <div
                  className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 w-40 h-40 rounded-full blur-2xl opacity-55"
                  style={{ background: tierMeta.accentHex }}
                />

                {showPhoto ? (
                  <div className="relative w-full h-[215px] sm:h-[235px] flex items-end justify-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={player.avatarUrl!}
                      alt={player.name}
                      crossOrigin="anonymous"
                      onError={() => setImgError(true)}
                      className="w-[180px] sm:w-[196px] h-[205px] sm:h-[225px] object-cover object-top rounded-t-3xl drop-shadow-[0_12px_20px_rgba(0,0,0,0.75)]"
                      style={{
                        maskImage:
                          'linear-gradient(to bottom, rgba(0,0,0,1) 66%, rgba(0,0,0,0.85) 80%, rgba(0,0,0,0) 100%)',
                        WebkitMaskImage:
                          'linear-gradient(to bottom, rgba(0,0,0,1) 66%, rgba(0,0,0,0.85) 80%, rgba(0,0,0,0) 100%)',
                      }}
                    />
                  </div>
                ) : (
                  /* High-Craft FIFA Icon Medallion Fallback when no photo uploaded yet */
                  <div className="relative w-full h-[200px] sm:h-[220px] flex items-center justify-center pb-3">
                    <div
                      className="relative w-32 h-32 sm:w-36 sm:h-36 rounded-full p-[2px] shadow-[0_14px_30px_rgba(0,0,0,0.65)]"
                      style={{ background: tierMeta.borderGradient }}
                    >
                      <div className="w-full h-full rounded-full bg-zinc-950/90 flex flex-col items-center justify-center relative overflow-hidden">
                        <div
                          className="absolute inset-0 opacity-25"
                          style={{ background: tierMeta.surfaceGradient }}
                        />
                        <span
                          className="relative z-10 font-black text-4xl sm:text-5xl tracking-tight"
                          style={{ color: tierMeta.secondaryHex }}
                        >
                          {getInitials(player.name)}
                        </span>
                        <span className="relative z-10 text-[9px] font-mono uppercase tracking-[0.22em] text-white/55 mt-1">
                          DLOB ICON
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Top-Right Micro Flip Hint or Vote Pill */}
              {flippable && !isVoteDeckCard && (
                <div className="absolute top-3 right-3 z-20 flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/45 border border-white/15 text-[9px] font-mono text-white/75 backdrop-blur-xs">
                  <RotateCw className="w-2.5 h-2.5" />
                  <span>FLIP</span>
                </div>
              )}
              {isVoteDeckCard && previewTier && (
                <div
                  className="absolute top-3 right-3 z-20 px-2 py-0.5 rounded-full text-[9px] font-mono font-bold uppercase tracking-wider border backdrop-blur-xs"
                  style={{
                    backgroundColor: tierMeta.badgeBg,
                    color: tierMeta.badgeText,
                    borderColor: `${tierMeta.accentHex}66`,
                  }}
                >
                  PREVIEW
                </div>
              )}
            </div>

            {/* LOWER NAMEPLATE & FIFA STATS SECTION */}
            <div className="relative z-20 px-4 pb-4 pt-1 bg-gradient-to-t from-black/85 via-black/60 to-transparent">
              {/* Engraved Metallic Divider with Center Diamond */}
              <div className="flex items-center gap-2 mb-2">
                <div
                  className="flex-1 h-px opacity-55"
                  style={{
                    background: `linear-gradient(90deg, transparent, ${tierMeta.secondaryHex})`,
                  }}
                />
                <div
                  className="w-1.5 h-1.5 rotate-45"
                  style={{ backgroundColor: tierMeta.secondaryHex }}
                />
                <div
                  className="flex-1 h-px opacity-55"
                  style={{
                    background: `linear-gradient(90deg, ${tierMeta.secondaryHex}, transparent)`,
                  }}
                />
              </div>

              {/* Player Name & Tier Title */}
              <div className="text-center">
                <h3 className="text-lg sm:text-xl font-black uppercase tracking-wide text-white truncate drop-shadow-[0_2px_6px_rgba(0,0,0,0.8)]">
                  {player.name}
                </h3>
                <p
                  className="text-[11px] font-mono font-bold uppercase tracking-[0.16em] mt-0.5"
                  style={{ color: tierMeta.secondaryHex }}
                >
                  {tierMeta.title}
                </p>
              </div>

              {/* Embossed Julukan Badge Row */}
              <div className="mt-2.5 flex items-center justify-center min-h-[26px]">
                {activeBadge ? (
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-[11px] font-bold border shadow-sm ${activeBadge.colorClass}`}
                  >
                    <span>{activeBadge.emoji}</span>
                    <span>{activeBadge.label}</span>
                    {!previewBadge && player.topBadgeCount > 0 && (
                      <span className="font-mono text-[10px] opacity-80">
                        ×{player.topBadgeCount}
                      </span>
                    )}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono text-zinc-400 bg-white/5 border border-white/10">
                    <Sparkles className="w-2.5 h-2.5" />
                    {isVoteDeckCard ? 'Tap 1 julukan (opsional)' : 'Belum ada julukan'}
                  </span>
                )}
              </div>

              {/* FIFA 3-Column Bottom Stats Strip */}
              <div className="mt-3 pt-2.5 border-t border-white/12 grid grid-cols-3 divide-x divide-white/12 text-center">
                <div>
                  <p className="font-mono text-sm font-black text-white leading-none">
                    {player.totalMatches}
                  </p>
                  <p className="text-[9px] font-mono uppercase tracking-widest text-zinc-400 mt-1">
                    MATCH
                  </p>
                </div>
                <div>
                  <p
                    className="font-mono text-sm font-black leading-none"
                    style={{ color: tierMeta.secondaryHex }}
                  >
                    {player.totalMatches > 0 ? `${player.winRate}%` : '—'}
                  </p>
                  <p className="text-[9px] font-mono uppercase tracking-widest text-zinc-400 mt-1">
                    WIN%
                  </p>
                </div>
                <div>
                  <p className="font-mono text-sm font-black text-white leading-none">
                    {player.totalVotes}
                  </p>
                  <p className="text-[9px] font-mono uppercase tracking-widest text-zinc-400 mt-1">
                    SUARA
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ================================================================ */}
        {/* BACK FACE — VOTE DISTRIBUTION, JULUKAN & SELF VS COMMUNITY TWIST */}
        {/* ================================================================ */}
        <div
          className="absolute inset-0 backface-hidden rounded-[24px] p-[2.5px] shadow-2xl overflow-hidden"
          style={{
            transform: 'rotateY(180deg)',
            background: tierMeta.borderGradient,
          }}
        >
          <div className="relative w-full h-full rounded-[21.5px] bg-[#0b0d12] p-4 flex flex-col justify-between text-white overflow-hidden">
            {/* Top Subtle Ambient */}
            <div
              className="pointer-events-none absolute -top-12 right-0 w-40 h-40 rounded-full blur-3xl opacity-25"
              style={{ background: tierMeta.accentHex }}
            />

            {/* Header */}
            <div className="relative z-10 flex items-start justify-between gap-2 pb-2.5 border-b border-white/10">
              <div className="min-w-0">
                <p className="text-[10px] font-mono uppercase tracking-widest text-zinc-400">
                  Rincian Suara Warga
                </p>
                <h4 className="text-base font-black text-white truncate">{player.name}</h4>
              </div>
              <span
                className="px-2 py-0.5 rounded-md font-mono text-xs font-black shrink-0"
                style={{
                  backgroundColor: tierMeta.badgeBg,
                  color: tierMeta.badgeText,
                }}
              >
                {displayedOvr ? `${displayedOvr} OVR` : 'NEW'}
              </span>
            </div>

            {/* Tier Distribution Bars */}
            <div className="relative z-10 space-y-1.5 my-2">
              {POLL_TIERS.map((t) => {
                const count = player.tierCounts[t.id] || 0;
                const pct = player.totalVotes > 0 ? Math.round((count / player.totalVotes) * 100) : 0;
                return (
                  <div key={t.id} className="flex items-center gap-2 text-[11px]">
                    <span
                      className="w-8 font-mono font-black text-left"
                      style={{ color: t.secondaryHex }}
                    >
                      {t.shortLabel}
                    </span>
                    <div className="flex-1 h-2 rounded-full bg-white/8 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: t.accentHex,
                        }}
                      />
                    </div>
                    <span className="w-9 text-right font-mono text-[10px] text-zinc-400">
                      {pct}%
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Top Julukan Breakdown */}
            <div className="relative z-10 py-2 border-t border-white/10">
              <p className="text-[10px] font-mono uppercase tracking-wider text-zinc-400 mb-1.5 flex items-center gap-1">
                <Trophy className="w-3 h-3 text-amber-400" />
                Julukan Terbanyak
              </p>
              {topBadgesSorted.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {topBadgesSorted.map((b) => (
                    <span
                      key={b.id}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${b.colorClass}`}
                    >
                      <span>{b.emoji}</span>
                      <span>{b.shortLabel}</span>
                      <span className="font-mono opacity-80">{b.count}</span>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-zinc-500 italic">Belum ada julukan masuk</p>
              )}
            </div>

            {/* Self-Assessment vs Community Verdict Twist */}
            <div className="relative z-10 rounded-xl p-2.5 bg-white/[0.04] border border-white/10">
              <p className="text-[9px] font-mono uppercase tracking-wider text-zinc-400 flex items-center gap-1">
                <Users className="w-3 h-3" />
                Kata Diri Sendiri vs Warga
              </p>
              <p
                className={`text-xs font-extrabold mt-0.5 ${
                  verdict.tone === 'humble'
                    ? 'text-emerald-400'
                    : verdict.tone === 'confident'
                    ? 'text-amber-400'
                    : verdict.tone === 'accurate'
                    ? 'text-sky-400'
                    : 'text-zinc-300'
                }`}
              >
                {verdict.title}
              </p>
              <p className="text-[10px] text-zinc-400 leading-snug mt-0.5">
                {verdict.subtitle}
              </p>
            </div>

            {/* Action Buttons: Download PNG & Share WA */}
            <div className="relative z-10 grid grid-cols-2 gap-2 pt-2.5 border-t border-white/10">
              <button
                type="button"
                onClick={handleDownloadPng}
                disabled={downloading}
                className="flex items-center justify-center gap-1.5 py-2 rounded-xl bg-white text-zinc-950 hover:bg-zinc-200 text-[11px] font-bold transition-colors disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                {downloading ? 'Saving...' : 'Simpan PNG'}
              </button>
              <button
                type="button"
                onClick={handleShareWa}
                className="flex items-center justify-center gap-1.5 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-400/35 text-[11px] font-bold transition-colors"
              >
                <Share2 className="w-3.5 h-3.5" />
                Share WA
              </button>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
