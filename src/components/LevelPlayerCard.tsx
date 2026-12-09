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
  getBadgeMeta,
  getSelfVsCommunityVerdict,
  getTierMeta,
  scoreToOvr,
  TIER_SCORE_MAP,
} from '@/lib/levelPollingConfig';

interface LevelPlayerCardProps {
  player: PollPlayerCardData;
  previewTier?: DisplayTier | null;
  previewBadge?: PollBadgeId | null;
  flippable?: boolean;
  lightWaveKey?: number;
  lightWaveDelayMs?: number;
  size?: 'lg' | 'md' | 'sm';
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

  useEffect(() => {
    setImgError(false);
    setIsFlipped(false);
  }, [player.id]);

  const activeTier: DisplayTier = previewTier || player.consensusTier;
  const tierMeta = getTierMeta(activeTier);

  const displayedOvr =
    previewTier && previewTier !== 'UNRATED'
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
    ? 'bg-amber-300/95 text-amber-950 border-white/60'
    : player.branchId === 'dlob-cikupa'
    ? 'bg-emerald-300/95 text-emerald-950 border-white/60'
    : 'bg-white/95 text-[#1d5eb0] border-white/80';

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
    const tierText =
      activeTier === 'UNRATED' ? 'Belum Dinilai' : `${tierMeta.label} (${tierMeta.title})`;
    const ovrText = displayedOvr ? `${displayedOvr} OVR` : 'Rising Star';
    const badgeText = activeBadge
      ? ` · Julukan: ${activeBadge.emoji} ${activeBadge.label}`
      : '';
    const url =
      typeof window !== 'undefined'
        ? `${window.location.origin}/level-polling`
        : 'https://www.dlobcommunity.com/level-polling';
    const text = `🏸 Kartu Level DLOB Community!\n\nPemain: *${player.name}* (${branchLabel})\nLevel Versi Warga: *${tierText}* — *${ovrText}*${badgeText}\nTotal Suara: ${player.totalVotes} voter\n\nIkutan vote & cek kartu kamu juga di sini:\n${url}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  const showPhoto = Boolean(player.avatarUrl) && !imgError;

  return (
    <div
      className={`relative select-none ${sizeClasses} ${className}`}
      style={{ perspective: '1250px' }}
    >
      {/* Colorful Ambient Halo Behind Card */}
      <div
        className="pointer-events-none absolute -inset-2 rounded-[28px] blur-xl transition-opacity duration-700"
        style={{
          background: tierMeta.glowRgba,
          opacity: beamActive ? 0.85 : activeTier === 'S' ? 0.55 : 0.34,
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
        {/* FRONT FACE — BRIGHT VIBRANT FIFA COLLECTIBLE CARD                */}
        {/* ================================================================ */}
        <div
          ref={frontCaptureRef}
          className="absolute inset-0 backface-hidden rounded-[24px] p-[3px] shadow-[0_20px_48px_-14px_rgba(36,116,199,0.45)] overflow-hidden"
          style={{
            background: tierMeta.borderGradient,
          }}
        >
          {/* Traveling Light Rim Pulse (fires on 60s wave) */}
          {beamActive && (
            <div
              className="pointer-events-none absolute inset-0 rounded-[24px] dlob-card-rim-glow z-30"
              style={{
                boxShadow: `inset 0 0 28px #FFFFFF, 0 0 32px ${tierMeta.accentHex}`,
              }}
            />
          )}

          {/* Inner Vibrant Metallic Card Body */}
          <div
            className="relative w-full h-full rounded-[21px] overflow-hidden flex flex-col justify-between"
            style={{
              background: tierMeta.surfaceGradient,
            }}
          >
            {/* Bright Sunburst Top Light */}
            <div className="pointer-events-none absolute -top-14 left-1/2 -translate-x-1/2 w-64 h-44 rounded-full bg-white/30 blur-2xl" />

            {/* Holographic / Metallic Foil Sheen */}
            <div
              className={`pointer-events-none absolute inset-0 dlob-holo-foil ${
                activeTier === 'S' ? 'opacity-100' : 'opacity-80'
              }`}
              style={{
                backgroundImage: tierMeta.foilGradient,
              }}
            />

            {/* Crisp White Badminton Court Geometry Watermark */}
            <div className="pointer-events-none absolute inset-0 opacity-[0.14]">
              <div className="absolute top-5 left-4 right-4 bottom-24 border border-white rounded-xl" />
              <div className="absolute top-1/2 left-4 right-4 h-px bg-white" />
              <div className="absolute top-5 bottom-24 left-1/2 w-px bg-white/75" />
            </div>

            {/* 60-SECOND TRAVELING LIGHT BEAM SWEEP */}
            {beamActive && (
              <div className="pointer-events-none absolute inset-0 overflow-hidden z-30">
                <div
                  className="dlob-card-light-beam absolute -top-12 -bottom-12 w-28"
                  style={{
                    background:
                      'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.22) 22%, rgba(255,255,255,0.96) 50%, rgba(254,240,138,0.85) 66%, transparent 100%)',
                    filter: 'blur(2px)',
                  }}
                />
              </div>
            )}

            {/* TOP HEADER + FIFA LEFT STAT COLUMN + RIGHT PORTRAIT ZONE */}
            <div className="relative flex-1 px-4 pt-4 pb-1 flex">
              {/* FIFA Top-Left Stat Column */}
              <div className="relative z-20 flex flex-col items-center w-[74px] shrink-0 pt-1">
                <span className="font-mono text-[42px] sm:text-[46px] font-black leading-[0.88] tracking-tighter text-white drop-shadow-[0_3px_10px_rgba(0,0,0,0.35)]">
                  {displayedOvr ?? '--'}
                </span>

                <span className="mt-1 font-mono text-xs font-black uppercase tracking-[0.18em] text-white/95 drop-shadow-xs">
                  {activeTier === 'UNRATED'
                    ? 'STAR'
                    : activeTier === 'FUN'
                    ? 'FUN'
                    : `TIER ${activeTier}`}
                </span>

                <div className="w-8 h-[2px] my-2 bg-white/65 rounded-full" />

                <span
                  className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-black tracking-wider border text-center leading-tight shadow-xs ${branchBadgeClass}`}
                >
                  {branchLabel}
                </span>

                {/* Tier S Crown or Active Badge Icon */}
                <div className="mt-2.5 flex flex-col items-center gap-1.5">
                  {activeTier === 'S' && (
                    <div className="w-8 h-8 rounded-full bg-white/90 border border-amber-300 flex items-center justify-center shadow-md">
                      <Crown className="w-4 h-4 text-amber-600" />
                    </div>
                  )}
                  {activeBadge && (
                    <div
                      className="w-9 h-9 rounded-full bg-white/90 border border-white flex items-center justify-center text-base shadow-md"
                      title={activeBadge.label}
                    >
                      <span>{activeBadge.emoji}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* FIFA Hero Portrait Stage */}
              <div className="relative flex-1 flex items-end justify-center -ml-3 -mr-2 overflow-visible">
                {/* Bright White-Halo Spotlight Behind Player */}
                <div className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 w-40 h-40 rounded-full bg-white/40 blur-2xl" />

                {showPhoto ? (
                  <div className="relative w-full h-[215px] sm:h-[235px] flex items-end justify-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={player.avatarUrl!}
                      alt={player.name}
                      crossOrigin="anonymous"
                      onError={() => setImgError(true)}
                      className="w-[180px] sm:w-[196px] h-[205px] sm:h-[225px] object-cover object-top rounded-t-3xl drop-shadow-[0_12px_20px_rgba(0,0,0,0.32)]"
                      style={{
                        maskImage:
                          'linear-gradient(to bottom, rgba(0,0,0,1) 68%, rgba(0,0,0,0.86) 82%, rgba(0,0,0,0) 100%)',
                        WebkitMaskImage:
                          'linear-gradient(to bottom, rgba(0,0,0,1) 68%, rgba(0,0,0,0.86) 82%, rgba(0,0,0,0) 100%)',
                      }}
                    />
                  </div>
                ) : (
                  /* Crisp Bright White & Metallic Icon Medallion */
                  <div className="relative w-full h-[200px] sm:h-[220px] flex items-center justify-center pb-3">
                    <div className="relative w-32 h-32 sm:w-36 sm:h-36 rounded-full p-[3px] bg-white/85 shadow-[0_14px_30px_rgba(0,0,0,0.22)]">
                      <div
                        className="w-full h-full rounded-full flex flex-col items-center justify-center relative overflow-hidden"
                        style={{ background: tierMeta.surfaceGradient }}
                      >
                        <div className="absolute inset-0 bg-white/15" />
                        <span className="relative z-10 font-black text-4xl sm:text-5xl tracking-tight text-white drop-shadow-[0_3px_8px_rgba(0,0,0,0.28)]">
                          {getInitials(player.name)}
                        </span>
                        <span className="relative z-10 text-[9px] font-mono font-bold uppercase tracking-[0.22em] text-white/90 mt-1">
                          DLOB ICON
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Top-Right Flip Hint or Preview Pill */}
              {flippable && !isVoteDeckCard && (
                <div className="absolute top-3 right-3 z-20 flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/90 border border-white text-[9px] font-mono font-bold text-zinc-800 shadow-sm">
                  <RotateCw className="w-2.5 h-2.5 text-[#2474c7]" />
                  <span>FLIP</span>
                </div>
              )}
              {isVoteDeckCard && previewTier && (
                <div className="absolute top-3 right-3 z-20 px-2.5 py-0.5 rounded-full text-[9px] font-mono font-black uppercase tracking-wider bg-white/95 text-zinc-900 shadow-sm">
                  PREVIEW
                </div>
              )}
            </div>

            {/* LOWER NAMEPLATE — CRISP FROSTED WHITE & DEEP CONTRAST BAND */}
            <div className="relative z-20 mx-2.5 mb-2.5 px-3.5 py-3 rounded-[16px] bg-white/95 backdrop-blur-md shadow-inner border border-white">
              {/* Player Name & Tier Title */}
              <div className="text-center">
                <h3 className="text-base sm:text-lg font-black uppercase tracking-wide text-zinc-950 truncate">
                  {player.name}
                </h3>
                <p
                  className="text-[10px] font-mono font-extrabold uppercase tracking-[0.16em] mt-0.5"
                  style={{ color: tierMeta.accentHex }}
                >
                  {tierMeta.title}
                </p>
              </div>

              {/* Embossed Julukan Badge Row */}
              <div className="mt-2 flex items-center justify-center min-h-[24px]">
                {activeBadge ? (
                  <span
                    className={`inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-[11px] font-bold border shadow-2xs ${activeBadge.colorClass}`}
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
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono text-slate-500 bg-slate-100 border border-slate-200/80">
                    <Sparkles className="w-2.5 h-2.5 text-[#2474c7]" />
                    {isVoteDeckCard ? 'Tap 1 julukan (opsional)' : 'Belum ada julukan'}
                  </span>
                )}
              </div>

              {/* FIFA 3-Column Bottom Stats Strip */}
              <div className="mt-2.5 pt-2 border-t border-slate-200/90 grid grid-cols-3 divide-x divide-slate-200/90 text-center">
                <div>
                  <p className="font-mono text-sm font-black text-zinc-950 leading-none">
                    {player.totalMatches}
                  </p>
                  <p className="text-[9px] font-mono font-semibold uppercase tracking-widest text-slate-500 mt-1">
                    MATCH
                  </p>
                </div>
                <div>
                  <p
                    className="font-mono text-sm font-black leading-none"
                    style={{ color: tierMeta.accentHex }}
                  >
                    {player.totalMatches > 0 ? `${player.winRate}%` : '—'}
                  </p>
                  <p className="text-[9px] font-mono font-semibold uppercase tracking-widest text-slate-500 mt-1">
                    WIN%
                  </p>
                </div>
                <div>
                  <p className="font-mono text-sm font-black text-zinc-950 leading-none">
                    {player.totalVotes}
                  </p>
                  <p className="text-[9px] font-mono font-semibold uppercase tracking-widest text-slate-500 mt-1">
                    SUARA
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ================================================================ */}
        {/* BACK FACE — BRIGHT WHITE CLEAN STATS & VERDICT                   */}
        {/* ================================================================ */}
        <div
          className="absolute inset-0 backface-hidden rounded-[24px] p-[3px] shadow-[0_20px_48px_-14px_rgba(36,116,199,0.38)] overflow-hidden"
          style={{
            transform: 'rotateY(180deg)',
            background: tierMeta.borderGradient,
          }}
        >
          <div className="relative w-full h-full rounded-[21px] bg-white p-4 flex flex-col justify-between text-zinc-900 overflow-hidden">
            {/* Soft Sky/Tier Top Wash */}
            <div
              className="pointer-events-none absolute -top-12 right-0 w-40 h-40 rounded-full blur-3xl opacity-20"
              style={{ background: tierMeta.accentHex }}
            />

            {/* Header */}
            <div className="relative z-10 flex items-start justify-between gap-2 pb-2.5 border-b border-slate-100">
              <div className="min-w-0">
                <p className="text-[10px] font-mono font-bold uppercase tracking-widest text-[#2474c7]">
                  Rincian Suara Warga
                </p>
                <h4 className="text-base font-black text-zinc-950 truncate">{player.name}</h4>
              </div>
              <span
                className="px-2.5 py-0.5 rounded-full font-mono text-xs font-black shrink-0 border"
                style={{
                  backgroundColor: tierMeta.badgeBg,
                  color: tierMeta.badgeText,
                  borderColor: `${tierMeta.accentHex}44`,
                }}
              >
                {displayedOvr ? `${displayedOvr} OVR` : 'STAR'}
              </span>
            </div>

            {/* Tier Distribution Bars */}
            <div className="relative z-10 space-y-1.5 my-2">
              {POLL_TIERS.map((t) => {
                const count = player.tierCounts[t.id] || 0;
                const pct =
                  player.totalVotes > 0 ? Math.round((count / player.totalVotes) * 100) : 0;
                return (
                  <div key={t.id} className="flex items-center gap-2 text-[11px]">
                    <span
                      className="w-8 font-mono font-black text-left"
                      style={{ color: t.accentHex }}
                    >
                      {t.shortLabel}
                    </span>
                    <div className="flex-1 h-2.5 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: t.accentHex,
                        }}
                      />
                    </div>
                    <span className="w-9 text-right font-mono text-[10px] font-bold text-slate-600">
                      {pct}%
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Top Julukan Breakdown */}
            <div className="relative z-10 py-2 border-t border-slate-100">
              <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-slate-500 mb-1.5 flex items-center gap-1">
                <Trophy className="w-3 h-3 text-amber-500" />
                Julukan Terbanyak
              </p>
              {topBadgesSorted.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {topBadgesSorted.map((b) => (
                    <span
                      key={b.id}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${b.colorClass}`}
                    >
                      <span>{b.emoji}</span>
                      <span>{b.shortLabel}</span>
                      <span className="font-mono opacity-80">{b.count}</span>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-[11px] text-slate-400 italic">Belum ada julukan masuk</p>
              )}
            </div>

            {/* Self-Assessment vs Community Verdict Twist */}
            <div className="relative z-10 rounded-xl p-2.5 bg-sky-50/80 border border-sky-100">
              <p className="text-[9px] font-mono font-bold uppercase tracking-wider text-[#2474c7] flex items-center gap-1">
                <Users className="w-3 h-3" />
                Kata Diri Sendiri vs Warga
              </p>
              <p
                className={`text-xs font-black mt-0.5 ${
                  verdict.tone === 'humble'
                    ? 'text-emerald-600'
                    : verdict.tone === 'confident'
                    ? 'text-amber-600'
                    : verdict.tone === 'accurate'
                    ? 'text-[#2474c7]'
                    : 'text-slate-700'
                }`}
              >
                {verdict.title}
              </p>
              <p className="text-[10px] text-slate-600 leading-snug mt-0.5">{verdict.subtitle}</p>
            </div>

            {/* Action Buttons: Download PNG & Share WA */}
            <div className="relative z-10 grid grid-cols-2 gap-2 pt-2.5 border-t border-slate-100">
              <button
                type="button"
                onClick={handleDownloadPng}
                disabled={downloading}
                className="flex items-center justify-center gap-1.5 py-2 rounded-xl bg-[#2474c7] hover:bg-[#1d5eb0] text-white text-[11px] font-bold transition-colors shadow-sm disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                {downloading ? 'Saving...' : 'Simpan PNG'}
              </button>
              <button
                type="button"
                onClick={handleShareWa}
                className="flex items-center justify-center gap-1.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-[11px] font-bold transition-colors shadow-sm"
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
