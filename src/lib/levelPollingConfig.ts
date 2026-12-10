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
  // Bright vibrant FIFA card styling tokens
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
  rowTintBg: string;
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
    secondaryHex: '#FFFBEB',
    glowRgba: 'rgba(245, 158, 11, 0.45)',
    borderGradient:
      'linear-gradient(135deg, #FEF9C3 0%, #F59E0B 26%, #FFFFFF 50%, #D97706 74%, #FDE047 100%)',
    surfaceGradient:
      'linear-gradient(160deg, #FDE047 0%, #F59E0B 38%, #D97706 74%, #92400E 100%)',
    foilGradient:
      'linear-gradient(115deg, transparent 14%, rgba(255, 255, 255, 0.42) 32%, rgba(254, 240, 138, 0.34) 46%, rgba(56, 189, 248, 0.24) 58%, rgba(255, 255, 255, 0.38) 72%, transparent 88%)',
    badgeBg: 'rgba(255, 251, 235, 0.92)',
    badgeText: '#92400E',
    buttonBg: 'from-yellow-300 via-amber-400 to-amber-500 text-amber-950',
    buttonActiveRing: 'ring-amber-400',
    rowTintBg: 'bg-amber-50/80 border-amber-200/80',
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
    secondaryHex: '#ECFDF5',
    glowRgba: 'rgba(16, 185, 129, 0.4)',
    borderGradient:
      'linear-gradient(135deg, #ECFDF5 0%, #10B981 30%, #FFFFFF 52%, #059669 75%, #6EE7B7 100%)',
    surfaceGradient:
      'linear-gradient(160deg, #34D399 0%, #10B981 40%, #059669 76%, #065F46 100%)',
    foilGradient:
      'linear-gradient(115deg, transparent 16%, rgba(255, 255, 255, 0.38) 36%, rgba(167, 243, 208, 0.32) 54%, rgba(255, 255, 255, 0.28) 70%, transparent 86%)',
    badgeBg: 'rgba(236, 253, 245, 0.92)',
    badgeText: '#065F46',
    buttonBg: 'from-emerald-300 via-emerald-500 to-teal-600 text-white',
    buttonActiveRing: 'ring-emerald-400',
    rowTintBg: 'bg-emerald-50/80 border-emerald-200/80',
  },
  {
    id: 'B',
    label: 'Tier B',
    shortLabel: 'B',
    title: 'Solid Club',
    tagline: 'Aman diajak mabar, rally enak',
    scoreValue: 3,
    ovrRange: [76, 83],
    accentHex: '#2474C7',
    secondaryHex: '#EFF6FF',
    glowRgba: 'rgba(36, 116, 199, 0.42)',
    borderGradient:
      'linear-gradient(135deg, #E0F2FE 0%, #38BDF8 28%, #FFFFFF 52%, #2474C7 76%, #60A5FA 100%)',
    surfaceGradient:
      'linear-gradient(160deg, #38BDF8 0%, #2474C7 42%, #1D4ED8 78%, #1E3A8A 100%)',
    foilGradient:
      'linear-gradient(115deg, transparent 18%, rgba(255, 255, 255, 0.38) 38%, rgba(186, 230, 253, 0.3) 56%, rgba(255, 255, 255, 0.26) 72%, transparent 86%)',
    badgeBg: 'rgba(239, 246, 255, 0.92)',
    badgeText: '#1E40AF',
    buttonBg: 'from-sky-400 via-[#2474c7] to-blue-700 text-white',
    buttonActiveRing: 'ring-sky-400',
    rowTintBg: 'bg-sky-50/80 border-sky-200/80',
  },
  {
    id: 'C',
    label: 'Tier C',
    shortLabel: 'C',
    title: 'Kuda Hitam',
    tagline: 'Naik daun, sering bikin kejutan',
    scoreValue: 2,
    ovrRange: [68, 75],
    accentHex: '#EA580C',
    secondaryHex: '#FFF7ED',
    glowRgba: 'rgba(249, 115, 22, 0.38)',
    borderGradient:
      'linear-gradient(135deg, #FFEDD5 0%, #FB923C 30%, #FFFFFF 52%, #EA580C 76%, #FDBA74 100%)',
    surfaceGradient:
      'linear-gradient(160deg, #FDBA74 0%, #F97316 40%, #EA580C 76%, #9A3412 100%)',
    foilGradient:
      'linear-gradient(115deg, transparent 18%, rgba(255, 255, 255, 0.36) 40%, rgba(254, 215, 170, 0.28) 58%, transparent 84%)',
    badgeBg: 'rgba(255, 247, 237, 0.92)',
    badgeText: '#9A3412',
    buttonBg: 'from-orange-300 via-orange-500 to-amber-600 text-white',
    buttonActiveRing: 'ring-orange-400',
    rowTintBg: 'bg-orange-50/80 border-orange-200/80',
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
    secondaryHex: '#FFF1F2',
    glowRgba: 'rgba(244, 63, 94, 0.38)',
    borderGradient:
      'linear-gradient(135deg, #FFE4E6 0%, #FB7185 30%, #FFFFFF 52%, #EC4899 76%, #FDBA74 100%)',
    surfaceGradient:
      'linear-gradient(160deg, #FDA4AF 0%, #F43F5E 38%, #EC4899 74%, #9D174D 100%)',
    foilGradient:
      'linear-gradient(115deg, transparent 18%, rgba(255, 255, 255, 0.36) 40%, rgba(254, 205, 211, 0.3) 58%, transparent 84%)',
    badgeBg: 'rgba(255, 241, 242, 0.92)',
    badgeText: '#9D174D',
    buttonBg: 'from-rose-400 via-pink-500 to-rose-600 text-white',
    buttonActiveRing: 'ring-rose-400',
    rowTintBg: 'bg-rose-50/80 border-rose-200/80',
  },
];

export const UNRATED_THEME = {
  id: 'UNRATED' as const,
  label: 'Belum Dinilai',
  shortLabel: '?',
  title: 'DLOB Rising Star',
  tagline: 'Menunggu suara warga DLOB',
  accentHex: '#2474C7',
  secondaryHex: '#FFFFFF',
  glowRgba: 'rgba(36, 116, 199, 0.34)',
  borderGradient:
    'linear-gradient(135deg, #FFFFFF 0%, #7DD3FC 30%, #FFFFFF 52%, #2474C7 76%, #BAE6FD 100%)',
  surfaceGradient:
    'linear-gradient(160deg, #60A5FA 0%, #2474C7 48%, #1E40AF 100%)',
  foilGradient:
    'linear-gradient(115deg, transparent 18%, rgba(255, 255, 255, 0.34) 44%, rgba(186, 230, 253, 0.24) 60%, transparent 82%)',
  badgeBg: 'rgba(255, 255, 255, 0.92)',
  badgeText: '#1E3A8A',
  rowTintBg: 'bg-sky-50/70 border-sky-200/70',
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
  lightChipClass: string;
}

export const POLL_BADGES: BadgeMeta[] = [
  {
    id: 'smash',
    emoji: '⚡',
    label: 'Smash Petir',
    shortLabel: 'Smash Petir',
    description: 'Pukulan keras bikin lawan ciut',
    colorClass: 'bg-amber-100 text-amber-900 border-amber-300',
    lightChipClass: 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100',
  },
  {
    id: 'defense',
    emoji: '🧱',
    label: 'Tembok Defense',
    shortLabel: 'Tembok',
    description: 'Susah banget dimatiin',
    colorClass: 'bg-sky-100 text-sky-900 border-sky-300',
    lightChipClass: 'bg-sky-50 text-sky-800 border-sky-200 hover:bg-sky-100',
  },
  {
    id: 'netting',
    emoji: '🎯',
    label: 'Raja Netting',
    shortLabel: 'Raja Netting',
    description: 'Tipuan tipis & kontrol tajam',
    colorClass: 'bg-emerald-100 text-emerald-900 border-emerald-300',
    lightChipClass: 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100',
  },
  {
    id: 'carry',
    emoji: '🔥',
    label: 'Tukang Gendong',
    shortLabel: 'Carry',
    description: 'Partner paling aman buat menang',
    colorClass: 'bg-orange-100 text-orange-900 border-orange-300',
    lightChipClass: 'bg-orange-50 text-orange-800 border-orange-200 hover:bg-orange-100',
  },
  {
    id: 'hype',
    emoji: '😂',
    label: 'Hype Man',
    shortLabel: 'Hype Man',
    description: 'Lapangan selalu rame & seru',
    colorClass: 'bg-rose-100 text-rose-900 border-rose-300',
    lightChipClass: 'bg-rose-50 text-rose-800 border-rose-200 hover:bg-rose-100',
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
  totalVotes: number;
  avgScore: number | null;
  ovr: number | null;
  consensusTier: DisplayTier;
  tierCounts: Record<PollTier, number>;
  badgeCounts: Record<PollBadgeId, number>;
  topBadge: PollBadgeId | null;
  topBadgeCount: number;
  topBadges: Array<{ id: PollBadgeId; count: number }>;
  selfTier: PollTier | null;
  myVote: { tier: PollTier; badge: PollBadgeId | null; badges: PollBadgeId[] } | null;
}

export function upgradeAvatarUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.includes('googleusercontent.com') && url.includes('=s96-c')) {
    return url.replace('=s96-c', '=s400-c');
  }
  return url;
}
