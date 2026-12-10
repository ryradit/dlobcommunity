import {
  DisplayTier,
  PollBadgeId,
  PollPlayerCardData,
  getBadgeMeta,
  getTierMeta,
} from '@/lib/levelPollingConfig';

interface ExportPalette {
  borderStops: [string, string, string];
  bgStops: [string, string, string];
  accent: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
}

const EXPORT_PALETTES: Record<DisplayTier, ExportPalette> = {
  S: {
    borderStops: ['#FEF9C3', '#F59E0B', '#FDE047'],
    bgStops: ['#FDE047', '#F59E0B', '#92400E'],
    accent: '#D97706',
    badgeBg: '#FEF3C7',
    badgeText: '#92400E',
    badgeBorder: '#FCD34D',
  },
  A: {
    borderStops: ['#ECFDF5', '#10B981', '#6EE7B7'],
    bgStops: ['#34D399', '#10B981', '#065F46'],
    accent: '#059669',
    badgeBg: '#D1FAE5',
    badgeText: '#065F46',
    badgeBorder: '#6EE7B7',
  },
  B: {
    borderStops: ['#E0F2FE', '#38BDF8', '#2474C7'],
    bgStops: ['#38BDF8', '#2474C7', '#1E3A8A'],
    accent: '#2474C7',
    badgeBg: '#DBEAFE',
    badgeText: '#1E40AF',
    badgeBorder: '#93C5FD',
  },
  C: {
    borderStops: ['#FFEDD5', '#FB923C', '#EA580C'],
    bgStops: ['#FDBA74', '#F97316', '#9A3412'],
    accent: '#EA580C',
    badgeBg: '#FFEDD5',
    badgeText: '#9A3412',
    badgeBorder: '#FDBA74',
  },
  FUN: {
    borderStops: ['#FFE4E6', '#FB7185', '#EC4899'],
    bgStops: ['#FDA4AF', '#F43F5E', '#9D174D'],
    accent: '#E11D48',
    badgeBg: '#FFE4E6',
    badgeText: '#9D174D',
    badgeBorder: '#FDA4AF',
  },
  UNRATED: {
    borderStops: ['#FFFFFF', '#7DD3FC', '#2474C7'],
    bgStops: ['#60A5FA', '#2474C7', '#1E40AF'],
    accent: '#2474C7',
    badgeBg: '#E0F2FE',
    badgeText: '#1E3A8A',
    badgeBorder: '#93C5FD',
  },
};

const BADGE_COLORS: Record<PollBadgeId, { bg: string; text: string; border: string }> = {
  smash: { bg: '#FEF3C7', text: '#78350F', border: '#FCD34D' },
  defense: { bg: '#E0F2FE', text: '#0C4A6E', border: '#7DD3FC' },
  netting: { bg: '#D1FAE5', text: '#064E3B', border: '#6EE7B7' },
  carry: { bg: '#FFEDD5', text: '#7C2D12', border: '#FDBA74' },
  hype: { bg: '#FFE4E6', text: '#881337', border: '#FDA4AF' },
};

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'DL';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * Pure HTML5 Canvas exporter — immune to Tailwind v4 oklch()/color-mix() issues
 * and works reliably on mobile & desktop browsers.
 */
export async function exportLevelCardPng(params: {
  player: PollPlayerCardData;
  activeTier: DisplayTier;
  displayedOvr: number | null;
  badgeIds: PollBadgeId[];
}) {
  const { player, activeTier, displayedOvr, badgeIds } = params;
  const tierMeta = getTierMeta(activeTier);
  const palette = EXPORT_PALETTES[activeTier] || EXPORT_PALETTES.UNRATED;

  const W = 760;
  const H = 1100;
  const PAD = 24;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  // 1. Outer Metallic Bevel Frame
  const borderGrad = ctx.createLinearGradient(0, 0, W, H);
  borderGrad.addColorStop(0, palette.borderStops[0]);
  borderGrad.addColorStop(0.5, palette.borderStops[1]);
  borderGrad.addColorStop(1, palette.borderStops[2]);

  drawRoundedRect(ctx, PAD, PAD, W - PAD * 2, H - PAD * 2, 54);
  ctx.fillStyle = borderGrad;
  ctx.fill();

  // 2. Inner Card Surface
  const innerX = PAD + 8;
  const innerY = PAD + 8;
  const innerW = W - (PAD + 8) * 2;
  const innerH = H - (PAD + 8) * 2;

  ctx.save();
  drawRoundedRect(ctx, innerX, innerY, innerW, innerH, 46);
  ctx.clip();

  const bgGrad = ctx.createLinearGradient(innerX, innerY, innerX + innerW * 0.4, innerY + innerH);
  bgGrad.addColorStop(0, palette.bgStops[0]);
  bgGrad.addColorStop(0.45, palette.bgStops[1]);
  bgGrad.addColorStop(1, palette.bgStops[2]);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(innerX, innerY, innerW, innerH);

  // Sunburst top glow
  const halo = ctx.createRadialGradient(W * 0.54, innerY + 120, 20, W * 0.54, innerY + 180, 340);
  halo.addColorStop(0, 'rgba(255, 255, 255, 0.42)');
  halo.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(innerX, innerY, innerW, innerH);

  // Diagonal metallic foil sheen stripes
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.rotate(-0.42);
  const foilGrad = ctx.createLinearGradient(-420, 0, 420, 0);
  foilGrad.addColorStop(0, 'rgba(255,255,255,0)');
  foilGrad.addColorStop(0.35, 'rgba(255,255,255,0.20)');
  foilGrad.addColorStop(0.5, 'rgba(255,255,255,0.34)');
  foilGrad.addColorStop(0.65, 'rgba(255,255,255,0.14)');
  foilGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = foilGrad;
  ctx.fillRect(-520, -700, 1040, 1400);
  ctx.restore();

  // Badminton court line watermark
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, innerX + 34, innerY + 34, innerW - 68, innerH - 360, 24);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(innerX + 34, innerY + 420);
  ctx.lineTo(innerX + innerW - 34, innerY + 420);
  ctx.moveTo(W / 2, innerY + 34);
  ctx.lineTo(W / 2, innerY + innerH - 326);
  ctx.stroke();

  // 3. Top-Left FIFA Stat Column
  const colCenterX = innerX + 116;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 112px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(displayedOvr !== null ? String(displayedOvr) : '--', colCenterX, innerY + 148);

  ctx.font = '900 28px ui-monospace, SFMono-Regular, Menlo, monospace';
  const tierTopLabel =
    activeTier === 'UNRATED' ? 'STAR' : activeTier === 'FUN' ? 'FUN' : `TIER ${activeTier}`;
  ctx.fillText(tierTopLabel, colCenterX, innerY + 190);

  // Divider bar
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  drawRoundedRect(ctx, colCenterX - 38, innerY + 214, 76, 4, 2);
  ctx.fill();

  // Branch crest pill
  const branchText = player.canSwitchBranch
    ? 'DLOB + DLBC'
    : player.branchId === 'dlob-cikupa'
    ? 'DLBC'
    : 'DLOB';
  ctx.font = '900 18px ui-monospace, SFMono-Regular, Menlo, monospace';
  const branchW = Math.max(96, ctx.measureText(branchText).width + 30);
  drawRoundedRect(ctx, colCenterX - branchW / 2, innerY + 236, branchW, 38, 19);
  ctx.fillStyle = player.canSwitchBranch
    ? '#FCD34D'
    : player.branchId === 'dlob-cikupa'
    ? '#6EE7B7'
    : '#FFFFFF';
  ctx.fill();
  ctx.fillStyle = player.canSwitchBranch
    ? '#78350F'
    : player.branchId === 'dlob-cikupa'
    ? '#064E3B'
    : '#1D5EB0';
  ctx.fillText(branchText, colCenterX, innerY + 261);

  // Crown or badge emoji circles under branch pill
  let iconY = innerY + 324;
  if (activeTier === 'S') {
    ctx.beginPath();
    ctx.arc(colCenterX, iconY, 28, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.fill();
    ctx.font = '28px "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
    ctx.fillText('👑', colCenterX, iconY + 10);
    iconY += 72;
  }

  const resolvedBadges = badgeIds
    .slice(0, 2)
    .map((id) => getBadgeMeta(id))
    .filter((b): b is NonNullable<ReturnType<typeof getBadgeMeta>> => Boolean(b));

  if (resolvedBadges.length > 0) {
    const startX = resolvedBadges.length === 2 ? colCenterX - 24 : colCenterX;
    resolvedBadges.forEach((b, i) => {
      const cx = startX + i * 48;
      ctx.beginPath();
      ctx.arc(cx, iconY, 28, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.96)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.font = '26px "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
      ctx.fillText(b.emoji, cx, iconY + 9);
    });
  }

  // 4. FIFA Portrait (Right/Center-Right) via same-origin avatar proxy
  let portraitImg: HTMLImageElement | null = null;
  if (player.avatarUrl) {
    const proxiedUrl = `/api/level-polling/avatar?url=${encodeURIComponent(player.avatarUrl)}`;
    portraitImg = await loadImage(proxiedUrl);
    if (!portraitImg) {
      portraitImg = await loadImage(player.avatarUrl);
    }
  }

  const portraitCenterX = innerX + innerW * 0.62;
  const portraitTopY = innerY + 88;

  if (portraitImg) {
    const boxW = 390;
    const boxH = 470;
    const boxX = portraitCenterX - boxW / 2;
    const boxY = portraitTopY;

    // Cover-crop portrait into rounded arch
    const imgRatio = portraitImg.width / portraitImg.height;
    const boxRatio = boxW / boxH;
    let sx = 0;
    let sy = 0;
    let sw = portraitImg.width;
    let sh = portraitImg.height;
    if (imgRatio > boxRatio) {
      sw = portraitImg.height * boxRatio;
      sx = (portraitImg.width - sw) / 2;
    } else {
      sh = portraitImg.width / boxRatio;
      sy = 0; // top-aligned for faces
    }

    ctx.save();
    drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 48);
    ctx.clip();
    ctx.drawImage(portraitImg, sx, sy, sw, sh, boxX, boxY, boxW, boxH);
    ctx.restore();
  } else {
    // Crisp DLOB ICON Monogram Medallion
    const medY = innerY + 310;
    ctx.beginPath();
    ctx.arc(portraitCenterX, medY, 138, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(portraitCenterX, medY, 128, 0, Math.PI * 2);
    ctx.fillStyle = bgGrad;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(portraitCenterX, medY, 128, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 104px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(getInitials(player.name), portraitCenterX, medY + 26);

    ctx.font = '800 18px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fillText('DLOB ICON', portraitCenterX, medY + 68);
  }

  // 5. Crisp White Lower Nameplate Card
  const plateX = innerX + 26;
  const plateY = innerY + innerH - 350;
  const plateW = innerW - 52;
  const plateH = 322;

  drawRoundedRect(ctx, plateX, plateY, plateW, plateH, 34);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.97)';
  ctx.fill();

  // Player Name (auto-fit font size)
  const upperName = player.name.toUpperCase();
  let nameFontSize = 46;
  ctx.font = `900 ${nameFontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
  while (ctx.measureText(upperName).width > plateW - 56 && nameFontSize > 26) {
    nameFontSize -= 2;
    ctx.font = `900 ${nameFontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
  }
  ctx.fillStyle = '#09090B';
  ctx.fillText(upperName, W / 2, plateY + 68);

  // Tier Title
  ctx.font = '800 22px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillStyle = palette.accent;
  ctx.fillText(tierMeta.title.toUpperCase(), W / 2, plateY + 104);

  // Up to 2 Julukan Badge Pills
  if (resolvedBadges.length > 0) {
    ctx.font = '700 21px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    const pills = resolvedBadges.map((b) => {
      const label = `${b.emoji} ${b.shortLabel}`;
      const w = ctx.measureText(label).width + 38;
      return { b, label, w };
    });
    const gap = 14;
    const totalW = pills.reduce((s, p) => s + p.w, 0) + (pills.length - 1) * gap;
    let curX = W / 2 - totalW / 2;
    const pillY = plateY + 128;

    pills.forEach(({ b, label, w }) => {
      const colors = BADGE_COLORS[b.id];
      drawRoundedRect(ctx, curX, pillY, w, 42, 21);
      ctx.fillStyle = colors.bg;
      ctx.fill();
      ctx.strokeStyle = colors.border;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = colors.text;
      ctx.fillText(label, curX + w / 2, pillY + 28);
      curX += w + gap;
    });
  } else {
    ctx.font = '600 19px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = '#64748B';
    ctx.fillText('DLOB × DLBC COMMUNITY CARD', W / 2, plateY + 156);
  }

  // Divider above stats
  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(plateX + 34, plateY + 194, plateW - 68, 2);

  // 3-Column Bottom Stats (MATCH | WIN% | SUARA)
  const statCols = [
    { value: String(player.totalMatches), label: 'MATCH', color: '#09090B' },
    {
      value: player.totalMatches > 0 ? `${player.winRate}%` : '—',
      label: 'WIN%',
      color: palette.accent,
    },
    { value: String(player.totalVotes), label: 'SUARA', color: '#09090B' },
  ];

  const colW = (plateW - 40) / 3;
  statCols.forEach((col, i) => {
    const cx = plateX + 20 + colW * i + colW / 2;
    if (i > 0) {
      ctx.fillStyle = '#E2E8F0';
      ctx.fillRect(plateX + 20 + colW * i, plateY + 214, 2, 64);
    }
    ctx.font = '900 36px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = col.color;
    ctx.fillText(col.value, cx, plateY + 252);

    ctx.font = '700 16px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = '#64748B';
    ctx.fillText(col.label, cx, plateY + 278);
  });

  // Subtle footer branding
  ctx.font = '700 14px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillStyle = '#94A3B8';
  ctx.fillText('www.dlobcommunity.com/level-polling', W / 2, plateY + 308);

  ctx.restore();

  // Trigger clean PNG download via Blob (better compatibility on mobile Safari/Chrome than raw dataURL)
  const blob: Blob | null = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Gagal membuat file PNG');

  const safeName = player.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const filename = `dlob-card-${safeName}-${activeTier.toLowerCase()}.png`;
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(blobUrl), 3000);
}
