export type PollTier = 'S' | 'A' | 'B' | 'C' | 'FUN';
export type DisplayTier = PollTier | 'UNRATED';
export type PollBadgeId = 'smash' | 'defense' | 'netting' | 'carry' | 'hype';

export interface TierMeta {
  id: PollTier;
  label: string;
  shortLabel: string;
  title: string;
  tagline: string;
  scoreValue: number;
  ovrRange: [number, number];
  // Card styling tokens
  accentHex: string;
  secondaryHex: string;
  glowRgba: string;
  borderGradient: string;
  surfaceGradient: string;
  foilGradient: string;
  badgeBg: string;
  badgeText: string;
  buttonBg: string;
  buttonActiveRing: string;
}

export const POLL_TIERS: TierMeta[] = [
  {
    id: 'S',
    label: 'Tier S',
    shortLabel: 'S',
    title: 'Boss Lapangan',
    tagline: 'Jangan dilawan, carry utama',
    scoreValue: 5,
    ovrRange: [92, 99],
    accentHex: '#F59E0B',
    secondaryHex: '#FEF08A',
    glowRgba: 'rgba(245, 158, 11, 0.42)',
    borderGradient:
      'linear-gradient(135deg, #FEF08A 0%, #F59E0B 28%, #FFFBEB 50%, #D97706 72%, #FDE047 100%)',
    surfaceGradient:
      'radial-gradient(circle at 50% 18%, rgba(251, 191, 36, 0.34) 0%, rgba(120, 53, 15, 0.25) 45%, #120d05 100%)',
    foilGradient:
      'linear-gradient(115deg, transparent 15%, rgba(254, 240, 138, 0.22) 32%, rgba(236, 72, 153, 0.14) 46%, rgba(56, 189, 248, 0.18) 58%, rgba(254, 240, 138, 0.24) 72%, transparent 88%)',
    badgeBg: 'rgba(245, 158, 11, 0.2)',
    badgeText: '#FDE68A',
    buttonBg: 'from-amber-400 via-yellow-500 to-amber-600 text-zinc-950',
    buttonActiveRing: 'ring-amber-300',
  },
  {
    id: 'A',
    label: 'Tier A',
    shortLabel: 'A',
    title: 'Gacor / Carry',
    tagline: 'Konsisten & tukang gendong',
    scoreValue: 4,
    ovrRange: [84, 91],
    accentHex: '#10B981',
    secondaryHex: '#A7F3D0',
    glowRgba: 'rgba(16, 185, 129, 0.38)',
    borderGradient:
      'linear-gradient(135deg, #D1FAE5 0%, #10B981 30%, #E2E8F0 52%, #059669 75%, #6EE7B7 100%)',
    surfaceGradient:
      'radial-gradient(circle at 50% 18%, rgba(16, 185, 129, 0.30) 0%, rgba(6, 78, 59, 0.26) 45%, #061310 100%)',
    foilGradient:
      'linear-gradient(115deg, transparent 18%, rgba(226, 232, 240, 0.20) 36%, rgba(16, 185, 129, 0.24) 52%, rgba(167, 243, 208, 0.18) 68%, transparent 86%)',
    badgeBg: 'rgba(16, 185, 129, 0.2)',
    badgeText: '#A7F3D0',
    buttonBg: 'from-emerald-400 via-emerald-500 to-teal-600 text-zinc-950',
    buttonActiveRing: 'ring-emerald-300',
  },
  {
    id: 'B',
    label: 'Tier B',
    shortLabel: 'B',
    title: 'Solid Club',
    tagline: 'Aman diajak mabar, rally enak',
    scoreValue: 3,
    ovrRange: [76, 83],
    accentHex: '#3B82F6',
    secondaryHex: '#93C5FD',
    glowRgba: 'rgba(59, 130, 246, 0.36)',
    borderGradient:
      'linear-gradient(135deg, #DBEAFE 0%, #3B82F6 32%, #93C5FD 55%, #1D4ED8 78%, #60A5FA 100%)',
    surfaceGradient:
      'radial-gradient(circle at 50% 18%, rgba(59, 130, 246, 0.28) 0%, rgba(30, 58, 138, 0.28) 46%, #070d1a 100%)',
    foilGradient:
      'linear-gradient(115deg, transparent 20%, rgba(147, 197, 253, 0.20) 40%, rgba(59, 130, 246, 0.22) 55%, rgba(219, 234, 254, 0.16) 70%, transparent 85%)',
    badgeBg: 'rgba(59, 130, 246, 0.2)',
    badgeText: '#BFDBFE',
    buttonBg: 'from-sky-400 via-blue-500 to-blue-600 text-white',
    buttonActiveRing: 'ring-sky-300',
  },
  {
    id: 'C',
    label: 'Tier C',
    shortLabel: 'C',
    title: 'Kuda Hitam',
    tagline: 'Naik daun, sering bikin kejutan',
    scoreValue: 2,
    ovrRange: [68, 75],
    accentHex: '#D97706',
    secondaryHex: '#FDBA74',
    glowRgba: 'rgba(217, 119, 6, 0.34)',
    borderGradient:
      'linear-gradient(135deg, #FFEDD5 0%, #C2410C 32%, #FDBA74 52%, #9A3412 78%, #EA580C 100%)',
    surfaceGradient:
      'radial-gradient(circle at 50% 18%, rgba(234, 88, 12, 0.26) 0%, rgba(124, 45, 18, 0.26) 46%, #140b06 100%)',
    foilGradient:
      'linear-gradient(115deg, transparent 20%, rgba(253, 186, 116, 0.18) 42%, rgba(234, 88, 12, 0.18) 58%, transparent 82%)',
    badgeBg: 'rgba(234, 88, 12, 0.2)',
    badgeText: '#FED7AA',
    buttonBg: 'from-orange-400 via-amber-600 to-orange-700 text-white',
    buttonActiveRing: 'ring-orange-300',
  },
  {
    id: 'FUN',
    label: 'Fun',
    shortLabel: 'FUN',
    title: 'Tim Hore & Cardio',
    tagline: 'Main sehat, keringat & ketawa',
    scoreValue: 1,
    ovrRange: [60, 67],
    accentHex: '#F43F5E',
    secondaryHex: '#FDA4AF',
    glowRgba: 'rgba(244, 63, 94, 0.34)',
    borderGradient:
      'linear-gradient(135deg, #FFE4E6 0%, #F43F5E 32%, #FDBA74 55%, #BE123C 78%, #FB7185 100%)',
    surfaceGradient:
      'radial-gradient(circle at 50% 18%, rgba(244, 63, 94, 0.26) 0%, rgba(136, 19, 55, 0.24) 46%, #17080d 100%)',
    foilGradient:
      'linear-gradient(115deg, transparent 20%, rgba(253, 164, 175, 0.18) 40%, rgba(251, 146, 60, 0.18) 58%, transparent 82%)',
    badgeBg: 'rgba(244, 63, 94, 0.2)',
    badgeText: '#FECDD3',
    buttonBg: 'from-rose-400 via-rose-500 to-orange-500 text-white',
    buttonActiveRing: 'ring-rose-300',
  },
];

export const UNRATED_THEME = {
  id: 'UNRATED' as const,
  label: 'Belum Dinilai',
  shortLabel: '?',
  title: 'Mystery Player',
  tagline: 'Menunggu suara warga DLOB',
  accentHex: '#94A3B8',
  secondaryHex: '#E2E8F0',
  glowRgba: 'rgba(148, 163, 184, 0.22)',
  borderGradient:
    'linear-gradient(135deg, #52525B 0%, #27272A 35%, #A1A1AA 52%, #18181B 75%, #52525B 100%)',
  surfaceGradient:
    'radial-gradient(circle at 50% 18%, rgba(148, 163, 184, 0.16) 0%, rgba(24, 24, 27, 0.85) 55%, #09090b 100%)',
  foilGradient:
    'linear-gradient(115deg, transparent 24%, rgba(255, 255, 255, 0.1) 48%, transparent 72%)',
  badgeBg: 'rgba(148, 163, 184, 0.14)',
  badgeText: '#CBD5E1',
};

export function getTierMeta(tier: DisplayTier) {
  if (tier === 'UNRATED') return UNRATED_THEME;
  return POLL_TIERS.find((t) => t.id === tier) || UNRATED_THEME;
}

export interface BadgeMeta {
  id: PollBadgeId;
  emoji: string;
  label: string;
  shortLabel: string;
  description: string;
  colorClass: string;
}

export const POLL_BADGES: BadgeMeta[] = [
  {
    id: 'smash',
    emoji: '⚡',
    label: 'Smash Petir',
    shortLabel: 'Smash Petir',
    description: 'Pukulan keras bikin lawan ciut',
    colorClass: 'bg-amber-500/15 text-amber-300 border-amber-400/35',
  },
  {
    id: 'defense',
    emoji: '🧱',
    label: 'Tembok Defense',
    shortLabel: 'Tembok',
    description: 'Susah banget dimatiin',
    colorClass: 'bg-sky-500/15 text-sky-300 border-sky-400/35',
  },
  {
    id: 'netting',
    emoji: '🎯',
    label: 'Raja Netting',
    shortLabel: 'Raja Netting',
    description: 'Tipuan tipis & kontrol tajam',
    colorClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35',
  },
  {
    id: 'carry',
    emoji: '🔥',
    label: 'Tukang Gendong',
    shortLabel: 'Carry',
    description: 'Partner paling aman buat menang',
    colorClass: 'bg-orange-500/15 text-orange-300 border-orange-400/35',
  },
  {
    id: 'hype',
    emoji: '😂',
    label: 'Hype Man',
    shortLabel: 'Hype Man',
    description: 'Lapangan selalu rame & seru',
    colorClass: 'bg-rose-500/15 text-rose-300 border-rose-400/35',
  },
];

export function getBadgeMeta(id: PollBadgeId | null | undefined): BadgeMeta | null {
  if (!id) return null;
  return POLL_BADGES.find((b) => b.id === id) || null;
}

export const TIER_SCORE_MAP: Record<PollTier, number> = {
  S: 5,
  A: 4,
  B: 3,
  C: 2,
  FUN: 1,
};

export function scoreToTier(avgScore: number): PollTier {
  if (avgScore >= 4.45) return 'S';
  if (avgScore >= 3.55) return 'A';
  if (avgScore >= 2.55) return 'B';
  if (avgScore >= 1.65) return 'C';
  return 'FUN';
}

export function scoreToOvr(avgScore: number): number {
  // Maps 1.0 -> 63, 3.0 -> 80, 5.0 -> 97
  return Math.max(60, Math.min(99, Math.round(54.5 + avgScore * 8.5)));
}

export function getSelfVsCommunityVerdict(
  selfTier: PollTier | null,
  consensusTier: DisplayTier
): { title: string; subtitle: string; tone: 'humble' | 'confident' | 'accurate' | 'none' } {
  if (!selfTier || consensusTier === 'UNRATED') {
    return {
      title: 'Belum Ada Perbandingan',
      subtitle: selfTier
        ? `Ngaku di ${getTierMeta(selfTier).label}, menunggu suara warga`
        : 'Pemain belum mengisi tebakan level diri sendiri',
      tone: 'none',
    };
  }
  const diff = TIER_SCORE_MAP[consensusTier] - TIER_SCORE_MAP[selfTier];
  if (diff >= 1) {
    return {
      title: 'Merendah untuk Meroket!',
      subtitle: `Ngaku ${getTierMeta(selfTier).label}, tapi warga DLOB taruh di ${getTierMeta(consensusTier).label}`,
      tone: 'humble',
    };
  }
  if (diff <= -1) {
    return {
      title: 'PD Tingkat Dewa!',
      subtitle: `Ngaku ${getTierMeta(selfTier).label}, kata warga DLOB masih di ${getTierMeta(consensusTier).label}`,
      tone: 'confident',
    };
  }
  return {
    title: 'Tahu Diri & Akurat!',
    subtitle: `Tebakan sendiri & suara warga kompak di ${getTierMeta(consensusTier).label}`,
    tone: 'accurate',
  };
}

export interface PollPlayerCardData {
  id: string;
  name: string;
  avatarUrl: string | null;
  branchId: string;
  canSwitchBranch: boolean;
  totalMatches: number;
  wins: number;
  winRate: number;
  // Polling aggregates
  totalVotes: number;
  avgScore: number | null;
  ovr: number | null;
  consensusTier: DisplayTier;
  tierCounts: Record<PollTier, number>;
  badgeCounts: Record<PollBadgeId, number>;
  topBadge: PollBadgeId | null;
  topBadgeCount: number;
  selfTier: PollTier | null;
  myVote: { tier: PollTier; badge: PollBadgeId | null } | null;
}

export function upgradeAvatarUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  // Upgrade tiny Google OAuth avatars (=s96-c) to crisp 400px portraits
  if (url.includes('googleusercontent.com') && url.includes('=s96-c')) {
    return url.replace('=s96-c', '=s400-c');
  }
  return url;
}
