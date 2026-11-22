// scripts/paper_kit.js
// Paper Atlas Design System & Tactile Storyboard Motion Engine (1080x1920 Vertical Safe Zone)

const PALETTE = {
  paperLight: '#FBF7EE',
  paperWarm: '#F3EAD8',
  paperBorder: '#D4C3A8',
  tapeTint: 'rgba(217, 167, 96, 0.42)',
  inkDark: '#261C14',
  crimson: '#B91C1C',
  gold: '#D97706',
  teal: '#0F766E',
  shadow: 'rgba(38, 26, 16, 0.24)'
};

const MOOD_THEME = {
  calm: { accent: '#0F766E', border: '#0F766E', cardBg: '#F4FBF9' },
  warning: { accent: '#D97706', border: '#D97706', cardBg: '#FFFBEB' },
  danger: { accent: '#B91C1C', border: '#B91C1C', cardBg: '#FEF2F2' },
  fact: { accent: '#1E3A8A', border: '#D4C3A8', cardBg: '#FBF7EE' }
};

function clamp01(v) {
  return Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
}

function easeOutCubic(p) {
  const t = clamp01(p);
  return 1 - Math.pow(1 - t, 3);
}

function easeOutBack(p, overshoot = 1.35) {
  const t = clamp01(p) - 1;
  return 1 + t * t * ((overshoot + 1) * t + overshoot);
}

function easeInOutSine(p) {
  const t = clamp01(p);
  return -(Math.cos(Math.PI * t) - 1) / 2;
}

function getMood(opts) {
  const m = String(opts?.storyboard?.mood || 'fact').toLowerCase().trim();
  return MOOD_THEME[m] || MOOD_THEME.fact;
}

function getMotionTransform(p, opts) {
  const motion = String(opts?.storyboard?.motion || 'zoom_in').toLowerCase().trim();
  const ease = easeOutCubic(Math.min(1, p * 2.2));
  const idleBob = Math.sin(p * Math.PI * 3) * 5;

  switch (motion) {
    case 'shake': {
      const decay = Math.max(0, 1 - p * 1.45);
      return {
        dx: Math.sin(p * Math.PI * 18) * 14 * decay,
        dy: idleBob * 0.4,
        scale: 0.95 + 0.05 * ease,
        rot: Math.sin(p * Math.PI * 15) * 0.025 * decay
      };
    }
    case 'shrink':
      return {
        dx: 0,
        dy: idleBob,
        scale: 1.04 - 0.12 * easeInOutSine(p),
        rot: Math.sin(p * Math.PI * 2) * 0.008
      };
    case 'rise':
      return {
        dx: 0,
        dy: (1 - ease) * 65 + idleBob,
        scale: 0.96 + 0.04 * ease,
        rot: 0
      };
    case 'pulse':
      return {
        dx: 0,
        dy: idleBob * 0.6,
        scale: 1 + 0.038 * Math.sin(p * Math.PI * 6),
        rot: Math.sin(p * Math.PI * 4) * 0.01
      };
    case 'zoom_in':
    default:
      return {
        dx: 0,
        dy: idleBob,
        scale: 0.94 + 0.08 * easeInOutSine(p),
        rot: Math.sin(p * Math.PI * 2) * 0.007
      };
  }
}

function applyEntryTransition(ctx, t, opts) {
  const transDur = 0.30;
  if (t >= transDur) return;
  const raw = clamp01(t / transDur);
  const tp = easeOutCubic(raw);
  const pop = easeOutBack(raw, 1.15);
  const mode = String(opts?.storyboard?.transition || 'cut_zoom').toLowerCase().trim();

  if (mode === 'slide_left') {
    ctx.translate((1 - tp) * 280, 0);
    ctx.globalAlpha = tp;
  } else if (mode === 'fade_warm') {
    ctx.globalAlpha = tp;
  } else {
    const s = 0.92 + 0.08 * pop;
    ctx.translate(540, 795);
    ctx.scale(s, s);
    ctx.translate(-540, -795);
    ctx.globalAlpha = 0.25 + 0.75 * tp;
  }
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

function drawWashiTape(ctx, x, y, angle = -0.35, w = 110, h = 28) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = PALETTE.tapeTint;
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.strokeStyle = 'rgba(180, 140, 80, 0.25)';
  ctx.lineWidth = 1;
  ctx.strokeRect(-w / 2, -h / 2, w, h);
  ctx.restore();
}

function drawCutoutCard(ctx, cx, cy, w, h, rot = 0, fill = PALETTE.paperLight, border = PALETTE.paperBorder, withTape = true) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);

  ctx.shadowColor = PALETTE.shadow;
  ctx.shadowBlur = 28;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 15;

  rRect(ctx, -w / 2, -h / 2, w, h, 24);
  ctx.fillStyle = fill;
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 4;
  ctx.strokeStyle = border;
  ctx.stroke();

  rRect(ctx, -w / 2 + 14, -h / 2 + 14, w - 28, h - 28, 16);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(180, 160, 130, 0.35)';
  ctx.stroke();

  if (withTape && w >= 420) {
    drawWashiTape(ctx, -w / 2 + 34, -h / 2 + 10, -0.42, 96, 24);
    drawWashiTape(ctx, w / 2 - 34, -h / 2 + 10, 0.42, 96, 24);
  }

  ctx.restore();
}

function drawTagPill(ctx, cx, cy, text, bg = PALETTE.inkDark, fg = '#FBF7EE', maxW = 520, p = 1) {
  if (!text) return;
  const label = String(text).toUpperCase().trim();
  const pop = easeOutBack(clamp01(p * 3.2), 1.25);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(0.88 + 0.12 * pop, 0.88 + 0.12 * pop);

  ctx.font = '800 30px Inter, Arial, sans-serif';
  const measured = ctx.measureText(label).width;
  const w = Math.min(maxW, Math.max(170, measured + 68));
  const h = 60;

  ctx.shadowColor = 'rgba(0,0,0,0.22)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 6;

  rRect(ctx, -w / 2, -h / 2, w, h, 30);
  ctx.fillStyle = bg;
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 0, 1, w - 28);
  ctx.restore();
}

function drawDashedRoute(ctx, x1, y1, x2, y2, progress, color = PALETTE.crimson) {
  const p = clamp01(progress);
  if (p <= 0) return;
  const cx = (x1 + x2) / 2;
  const cy = Math.min(y1, y2) - 65;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.setLineDash([18, 14]);
  ctx.lineDashOffset = -p * 64;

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

  const inv = 1 - p;
  const ex = inv * inv * x1 + 2 * inv * p * cx + p * p * x2;
  const ey = inv * inv * y1 + 2 * inv * p * cy + p * p * y2;
  ctx.setLineDash([]);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(ex, ey, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawVectorShape(ctx, name, r, accent, p = 0.5) {
  const key = String(name || 'globe').toLowerCase().trim();
  ctx.fillStyle = accent;
  ctx.strokeStyle = PALETTE.inkDark;
  ctx.lineWidth = Math.max(3.5, r * 0.065);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  switch (key) {
    case 'water': {
      ctx.fillStyle = '#0284C7';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.72);
      ctx.bezierCurveTo(r * 0.55, -r * 0.1, r * 0.62, r * 0.68, 0, r * 0.72);
      ctx.bezierCurveTo(-r * 0.62, r * 0.68, -r * 0.55, -r * 0.1, 0, -r * 0.72);
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'fire': {
      const flicker = 1 + 0.06 * Math.sin(p * Math.PI * 12);
      ctx.save();
      ctx.scale(1, flicker);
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
      ctx.restore();
      break;
    }
    case 'sun': {
      ctx.fillStyle = '#D97706';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4 + p * 0.8;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r * 0.54, Math.sin(a) * r * 0.54);
        ctx.lineTo(Math.cos(a) * r * 0.76, Math.sin(a) * r * 0.76);
        ctx.stroke();
      }
      break;
    }
    case 'thermometer': {
      ctx.fillStyle = '#FBF7EE';
      rRect(ctx, -r * 0.16, -r * 0.72, r * 0.32, r * 1.05, r * 0.16);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, r * 0.44, r * 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      const fillH = r * (0.35 + 0.55 * easeOutCubic(p));
      ctx.fillStyle = '#DC2626';
      ctx.fillRect(-r * 0.08, r * 0.3 - fillH, r * 0.16, fillH);
      ctx.beginPath();
      ctx.arc(0, r * 0.44, r * 0.21, 0, Math.PI * 2);
      ctx.fill();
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
    case 'leaf': {
      ctx.fillStyle = '#16A34A';
      ctx.beginPath();
      ctx.moveTo(-r * 0.58, r * 0.42);
      ctx.quadraticCurveTo(-r * 0.55, -r * 0.55, r * 0.62, -r * 0.58);
      ctx.quadraticCurveTo(r * 0.55, r * 0.55, -r * 0.58, r * 0.42);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-r * 0.58, r * 0.42);
      ctx.lineTo(r * 0.32, -r * 0.28);
      ctx.stroke();
      break;
    }
    case 'tree': {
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
    case 'city': {
      ctx.fillStyle = '#475569';
      ctx.fillRect(-r * 0.58, -r * 0.2, r * 0.36, r * 0.85);
      ctx.strokeRect(-r * 0.58, -r * 0.2, r * 0.36, r * 0.85);
      ctx.fillStyle = '#334155';
      ctx.fillRect(-r * 0.18, -r * 0.62, r * 0.4, r * 1.27);
      ctx.strokeRect(-r * 0.18, -r * 0.62, r * 0.4, r * 1.27);
      ctx.fillStyle = '#64748B';
      ctx.fillRect(r * 0.26, -r * 0.35, r * 0.32, r * 1.0);
      ctx.strokeRect(r * 0.26, -r * 0.35, r * 0.32, r * 1.0);
      ctx.fillStyle = '#FACC15';
      for (let wy = -r * 0.46; wy <= r * 0.35; wy += r * 0.24) {
        ctx.fillRect(-r * 0.08, wy, r * 0.08, r * 0.11);
        ctx.fillRect(r * 0.06, wy, r * 0.08, r * 0.11);
      }
      break;
    }
    case 'factory': {
      ctx.fillStyle = '#475569';
      ctx.fillRect(-r * 0.62, -r * 0.1, r * 1.24, r * 0.72);
      ctx.strokeRect(-r * 0.62, -r * 0.1, r * 1.24, r * 0.72);
      ctx.fillStyle = '#991B1B';
      ctx.fillRect(r * 0.2, -r * 0.65, r * 0.26, r * 0.55);
      ctx.strokeRect(r * 0.2, -r * 0.65, r * 0.26, r * 0.55);
      const puff = Math.sin(p * Math.PI * 4) * r * 0.05;
      ctx.fillStyle = '#94A3B8';
      ctx.beginPath();
      ctx.arc(r * 0.33 + puff, -r * 0.8, r * 0.14, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'ship': {
      ctx.save();
      ctx.rotate(Math.sin(p * Math.PI * 4) * 0.06);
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
      ctx.restore();
      break;
    }
    case 'bee': {
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.ellipse(0, r * 0.08, r * 0.55, r * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = PALETTE.inkDark;
      ctx.fillRect(-r * 0.15, -r * 0.25, r * 0.12, r * 0.66);
      ctx.fillRect(r * 0.12, -r * 0.23, r * 0.12, r * 0.62);
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.ellipse(-r * 0.1, -r * 0.42, r * 0.24, r * 0.16, -0.3 + Math.sin(p * Math.PI * 16) * 0.18, 0, Math.PI * 2);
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
    case 'food': {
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
    case 'skull': {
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
    case 'warning': {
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
    case 'person': {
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
    case 'money': {
      ctx.fillStyle = '#15803D';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.58, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FBF7EE';
      ctx.font = `900 ${Math.round(r * 0.65)}px Inter, Arial, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('$', 0, r * 0.04);
      break;
    }
    case 'chart_up':
    case 'chart_down': {
      const isDown = key === 'chart_down';
      ctx.strokeStyle = isDown ? '#DC2626' : '#15803D';
      ctx.lineWidth = Math.max(7, r * 0.13);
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
    case 'clock': {
      ctx.fillStyle = '#FBF7EE';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      const angle = p * Math.PI * 6 - Math.PI / 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -r * 0.36);
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(angle) * r * 0.42, Math.sin(angle) * r * 0.42);
      ctx.stroke();
      break;
    }
    case 'crack': {
      ctx.fillStyle = '#78350F';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#FEF2F2';
      ctx.lineWidth = Math.max(5, r * 0.09);
      ctx.beginPath();
      ctx.moveTo(-r * 0.1, -r * 0.58);
      ctx.lineTo(r * 0.12, -r * 0.15);
      ctx.lineTo(-r * 0.16, r * 0.18);
      ctx.lineTo(r * 0.08, r * 0.58);
      ctx.stroke();
      break;
    }
    case 'magnet': {
      ctx.strokeStyle = '#DC2626';
      ctx.lineWidth = Math.max(10, r * 0.22);
      ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.arc(0, -r * 0.05, r * 0.42, Math.PI, 0, false);
      ctx.lineTo(r * 0.42, r * 0.48);
      ctx.moveTo(-r * 0.42, -r * 0.05);
      ctx.lineTo(-r * 0.42, r * 0.48);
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

export function drawPaperIcon(ctx, name, cx, cy, size = 210, accent = PALETTE.crimson, p = 0.5) {
  const floatY = Math.sin(p * Math.PI * 4) * 7;
  const breath = 1 + 0.025 * Math.sin(p * Math.PI * 4);

  ctx.save();
  ctx.translate(cx, cy + floatY);
  ctx.scale(breath, breath);

  ctx.shadowColor = PALETTE.shadow;
  ctx.shadowBlur = 20;
  ctx.shadowOffsetY = 10;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.54, 0, Math.PI * 2);
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = PALETTE.paperBorder;
  ctx.stroke();

  drawVectorShape(ctx, name, size * 0.42, accent, p);
  ctx.restore();
}

export function renderHeroSpotlight(ctx, p, opts = {}) {
  const mood = getMood(opts);
  const tr = getMotionTransform(p, opts);
  const centerY = 790;

  ctx.save();
  ctx.translate(540 + tr.dx, centerY + tr.dy);
  ctx.rotate(tr.rot);
  ctx.scale(tr.scale, tr.scale);
  ctx.translate(-540, -centerY);

  // Orbit berputar halus di belakang kartu utama
  ctx.save();
  ctx.translate(540, centerY);
  ctx.rotate(p * 0.35);
  ctx.strokeStyle = mood.accent + '3A';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([14, 14]);
  [295, 395].forEach((rad) => {
    ctx.beginPath();
    ctx.arc(0, 0, rad, 0, Math.PI * 2);
    ctx.stroke();
  });
  ctx.restore();

  drawCutoutCard(ctx, 540, centerY, 660, 660, -0.015, mood.cardBg, mood.border, true);
  drawPaperIcon(ctx, opts.icon || 'globe', 540, centerY - 55, 320, mood.accent, p);

  if (opts.value) {
    ctx.fillStyle = mood.accent;
    ctx.font = '900 62px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(opts.value).toUpperCase(), 540, centerY + 175, 560);
  }
  drawTagPill(ctx, 540, centerY + 265, opts.label || 'SITUASI UTAMA', PALETTE.inkDark, '#FBF7EE', 520, p);

  ctx.restore();
}

export function renderSplitCompare(ctx, p, opts = {}) {
  const mood = getMood(opts);
  const tr = getMotionTransform(p, opts);
  const ease = easeOutBack(clamp01(p * 2.3), 1.15);
  const slideOffset = (1 - ease) * 55;
  const centerY = 795 + tr.dy;

  ctx.save();
  drawCutoutCard(ctx, 285 - slideOffset, centerY, 440, 640, -0.025, PALETTE.paperLight, PALETTE.teal, true);
  drawPaperIcon(ctx, opts.icon || 'globe', 285 - slideOffset, centerY - 75, 240, PALETTE.teal, p);
  drawTagPill(ctx, 285 - slideOffset, centerY + 195, opts.label || 'KONDISI AWAL', PALETTE.teal, '#FFFFFF', 380, p);

  drawCutoutCard(ctx, 795 + slideOffset + tr.dx, centerY, 440, 640, 0.025 + tr.rot, mood.cardBg, mood.border, true);
  drawPaperIcon(ctx, opts.icon2 || 'warning', 795 + slideOffset + tr.dx, centerY - 75, 240, mood.accent, p);
  drawTagPill(ctx, 795 + slideOffset + tr.dx, centerY + 195, opts.label2 || 'DAMPAK AKHIR', mood.accent, '#FFFFFF', 380, p);

  if (ease > 0.25) {
    const vsScale = easeOutBack(clamp01((p - 0.1) * 3.5), 1.4);
    ctx.save();
    ctx.translate(540, centerY);
    ctx.scale(vsScale, vsScale);
    ctx.shadowColor = PALETTE.shadow;
    ctx.shadowBlur = 14;
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath();
    ctx.arc(0, 0, 48, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#FFFFFF';
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 30px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('VS', 0, 2);
    ctx.restore();
  }
  ctx.restore();
}

export function renderFlowChain(ctx, p, opts = {}) {
  const mood = getMood(opts);
  const items = [
    { icon: opts.icon || 'warning', text: opts.label || 'TAHAP AWAL', start: 0.0 },
    { icon: opts.icon2 || 'fire', text: opts.label2 || 'REAKSI LANJUT', start: 0.24 },
    { icon: opts.icon2 || 'skull', text: opts.value || 'DAMPAK AKHIR', start: 0.48 }
  ];
  const ys = [495, 795, 1095];

  ctx.save();
  items.forEach((it, idx) => {
    const localP = clamp01((p - it.start) / 0.34);
    const ease = easeOutBack(localP, 1.12);
    if (localP <= 0.01) return;

    const shiftX = (1 - ease) * 45;
    const cy = ys[idx];

    if (idx < 2) {
      const lineP = clamp01((p - (it.start + 0.14)) / 0.24);
      drawDashedRoute(ctx, 540, cy + 92, 540, ys[idx + 1] - 92, lineP, mood.accent);
    }

    ctx.save();
    ctx.globalAlpha = clamp01(localP * 2);
    drawCutoutCard(ctx, 540 + shiftX, cy, 860, 195, idx % 2 === 0 ? -0.01 : 0.01, mood.cardBg, mood.border, false);
    drawPaperIcon(ctx, it.icon, 235 + shiftX, cy, 136, mood.accent, p);

    ctx.fillStyle = PALETTE.inkDark;
    ctx.font = '900 36px Inter, Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(it.text).toUpperCase(), 340 + shiftX, cy, 580);
    ctx.restore();
  });
  ctx.restore();
}

export function renderImpactMeter(ctx, p, opts = {}) {
  const mood = getMood(opts);
  const tr = getMotionTransform(p, opts);
  const ease = easeOutCubic(Math.min(1, p * 1.9));
  const rawPct = Number(opts.percent);
  const targetPct = Number.isFinite(rawPct) ? Math.max(5, Math.min(100, rawPct)) : 75;
  const curPct = Math.round(targetPct * ease);
  const centerY = 795 + tr.dy;

  ctx.save();
  drawCutoutCard(ctx, 540 + tr.dx, centerY, 880, 650, -0.01 + tr.rot, mood.cardBg, mood.border, true);
  drawPaperIcon(ctx, opts.icon || 'chart_up', 295 + tr.dx, centerY - 95, 250, mood.accent, p);

  ctx.fillStyle = mood.accent;
  ctx.font = '900 104px Inter, Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const displayVal = opts.value ? String(opts.value).toUpperCase() : `${curPct}%`;
  ctx.fillText(displayVal, 465 + tr.dx, centerY - 130, 450);

  ctx.fillStyle = PALETTE.inkDark;
  ctx.font = '800 34px Inter, Arial, sans-serif';
  ctx.fillText(String(opts.label || 'TINGKAT DAMPAK').toUpperCase(), 465 + tr.dx, centerY - 35, 450);

  const barX = 160 + tr.dx;
  const barY = centerY + 135;
  const barW = 760;
  const barH = 66;
  rRect(ctx, barX, barY, barW, barH, 33);
  ctx.fillStyle = '#E5DAC6';
  ctx.fill();
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = PALETTE.paperBorder;
  ctx.stroke();

  const fillW = Math.max(56, (barW - 14) * (curPct / 100));
  rRect(ctx, barX + 7, barY + 7, fillW, barH - 14, 26);
  ctx.fillStyle = mood.accent;
  ctx.fill();

  // Kilau bergerak di atas progress bar
  ctx.save();
  rRect(ctx, barX + 7, barY + 7, fillW, barH - 14, 26);
  ctx.clip();
  const shimmerX = barX + ((p * 2.2) % 1.4) * barW - 80;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.26)';
  ctx.beginPath();
  ctx.moveTo(shimmerX, barY);
  ctx.lineTo(shimmerX + 45, barY);
  ctx.lineTo(shimmerX + 15, barY + barH);
  ctx.lineTo(shimmerX - 30, barY + barH);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.restore();
}

export function renderPinRadar(ctx, p, opts = {}) {
  const mood = getMood(opts);
  const routeP = clamp01(p * 1.4);
  const centerY = 795;

  ctx.save();
  drawCutoutCard(ctx, 540, centerY, 900, 660, 0.01, mood.cardBg, mood.border, true);

  ctx.strokeStyle = 'rgba(130, 105, 75, 0.22)';
  ctx.lineWidth = 1.5;
  for (let gx = 180; gx <= 900; gx += 144) {
    ctx.beginPath();
    ctx.moveTo(gx, centerY - 290);
    ctx.lineTo(gx, centerY + 290);
    ctx.stroke();
  }
  for (let gy = centerY - 250; gy <= centerY + 250; gy += 125) {
    ctx.beginPath();
    ctx.moveTo(130, gy);
    ctx.lineTo(950, gy);
    ctx.stroke();
  }

  drawDashedRoute(ctx, 255, centerY + 150, 775, centerY - 125, routeP, mood.accent);

  ctx.fillStyle = PALETTE.inkDark;
  ctx.beginPath();
  ctx.arc(255, centerY + 150, 16, 0, Math.PI * 2);
  ctx.fill();

  const pulse = 1 + 0.16 * Math.sin(p * Math.PI * 5);
  ctx.strokeStyle = mood.accent + '66';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.arc(775, centerY - 125, 98 * pulse, 0, Math.PI * 2);
  ctx.stroke();

  drawPaperIcon(ctx, opts.icon || 'globe', 775, centerY - 125, 170, mood.accent, p);
  drawTagPill(ctx, 420, centerY - 155, opts.label || 'TITIK LOKASI', PALETTE.inkDark, '#FBF7EE', 390, p);
  if (opts.value || opts.label2) {
    drawTagPill(ctx, 690, centerY + 185, opts.value || opts.label2, mood.accent, '#FFFFFF', 410, p);
  }
  ctx.restore();
}

export function renderPaperScene(ctx, t, dur, opts = {}) {
  const p = dur > 0 ? clamp01(t / dur) : 0;
  const layout = String(opts.layout || 'HERO_SPOTLIGHT').toUpperCase().trim();

  ctx.save();
  applyEntryTransition(ctx, t, opts);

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

  ctx.restore();
}
