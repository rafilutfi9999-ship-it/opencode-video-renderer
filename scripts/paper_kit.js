// scripts/paper_kit.js
// Library Layout & Ikon Kertas Potong (Paper Atlas Design System)

const PALETTE = {
  paperLight: '#FBF7EE',
  paperWarm: '#F3EAD8',
  paperBorder: '#D4C3A8',
  inkDark: '#261C14',
  inkMuted: '#5C4B3B',
  crimson: '#B91C1C',
  crimsonSoft: '#FEE2E2',
  gold: '#D97706',
  goldSoft: '#FEF3C7',
  teal: '#0F766E',
  tealSoft: '#CCFBF1',
  shadow: 'rgba(38, 26, 16, 0.22)'
};

function clamp01(v) {
  return Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
}

function easeOutCubic(p) {
  const t = clamp01(p);
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutSine(p) {
  const t = clamp01(p);
  return -(Math.cos(Math.PI * t) - 1) / 2;
}

function rRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawCutoutCard(ctx, cx, cy, w, h, rot = 0, fill = PALETTE.paperLight, border = PALETTE.paperBorder) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);

  ctx.shadowColor = PALETTE.shadow;
  ctx.shadowBlur = 24;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 12;

  rRect(ctx, -w / 2, -h / 2, w, h, 22);
  ctx.fillStyle = fill;
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 3;
  ctx.strokeStyle = border;
  ctx.stroke();

  // Garis tepi dalam halus khas kartu arsip
  rRect(ctx, -w / 2 + 12, -h / 2 + 12, w - 24, h - 24, 14);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(180, 160, 130, 0.35)';
  ctx.stroke();

  ctx.restore();
}

function drawTagPill(ctx, cx, cy, text, bg = PALETTE.inkDark, fg = '#FBF7EE', maxW = 460) {
  if (!text) return;
  const label = String(text).toUpperCase().trim();
  ctx.save();
  ctx.font = '800 28px Inter, Arial, sans-serif';
  const measured = ctx.measureText(label).width;
  const padX = 30;
  const w = Math.min(maxW, Math.max(150, measured + padX * 2));
  const h = 54;

  ctx.shadowColor = 'rgba(0,0,0,0.2)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 5;

  rRect(ctx, cx - w / 2, cy - h / 2, w, h, 27);
  ctx.fillStyle = bg;
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, cx, cy + 1, w - 24);
  ctx.restore();
}

function drawDashedRoute(ctx, x1, y1, x2, y2, progress, color = PALETTE.crimson) {
  const p = clamp01(progress);
  if (p <= 0) return;
  const cx = (x1 + x2) / 2;
  const cy = Math.min(y1, y2) - 55;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.setLineDash([16, 12]);

  const steps = Math.max(2, Math.floor(32 * p));
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const t = (i / 32) * p;
    const inv = 1 - t;
    const px = inv * inv * x1 + 2 * inv * t * cx + t * t * x2;
    const py = inv * inv * y1 + 2 * inv * t * cy + t * t * y2;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();

  // Titik ujung panah
  const inv = 1 - p;
  const ex = inv * inv * x1 + 2 * inv * p * cx + p * p * x2;
  const ey = inv * inv * y1 + 2 * inv * p * cy + p * p * y2;
  ctx.setLineDash([]);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(ex, ey, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawVectorShape(ctx, name, r, accent) {
  const key = String(name || 'globe').toLowerCase().trim();
  ctx.fillStyle = accent;
  ctx.strokeStyle = PALETTE.inkDark;
  ctx.lineWidth = Math.max(3, r * 0.06);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  switch (key) {
    case 'water':
    case 'ocean':
    case 'wave': {
      ctx.fillStyle = '#0284C7';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.72);
      ctx.bezierCurveTo(r * 0.55, -r * 0.1, r * 0.62, r * 0.68, 0, r * 0.72);
      ctx.bezierCurveTo(-r * 0.62, r * 0.68, -r * 0.55, -r * 0.1, 0, -r * 0.72);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'fire':
    case 'heat': {
      ctx.fillStyle = '#DC2626';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.78);
      ctx.bezierCurveTo(r * 0.65, -r * 0.25, r * 0.65, r * 0.68, 0, r * 0.74);
      ctx.bezierCurveTo(-r * 0.65, r * 0.68, -r * 0.65, -r * 0.25, 0, -r * 0.78);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.arc(0, r * 0.24, r * 0.26, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'sun':
    case 'thermometer': {
      ctx.fillStyle = '#D97706';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r * 0.54, Math.sin(a) * r * 0.54);
        ctx.lineTo(Math.cos(a) * r * 0.76, Math.sin(a) * r * 0.76);
        ctx.stroke();
      }
      break;
    }
    case 'cloud':
    case 'storm': {
      ctx.fillStyle = key === 'storm' ? '#475569' : '#94A3B8';
      ctx.beginPath();
      ctx.arc(-r * 0.28, r * 0.05, r * 0.28, 0, Math.PI * 2);
      ctx.arc(r * 0.05, -r * 0.1, r * 0.36, 0, Math.PI * 2);
      ctx.arc(r * 0.35, r * 0.08, r * 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (key === 'storm') {
        ctx.fillStyle = '#F59E0B';
        ctx.beginPath();
        ctx.moveTo(0, r * 0.15);
        ctx.lineTo(-r * 0.18, r * 0.48);
        ctx.lineTo(r * 0.04, r * 0.48);
        ctx.lineTo(-r * 0.08, r * 0.8);
        ctx.lineTo(r * 0.24, r * 0.36);
        ctx.lineTo(r * 0.02, r * 0.36);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    case 'leaf':
    case 'tree':
    case 'forest': {
      ctx.fillStyle = '#15803D';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.75);
      ctx.lineTo(r * 0.55, r * 0.28);
      ctx.lineTo(-r * 0.55, r * 0.28);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#78350F';
      ctx.fillRect(-r * 0.1, r * 0.28, r * 0.2, r * 0.42);
      ctx.strokeRect(-r * 0.1, r * 0.28, r * 0.2, r * 0.42);
      break;
    }
    case 'city':
    case 'factory':
    case 'store': {
      ctx.fillStyle = '#475569';
      ctx.fillRect(-r * 0.58, -r * 0.2, r * 0.36, r * 0.85);
      ctx.strokeRect(-r * 0.58, -r * 0.2, r * 0.36, r * 0.85);
      ctx.fillStyle = '#334155';
      ctx.fillRect(-r * 0.18, -r * 0.62, r * 0.4, r * 1.27);
      ctx.strokeRect(-r * 0.18, -r * 0.62, r * 0.4, r * 1.27);
      ctx.fillStyle = '#64748B';
      ctx.fillRect(r * 0.26, -r * 0.35, r * 0.32, r * 1.0);
      ctx.strokeRect(r * 0.26, -r * 0.35, r * 0.32, r * 1.0);
      // Jendela kuning menyala
      ctx.fillStyle = '#FACC15';
      for (let wy = -r * 0.46; wy <= r * 0.35; wy += r * 0.24) {
        ctx.fillRect(-r * 0.08, wy, r * 0.08, r * 0.11);
        ctx.fillRect(r * 0.06, wy, r * 0.08, r * 0.11);
      }
      break;
    }
    case 'ship':
    case 'boat': {
      ctx.fillStyle = '#B91C1C';
      ctx.beginPath();
      ctx.moveTo(-r * 0.72, r * 0.12);
      ctx.lineTo(r * 0.72, r * 0.12);
      ctx.lineTo(r * 0.48, r * 0.58);
      ctx.lineTo(-r * 0.48, r * 0.58);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FBF7EE';
      ctx.fillRect(-r * 0.35, -r * 0.32, r * 0.7, r * 0.44);
      ctx.strokeRect(-r * 0.35, -r * 0.32, r * 0.7, r * 0.44);
      break;
    }
    case 'bee':
    case 'bug': {
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.ellipse(0, r * 0.08, r * 0.55, r * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Garis belang lebah
      ctx.fillStyle = PALETTE.inkDark;
      ctx.fillRect(-r * 0.15, -r * 0.25, r * 0.12, r * 0.66);
      ctx.fillRect(r * 0.12, -r * 0.23, r * 0.12, r * 0.62);
      // Sayap kertas putih
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.ellipse(-r * 0.1, -r * 0.42, r * 0.24, r * 0.16, -0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'fish': {
      ctx.fillStyle = '#0284C7';
      ctx.beginPath();
      ctx.ellipse(-r * 0.08, 0, r * 0.52, r * 0.32, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(r * 0.38, 0);
      ctx.lineTo(r * 0.74, -r * 0.28);
      ctx.lineTo(r * 0.74, r * 0.28);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'food':
    case 'coffee': {
      ctx.fillStyle = '#92400E';
      ctx.beginPath();
      ctx.arc(0, r * 0.18, r * 0.54, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#15803D';
      ctx.beginPath();
      ctx.arc(-r * 0.16, r * 0.06, r * 0.22, Math.PI, 0);
      ctx.arc(r * 0.16, r * 0.06, r * 0.22, Math.PI, 0);
      ctx.fill();
      break;
    }
    case 'skull':
    case 'danger': {
      ctx.fillStyle = '#E5E7EB';
      ctx.beginPath();
      ctx.arc(0, -r * 0.12, r * 0.48, Math.PI * 0.85, Math.PI * 2.15);
      ctx.lineTo(r * 0.28, r * 0.55);
      ctx.lineTo(-r * 0.28, r * 0.55);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = PALETTE.inkDark;
      ctx.beginPath();
      ctx.arc(-r * 0.18, -r * 0.08, r * 0.11, 0, Math.PI * 2);
      ctx.arc(r * 0.18, -r * 0.08, r * 0.11, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'warning':
    case 'bolt': {
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.72);
      ctx.lineTo(r * 0.72, r * 0.58);
      ctx.lineTo(-r * 0.72, r * 0.58);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = PALETTE.inkDark;
      ctx.fillRect(-r * 0.06, -r * 0.24, r * 0.12, r * 0.42);
      ctx.beginPath();
      ctx.arc(0, r * 0.36, r * 0.08, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'person':
    case 'crowd': {
      ctx.fillStyle = '#1E3A8A';
      ctx.beginPath();
      ctx.arc(0, -r * 0.34, r * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, r * 0.52, r * 0.48, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'money':
    case 'chart_up':
    case 'chart_down': {
      const isDown = key === 'chart_down';
      ctx.strokeStyle = isDown ? '#DC2626' : '#15803D';
      ctx.lineWidth = Math.max(6, r * 0.12);
      ctx.beginPath();
      if (isDown) {
        ctx.moveTo(-r * 0.55, -r * 0.4);
        ctx.lineTo(-r * 0.1, -r * 0.05);
        ctx.lineTo(r * 0.15, -r * 0.22);
        ctx.lineTo(r * 0.55, r * 0.45);
      } else {
        ctx.moveTo(-r * 0.55, r * 0.45);
        ctx.lineTo(-r * 0.1, r * 0.05);
        ctx.lineTo(r * 0.15, r * 0.22);
        ctx.lineTo(r * 0.55, -r * 0.42);
      }
      ctx.stroke();
      break;
    }
    case 'clock':
    case 'shield': {
      ctx.fillStyle = '#FBF7EE';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -r * 0.38);
      ctx.moveTo(0, 0);
      ctx.lineTo(r * 0.28, r * 0.14);
      ctx.stroke();
      break;
    }
    case 'globe':
    default: {
      ctx.fillStyle = '#0284C7';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#15803D';
      ctx.beginPath();
      ctx.arc(-r * 0.2, -r * 0.15, r * 0.24, 0, Math.PI * 2);
      ctx.arc(r * 0.22, r * 0.16, r * 0.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }
}

export function drawPaperIcon(ctx, name, cx, cy, size = 180, accent = PALETTE.crimson) {
  ctx.save();
  ctx.translate(cx, cy);

  // Stiker kertas putih bundar dengan bayangan
  ctx.shadowColor = PALETTE.shadow;
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.54, 0, Math.PI * 2);
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 3;
  ctx.strokeStyle = PALETTE.paperBorder;
  ctx.stroke();

  drawVectorShape(ctx, name, size * 0.42, accent);
  ctx.restore();
}

// ============================================================================
// 5 TEMPLATE LAYOUT TERKUNCI (ZONA AMAN: Y = 290 .. 1090)
// ============================================================================

export function renderHeroSpotlight(ctx, p, opts = {}) {
  const ease = easeOutCubic(Math.min(1, p * 2.2));
  const camScale = 1.0 + 0.04 * easeInOutSine(p);

  ctx.save();
  ctx.translate(540, 660);
  ctx.scale(camScale, camScale);
  ctx.translate(-540, -660);

  // Lingkaran radar peta dekoratif
  ctx.strokeStyle = 'rgba(185, 28, 28, 0.16)';
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 10]);
  [240, 330].forEach((rad) => {
    ctx.beginPath();
    ctx.arc(540, 650, rad, 0, Math.PI * 2);
    ctx.stroke();
  });
  ctx.setLineDash([]);

  // Kartu utama
  const cardScale = 0.88 + 0.12 * ease;
  ctx.save();
  ctx.translate(540, 650);
  ctx.scale(cardScale, cardScale);
  drawCutoutCard(ctx, 0, 0, 560, 560, -0.015);
  drawPaperIcon(ctx, opts.icon || 'globe', 0, -45, 270);

  if (opts.value) {
    ctx.fillStyle = PALETTE.crimson;
    ctx.font = '900 54px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(opts.value).toUpperCase(), 0, 145, 480);
  }
  drawTagPill(ctx, 0, 225, opts.label || 'SITUASI UTAMA', PALETTE.inkDark, '#FBF7EE');
  ctx.restore();

  ctx.restore();
}

export function renderSplitCompare(ctx, p, opts = {}) {
  const ease = easeOutCubic(Math.min(1, p * 2.4));
  const slideOffset = (1 - ease) * 60;

  ctx.save();
  // Kartu Kiri
  drawCutoutCard(ctx, 290 - slideOffset, 655, 420, 540, -0.025, PALETTE.paperLight);
  drawPaperIcon(ctx, opts.icon || 'globe', 290 - slideOffset, 595, 210, PALETTE.teal);
  drawTagPill(ctx, 290 - slideOffset, 815, opts.label || 'KONDISI A', PALETTE.teal, '#FFFFFF', 360);

  // Kartu Kanan
  drawCutoutCard(ctx, 790 + slideOffset, 655, 420, 540, 0.025, PALETTE.paperWarm, PALETTE.crimson);
  drawPaperIcon(ctx, opts.icon2 || 'warning', 790 + slideOffset, 595, 210, PALETTE.crimson);
  drawTagPill(ctx, 790 + slideOffset, 815, opts.label2 || 'KONDISI B', PALETTE.crimson, '#FFFFFF', 360);

  // Stempel penghubung di tengah (tanpa garis hitam membelah layar)
  if (ease > 0.3) {
    ctx.shadowColor = PALETTE.shadow;
    ctx.shadowBlur = 14;
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath();
    ctx.arc(540, 655, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#FFFFFF';
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 28px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('VS', 540, 657);
  }
  ctx.restore();
}

export function renderFlowChain(ctx, p, opts = {}) {
  const items = [
    { icon: opts.icon || 'bolt', text: opts.label || 'TAHAP AWAL', start: 0.0 },
    { icon: opts.icon2 || 'warning', text: opts.label2 || 'REAKSI LANJUT', start: 0.25 },
    { icon: opts.icon3 || opts.icon2 || 'skull', text: opts.value || 'DAMPAK AKHIR', start: 0.5 }
  ];
  const ys = [415, 655, 895];

  ctx.save();
  items.forEach((it, idx) => {
    const localP = clamp01((p - it.start) / 0.35);
    const ease = easeOutCubic(localP);
    if (ease <= 0.01) return;

    const shiftX = (1 - ease) * 45;
    const cy = ys[idx];

    if (idx < 2) {
      const lineP = clamp01((p - (it.start + 0.15)) / 0.25);
      drawDashedRoute(ctx, 540, cy + 75, 540, ys[idx + 1] - 75, lineP);
    }

    drawCutoutCard(ctx, 540 + shiftX, cy, 800, 165, (idx % 2 === 0 ? -0.01 : 0.01));
    drawPaperIcon(ctx, it.icon, 250 + shiftX, cy, 118);

    ctx.fillStyle = PALETTE.inkDark;
    ctx.font = '900 34px Inter, Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(it.text).toUpperCase(), 345 + shiftX, cy, 540);
  });
  ctx.restore();
}

export function renderImpactMeter(ctx, p, opts = {}) {
  const ease = easeOutCubic(Math.min(1, p * 1.8));
  const rawPct = Number(opts.percent);
  const targetPct = Number.isFinite(rawPct) ? Math.max(5, Math.min(100, rawPct)) : 75;
  const curPct = Math.round(targetPct * ease);

  ctx.save();
  drawCutoutCard(ctx, 540, 655, 840, 560, -0.01);
  drawPaperIcon(ctx, opts.icon || 'chart_up', 310, 575, 220);

  // Angka besar
  ctx.fillStyle = PALETTE.crimson;
  ctx.font = '900 92px Inter, Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const displayVal = opts.value ? String(opts.value).toUpperCase() : `${curPct}%`;
  ctx.fillText(displayVal, 465, 545, 430);

  ctx.fillStyle = PALETTE.inkDark;
  ctx.font = '800 32px Inter, Arial, sans-serif';
  ctx.fillText(String(opts.label || 'TINGKAT DAMPAK').toUpperCase(), 465, 625, 430);

  // Bar indikator kertas potong
  const barX = 180;
  const barY = 770;
  const barW = 720;
  const barH = 56;
  rRect(ctx, barX, barY, barW, barH, 28);
  ctx.fillStyle = '#E5DAC6';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = PALETTE.paperBorder;
  ctx.stroke();

  const fillW = Math.max(48, (barW - 12) * (curPct / 100));
  rRect(ctx, barX + 6, barY + 6, fillW, barH - 12, 22);
  ctx.fillStyle = PALETTE.crimson;
  ctx.fill();

  ctx.restore();
}

export function renderPinRadar(ctx, p, opts = {}) {
  const ease = easeOutCubic(Math.min(1, p * 2.0));
  const routeP = clamp01(p * 1.35);

  ctx.save();
  drawCutoutCard(ctx, 540, 655, 860, 580, 0.01, PALETTE.paperWarm);

  // Grid koordinat peta halus
  ctx.strokeStyle = 'rgba(130, 105, 75, 0.22)';
  ctx.lineWidth = 1.5;
  for (let gx = 190; gx <= 890; gx += 140) {
    ctx.beginPath();
    ctx.moveTo(gx, 400);
    ctx.lineTo(gx, 910);
    ctx.stroke();
  }
  for (let gy = 430; gy <= 880; gy += 110) {
    ctx.beginPath();
    ctx.moveTo(150, gy);
    ctx.lineTo(930, gy);
    ctx.stroke();
  }

  // Rute merah merambat dari titik awal ke target
  drawDashedRoute(ctx, 270, 790, 760, 540, routeP, PALETTE.crimson);

  // Titik awal
  ctx.fillStyle = PALETTE.inkDark;
  ctx.beginPath();
  ctx.arc(270, 790, 14, 0, Math.PI * 2);
  ctx.fill();

  // Gelombang radar halus di target
  const pulse = 1 + 0.15 * Math.sin(p * Math.PI * 4);
  ctx.strokeStyle = 'rgba(185, 28, 28, 0.35)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(760, 540, 88 * pulse, 0, Math.PI * 2);
  ctx.stroke();

  drawPaperIcon(ctx, opts.icon || 'globe', 760, 540, 150);
  drawTagPill(ctx, 430, 510, opts.label || 'TITIK LOKASI', PALETTE.inkDark, '#FBF7EE', 360);
  if (opts.value || opts.label2) {
    drawTagPill(ctx, 680, 820, opts.value || opts.label2, PALETTE.crimson, '#FFFFFF', 380);
  }
  ctx.restore();
}

export function renderPaperScene(ctx, t, dur, opts = {}) {
  const p = dur > 0 ? clamp01(t / dur) : 0;
  const layout = String(opts.layout || 'HERO_SPOTLIGHT').toUpperCase().trim();

  switch (layout) {
    case 'SPLIT_COMPARE':
      renderSplitCompare(ctx, p, opts);
      break;
    case 'FLOW_CHAIN':
      renderFlowChain(ctx, p, opts);
      break;
    case 'IMPACT_METER':
      renderImpactMeter(ctx, p, opts);
      break;
    case 'PIN_RADAR':
      renderPinRadar(ctx, p, opts);
      break;
    case 'HERO_SPOTLIGHT':
    default:
      renderHeroSpotlight(ctx, p, opts);
      break;
  }
}
