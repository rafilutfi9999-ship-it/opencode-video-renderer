// scripts/chibi_main.js  (v4.4 - Modern 2D Flat + Parallax 2.5D + Focus Highlight)
// Pengganti src/main.js untuk gaya 'tall-tale': merender video 2D Si Chibi SECARA DETERMINISTIK
// langsung dari script.json + cartoon_kit.js. Tidak ada kode buatan LLM, tidak ada three.js,
// tidak ada caption ganda. Kontrak OP sama dengan main.js asli sehingga tools/capture.mjs jalan apa adanya.

const W = 1080, H = 1920;
const SAFE_CX = 480; // pusat zona aman Shorts (kiri 40, kanan 920: tombol YouTube ada di kanan)
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const norm = (w) => String(w || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const OP = (window.OP = { ready: false });

// peta sfx_cue -> tipe cue yang dikenal tools/mix.py
const CUE_MAP = { whoosh: 'whoosh', pop: 'pop', boom: 'slam', tick: 'tock', stamp: 'stamp', ding: 'ding', coin: 'sparkle', lock: 'tock' };

const lerp = (a, b, k) => a + (b - a) * k;
const easeIO = (k) => k * k * (3 - 2 * k);
const ACTIONS = ['none', 'walk_right', 'walk_left', 'bounce', 'jump_scare', 'door_pass', 'run_right', 'run_left', 'fall', 'shake_head'];

// Gerak tubuh Si Chibi (hanya saat actor_role = "main"). Mengembalikan offset posisi x dan y.
function actionPose(sc, t, punchAt) {
  const act = ACTIONS.includes(sc.action) ? sc.action : 'none';
  if (act === 'none' || (sc.actor_role && sc.actor_role !== 'main')) return { x: 540, y: 1090, door: null, rot: 0 };
  const st = Number(sc.start || 0), en = Number(sc.end || st + 4);
  const p = clamp((t - st) / Math.max(0.5, en - st));
  let x = 540, y = 1090, door = null, rot = 0;
  if (act === 'walk_right' || act === 'walk_left') {
    const a = act === 'walk_right' ? 250 : 830, b = act === 'walk_right' ? 830 : 250;
    x = lerp(a, b, easeIO(clamp(p / 0.9)));
    y -= p < 0.9 ? Math.abs(Math.sin(t * 9)) * 16 : 0;
  } else if (act === 'run_right' || act === 'run_left') {
    const dir = act === 'run_right' ? 1 : -1;
    x = lerp(dir > 0 ? 230 : 850, dir > 0 ? 850 : 230, easeIO(clamp(p / 0.85)));
    y -= p < 0.85 ? Math.abs(Math.sin(t * 15)) * 30 : 0;
    rot = p < 0.85 ? 0.16 * dir : 0;
  } else if (act === 'fall') {
    const f = punchAt >= 0 ? clamp((t - punchAt) / 0.4) : clamp((p - 0.4) / 0.3);
    const bounce = f >= 1 ? Math.max(0, Math.sin((t - (punchAt >= 0 ? punchAt + 0.4 : st + (en - st) * 0.7)) * 14)) * 14 * Math.exp(-(t - (punchAt >= 0 ? punchAt + 0.4 : st + (en - st) * 0.7)) * 4) : 0;
    rot = f * 1.45; x += f * 70; y += f * 120 - bounce;
  } else if (act === 'shake_head') {
    x += Math.sin(t * 16) * 14 * (p < 0.6 ? 1 : Math.max(0, 1 - (p - 0.6) / 0.2));
    rot = Math.sin(t * 16) * 0.05;
  } else if (act === 'bounce') {
    y -= Math.abs(Math.sin(t * 6)) * 34;
  } else if (act === 'jump_scare') {
    if (punchAt >= 0 && t >= punchAt) { const d = Math.min(0.55, t - punchAt) / 0.55; y -= Math.sin(d * Math.PI) * 150; }
  } else if (act === 'door_pass') {
    let k;
    if (p < 0.35) k = lerp(0, 0.45, easeIO(p / 0.35));
    else if (p < 0.55) k = 0.45 + (p - 0.35) * 0.1;
    else k = 0.47 + 0.53 * easeIO((p - 0.55) / 0.45);
    x = lerp(230, 850, k);
    const walking = p < 0.35 || p > 0.55;
    y -= walking ? Math.abs(Math.sin(t * 9)) * 14 : 0;
    door = { x: 540, open: Math.abs(x - 540) < 120 ? 1 : 0, pause: p >= 0.35 && p <= 0.55 };
  }
  return { x, y, door, rot };
}

// ---------- Animasi Hidup v6: akting berdasarkan kata, squash & stretch, gerak sekunder ----------
const EMPH_RE = /^(tiba|ternyata|astaga|mampus|gila|kok|loh|lho|hah|eh|anjir|woi|sumpah|bayangin|mendadak|langsung|malah|padahal|jangan|stop|bohong|bohongin|gratis|mahal|habis|hilang|kebuka|terbuka|pingsan|jantungan|panik|kaget|lupa)/i;
function emphasisHits(sc) {
  if (sc._emph) return sc._emph;
  const hits = [], st = Number(sc.start || 0), en = Number(sc.end || st + 4);
  const P = wordStart(sc, sc.punch_keyword);
  if (P >= 0) hits.push({ t: P, k: 1.0 });
  const ws = Array.isArray(sc.words) ? sc.words : [];
  ws.forEach((w) => {
    const raw = String(w.word || ''), clean = raw.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!clean) return;
    const ts = Number(w.start);
    if (!(ts >= st && ts < en)) return;
    let k = 0;
    if (EMPH_RE.test(clean)) k = 0.65;
    if (/[!?]$/.test(raw)) k = Math.max(k, 0.55);
    if (k && !hits.some((h) => Math.abs(h.t - ts) < 0.45)) hits.push({ t: ts, k });
  });
  hits.sort((a, b) => a.t - b.t);
  sc._emph = hits.slice(0, 6);
  return sc._emph;
}
function emphasisAt(sc, t) {
  let e = 0, dir = 1;
  emphasisHits(sc).forEach((h, j) => {
    const d = t - h.t; if (d < 0) return;
    const v = h.k * (d < 0.07 ? d / 0.07 : Math.exp(-(d - 0.07) / 0.3));
    if (v > e) { e = v; dir = j % 2 ? -1 : 1; }
  });
  return { e, dir };
}
function hopAt(sc, t) {
  let yo = 0, sy = 1;
  emphasisHits(sc).forEach((h) => {
    const d = t - h.t, H = 22 + 18 * h.k;
    if (d >= -0.1 && d < 0) { sy *= 1 - 0.07 * Math.sin((d + 0.1) / 0.1 * Math.PI); }
    else if (d >= 0 && d < 0.34) { const q = d / 0.34; yo -= H * Math.sin(q * Math.PI); sy *= 1 + 0.07 * Math.cos(q * Math.PI) * (q < 0.5 ? 1 : 0.4) * h.k; }
    else if (d >= 0.34 && d < 0.5) { sy *= 1 - 0.075 * h.k * Math.sin((d - 0.34) / 0.16 * Math.PI); }
  });
  return { yo, sy };
}
function bodyAt(sc, t, P) {
  const st = Number(sc.start || 0), tt = Math.max(st, t), a = actionPose(sc, tt, P), h = hopAt(sc, tt);
  return { x: a.x, y: a.y + h.yo, a, h };
}
function swayAt(sc, t, P) {
  let acc = 0;
  for (let k = 1; k <= 9; k++) {
    const lag = k * 0.04, p0 = bodyAt(sc, t - lag, P), p1 = bodyAt(sc, t - lag - 0.04, P);
    const vx = (p0.x - p1.x) / 0.04, vy = (p0.y - p1.y) / 0.04;
    acc += (vx * 0.9 + vy * 0.5) * Math.exp(-lag / 0.2) * Math.cos(lag * 16);
  }
  return clamp(acc / 1600, -1.4, 1.4);
}

function drawDoor(ctx, d, t) {
  const w = 200, h = 430, bottom = 1290, top = bottom - h, x0 = d.x - w / 2;
  ctx.save();
  rr(ctx, x0 - 14, top - 14, w + 28, h + 14, 10); ctx.fillStyle = '#5D4037'; ctx.fill(); ctx.lineWidth = 7; ctx.strokeStyle = '#1B1426'; ctx.stroke();
  if (d.open) {
    ctx.fillStyle = '#1B1426'; ctx.fillRect(x0, top, w, h);
    ctx.fillStyle = '#FFE082'; ctx.globalAlpha = 0.35; ctx.fillRect(x0 + 10, top + 10, w - 20, h - 20); ctx.globalAlpha = 1;
    ctx.beginPath(); ctx.moveTo(x0, top); ctx.lineTo(x0 + 46, top + 22); ctx.lineTo(x0 + 46, bottom - 22); ctx.lineTo(x0, bottom); ctx.closePath();
    ctx.fillStyle = '#8D6E63'; ctx.fill(); ctx.lineWidth = 6; ctx.stroke();
  } else {
    rr(ctx, x0, top, w, h, 6); ctx.fillStyle = '#8D6E63'; ctx.fill(); ctx.lineWidth = 6; ctx.stroke();
    rr(ctx, x0 + 22, top + 28, w - 44, 150, 6); ctx.fillStyle = '#A1887F'; ctx.fill(); ctx.lineWidth = 5; ctx.stroke();
    ctx.beginPath(); ctx.arc(x0 + w - 28, top + h * 0.55, 11, 0, Math.PI * 2); ctx.fillStyle = '#FFC83D'; ctx.fill(); ctx.lineWidth = 5; ctx.stroke();
  }
  ctx.restore();
}
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r); ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r); ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
}

const HOOK_DUR = 1.9;
function drawHookCard(ctx, sc, t) {
  const text = String(sc.hook_text || '').replace(/[*_`#]/g, '').trim().toUpperCase().slice(0, 40);
  if (!text || t >= HOOK_DUR || sc.shot === 'visual') return;
  const p = 0.55 + 0.45 * clamp(t / 0.2), fadeOut = clamp((HOOK_DUR - t) / 0.3);
  ctx.save();
  ctx.globalAlpha = fadeOut;
  const icon = (typeof ICON_NAMES !== 'undefined' && ICON_NAMES.includes(sc.hook_icon)) ? sc.hook_icon : 'question';
  const pulse = 1 + Math.sin(t * 7) * 0.03;
  ctx.beginPath(); ctx.arc(540, 450, 215 * Math.max(0.2, Math.min(1.05, p)) * pulse, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF'; ctx.fill(); ctx.lineWidth = 12; ctx.strokeStyle = '#1B1426'; ctx.stroke();
  { const kt = 'CERITA SI CHIBI  \u00B7  POV'; ctx.font = '900 34px "Arial Black", Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const kw = ctx.measureText(kt).width + 56; rr(ctx, 540 - kw / 2, 150, kw, 62, 31); ctx.fillStyle = '#1B1426'; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = '#FFC83D'; ctx.stroke(); ctx.fillStyle = '#FFC83D'; ctx.fillText(kt, 540, 182); }
  for (let k = 0; k < 2; k++) {
    const ph = ((t * 1.6 + k * 0.5) % 1), rad = 215 + ph * 130;
    ctx.save(); ctx.globalAlpha = fadeOut * (1 - ph) * 0.6; ctx.lineWidth = 10; ctx.strokeStyle = '#FFC83D';
    ctx.beginPath(); ctx.arc(540, 450, rad, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  }
  drawIconAnim(ctx, icon, 540, 450, 320 * pulse, 'pop', t, p, { shadow: false });
  const words = text.split(/\s+/); let lines = [text];
  if (text.length > 18 && words.length > 1) {
    let best = 0, diff = 1e9, acc = 0; const tot = text.length;
    words.forEach((w, i) => { acc += w.length + 1; if (i < words.length - 1 && Math.abs(tot / 2 - acc) < diff) { diff = Math.abs(tot / 2 - acc); best = i; } });
    lines = [words.slice(0, best + 1).join(' '), words.slice(best + 1).join(' ')];
  }
  let fsz = 84; ctx.font = `900 ${fsz}px "Arial Black", Arial, sans-serif`;
  while (fsz > 44 && Math.max(...lines.map((l) => ctx.measureText(l).width)) > 900) { fsz -= 4; ctx.font = `900 ${fsz}px "Arial Black", Arial, sans-serif`; }
  const lh = fsz * 1.2, boxH = lines.length * lh + 50, boxW = Math.min(1000, Math.max(...lines.map((l) => ctx.measureText(l).width)) + 80);
  const by = 690 + (1 - p) * 60;
  rr(ctx, 540 - boxW / 2, by, boxW, boxH, 28); ctx.fillStyle = '#FFC83D'; ctx.fill(); ctx.lineWidth = 9; ctx.strokeStyle = '#1B1426'; ctx.stroke();
  ctx.fillStyle = '#1B1426'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  lines.forEach((l, i) => ctx.fillText(l, 540, by + 25 + lh * (i + 0.5)));
  ctx.restore();
}

const STAMP_DUR = 1.15;
function drawTwistStamp(ctx, sc, t) {
  const st = Number(sc.start || 0) + 0.15, d = t - st;
  if (d < 0 || d > STAMP_DUR) return;
  const pop = d < 0.22 ? 1.35 - 0.35 * (d / 0.22) + Math.sin(d / 0.22 * Math.PI) * 0.18 : 1;
  const fade = clamp((STAMP_DUR - d) / 0.25);
  const text = 'PLOT TWIST!';
  ctx.save();
  const hasPanel = sc.panel && sc.panel.type;
  ctx.globalAlpha = fade; ctx.translate(hasPanel ? 760 : 540, hasPanel ? 92 : 285); ctx.rotate(-0.1); const ps = pop * (hasPanel ? 0.7 : 1); ctx.scale(ps, ps);
  ctx.font = '900 92px "Arial Black", Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + 90, h = 150;
  ctx.fillStyle = 'rgba(27,20,38,0.35)'; rr(ctx, -w / 2 + 10, -h / 2 + 12, w, h, 26); ctx.fill();
  rr(ctx, -w / 2, -h / 2, w, h, 26); ctx.fillStyle = '#E53935'; ctx.fill(); ctx.lineWidth = 10; ctx.strokeStyle = '#1B1426'; ctx.stroke();
  rr(ctx, -w / 2 + 14, -h / 2 + 14, w - 28, h - 28, 16); ctx.lineWidth = 4; ctx.strokeStyle = '#FFFFFF'; ctx.stroke();
  ctx.fillStyle = '#FFFFFF'; ctx.fillText(text, 0, 4);
  ctx.restore();
}

const fmtID = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
function panelStart(sc) {
  const pn = sc.panel || {}, st = Number(sc.start || 0), en = Number(sc.end || st + 4);
  let at = pn.word ? wordStart(sc, pn.word) : -1;
  if (at < 0 && typeof pn.at === 'number') at = st + pn.at * (en - st);
  return at >= 0 ? at : st + 0.25;
}
function strukTiming(sc) {
  const pn = sc.panel || {}, n = (pn.items || []).length, en = Number(sc.end || 0), ps = panelStart(sc);
  const avail = Math.max(0.8, en - 0.25 - ps);
  let first = 0.3, step = 0.38, count = 0.9;
  if (first + n * step + count > avail) {
    const k = avail / (first + n * step + count);
    first = 0.2; step = Math.max(0.1, 0.38 * k); count = Math.max(0.35, 0.9 * k);
    if (first + n * step + count > avail) { step = Math.max(0.08, (avail - first - count) / Math.max(1, n)); }
  }
  return { first, step, count, doneAt: first + n * step + count };
}
const panelAvail = (sc) => Math.max(0.6, Number(sc.end || 0) - 0.25 - panelStart(sc));
function drawPanel(ctx, sc, t) {
  const pn = sc.panel; if (!pn || !pn.type) return;
  const d = t - panelStart(sc); if (d < 0) return;
  const pop = d < 0.3 ? 1.12 - 0.12 * (d / 0.3) + Math.sin(d / 0.3 * Math.PI) * 0.06 : 1, a = clamp(d / 0.18);
  const INK_ = '#1B1426';
  ctx.save(); ctx.globalAlpha = a; ctx.textBaseline = 'middle';
  if (pn.type === 'struk') {
    const rows = pn.items || [], w = 760, rowH = 62, h = 170 + rows.length * rowH + (pn.total ? 110 : 30), x = 540 - w / 2, y = 150;
    ctx.translate(540, y + h / 2); ctx.scale(pop, pop); ctx.translate(-540, -(y + h / 2));
    ctx.fillStyle = 'rgba(27,20,38,0.30)'; ctx.fillRect(x + 12, y + 14, w, h);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + h);
    const teeth = 19, tw = w / teeth; for (let k = teeth; k > 0; k--) { ctx.lineTo(x + (k - 0.5) * tw, y + h + 22); ctx.lineTo(x + (k - 1) * tw, y + h); }
    ctx.closePath(); ctx.fillStyle = '#FFFFFF'; ctx.fill(); ctx.lineWidth = 7; ctx.strokeStyle = INK_; ctx.stroke();
    ctx.fillStyle = INK_; ctx.textAlign = 'center'; ctx.font = '900 52px "Arial Black", Arial, sans-serif'; ctx.fillText(pn.title || 'STRUK', 540, y + 62);
    ctx.setLineDash([14, 10]); ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(x + 36, y + 112); ctx.lineTo(x + w - 36, y + 112); ctx.stroke(); ctx.setLineDash([]);
    const TM = strukTiming(sc);
    rows.forEach((r, k) => {
      const rd = d - TM.first - k * TM.step; if (rd < 0) return; ctx.globalAlpha = a * clamp(rd / 0.15);
      const ry = y + 160 + k * rowH;
      ctx.fillStyle = INK_; ctx.font = '800 40px Arial, sans-serif'; ctx.textAlign = 'left'; ctx.fillText(r.name, x + 40, ry);
      ctx.textAlign = 'right'; ctx.fillText(r.price || '', x + w - 40, ry);
    });
    ctx.globalAlpha = a;
    if (pn.total) {
      const td = d - TM.first - rows.length * TM.step; if (td >= 0) {
        const m = String(pn.total).match(/^(\D*)([\d.,]+)(.*)$/), ty = y + 160 + rows.length * rowH + 40;
        ctx.setLineDash([14, 10]); ctx.lineWidth = 4; ctx.strokeStyle = INK_; ctx.beginPath(); ctx.moveTo(x + 36, ty - 44); ctx.lineTo(x + w - 36, ty - 44); ctx.stroke(); ctx.setLineDash([]);
        let txt = pn.total;
        if (m) { const target = Number(m[2].replace(/[.,]/g, '')); txt = (m[1] || '') + fmtID(target * clamp(td / TM.count)) + (m[3] || ''); }
        const tp = td > TM.count ? 1 + Math.sin((td - TM.count) * 14) * 0.05 * Math.exp(-(td - TM.count) * 5) : 1;
        ctx.save(); ctx.translate(x + w - 40, ty); ctx.scale(tp, tp);
        ctx.fillStyle = '#E53935'; ctx.font = '900 62px "Arial Black", Arial, sans-serif'; ctx.textAlign = 'right'; ctx.fillText(txt, 0, 0); ctx.restore();
        ctx.fillStyle = INK_; ctx.font = '900 34px Arial, sans-serif'; ctx.textAlign = 'left'; ctx.fillText('TOTAL', x + 40, ty);
      }
    }
  } else if (pn.type === 'banding') {
    const cw = 440, ch = 380, y = 170, xs = [540 - cw - 14, 540 + 14];
    [[pn.left_label, pn.left_text, '#1E88E5', 0], [pn.right_label, pn.right_text, '#E53935', 1]].forEach(([lab, txt, col, k]) => {
      const kd = d - k * 0.45; if (kd < 0) return;
      const kp = kd < 0.3 ? 1.1 - 0.1 * (kd / 0.3) : 1; ctx.save(); ctx.globalAlpha = a * clamp(kd / 0.15);
      const cx = xs[k] + cw / 2, cy = y + ch / 2; ctx.translate(cx, cy); ctx.scale(kp, kp); ctx.translate(-cx, -cy);
      rr(ctx, xs[k], y, cw, ch, 30); ctx.fillStyle = '#FFFFFF'; ctx.fill(); ctx.lineWidth = 8; ctx.strokeStyle = INK_; ctx.stroke();
      rr(ctx, xs[k], y, cw, 92, 30); ctx.fillStyle = col; ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#FFFFFF'; ctx.font = '900 40px "Arial Black", Arial, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(String(lab || '').toUpperCase(), cx, y + 48);
      const words = String(txt || '').split(/\s+/), lines = []; let cur = '';
      words.forEach((w) => { if ((cur + ' ' + w).trim().length > 11 && cur) { lines.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); }); if (cur) lines.push(cur);
      ctx.fillStyle = INK_; ctx.font = '900 46px Arial, sans-serif';
      lines.slice(0, 4).forEach((l, i) => ctx.fillText(l, cx, y + 150 + i * 60 + (4 - Math.min(4, lines.length)) * 25));
      ctx.restore();
    });
    if (d > 0.45) { ctx.globalAlpha = a; ctx.beginPath(); ctx.arc(540, y + ch / 2, 44, 0, Math.PI * 2); ctx.fillStyle = '#FFC83D'; ctx.fill(); ctx.lineWidth = 7; ctx.strokeStyle = INK_; ctx.stroke(); ctx.fillStyle = INK_; ctx.font = '900 40px "Arial Black", Arial, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('VS', 540, y + ch / 2 + 2); }
  } else if (pn.type === 'hub') {
    const cx = 540, cy = 450, R = 300, items = pn.items || [];
    ctx.save(); ctx.globalAlpha = a * 0.92; rr(ctx, 60, 130, 960, 680, 44); ctx.fillStyle = '#1F6F78'; ctx.fill(); ctx.lineWidth = 8; ctx.strokeStyle = INK_; ctx.stroke(); ctx.restore();
    if (pn.title) {
      ctx.font = '900 40px "Arial Black", Arial, sans-serif'; ctx.textAlign = 'center';
      const tw = ctx.measureText(pn.title.toUpperCase()).width + 60; rr(ctx, 540 - tw / 2, 100, tw, 62, 31); ctx.fillStyle = '#FFC83D'; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = INK_; ctx.stroke();
      ctx.fillStyle = INK_; ctx.fillText(pn.title.toUpperCase(), 540, 133);
    }
    ctx.save(); ctx.globalAlpha = a * 0.28; ctx.fillStyle = '#FFE082'; ctx.beginPath(); ctx.arc(cx, cy, 150, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    items.forEach((it, k) => {
      const kd = d - 0.35 - k * 0.3; if (kd < 0) return;
      const ang = -Math.PI / 2 + (k / items.length) * Math.PI * 2, ix = cx + Math.cos(ang) * R * 1.05, iy = cy + Math.sin(ang) * R * 0.72;
      const kp = clamp(kd / 0.3), sc2 = kp < 1 ? 0.6 + 0.5 * kp - 0.1 * Math.sin(kp * Math.PI) : 1;
      ctx.save(); ctx.globalAlpha = a * kp; ctx.setLineDash([12, 10]); ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + (ix - cx) * kp, cy + (iy - cy) * kp); ctx.stroke(); ctx.setLineDash([]);
      ctx.beginPath(); ctx.arc(ix, iy, 64 * sc2, 0, Math.PI * 2); ctx.fillStyle = '#FFFFFF'; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = INK_; ctx.stroke();
      drawIcon(ctx, it.icon, ix, iy - 2, 96 * sc2, {});
      if (it.label) { ctx.font = '900 28px Arial, sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 7; ctx.strokeStyle = INK_; ctx.strokeText(it.label.toUpperCase(), ix, iy + 92); ctx.fillStyle = '#FFFFFF'; ctx.fillText(it.label.toUpperCase(), ix, iy + 92); }
      ctx.restore();
    });
    ctx.save(); ctx.globalAlpha = a; const cp = 1 + Math.sin(d * 3) * 0.02;
    ctx.beginPath(); ctx.arc(cx, cy, 98 * cp, 0, Math.PI * 2); ctx.fillStyle = '#FFFFFF'; ctx.fill(); ctx.lineWidth = 8; ctx.strokeStyle = INK_; ctx.stroke();
    drawIcon(ctx, pn.center || 'house', cx, cy - 2, 140 * cp, {});
    if (pn.center_label) { ctx.font = '900 34px "Arial Black", Arial, sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 8; ctx.strokeStyle = INK_; ctx.strokeText(pn.center_label.toUpperCase(), cx, cy + 142); ctx.fillStyle = '#FFC83D'; ctx.fillText(pn.center_label.toUpperCase(), cx, cy + 142); }
    ctx.restore();
  } else if (pn.type === 'checklist') {
    const rows = pn.items || [], w = 820, h = 170 + rows.length * 96, x = 540 - w / 2, y = 150;
    ctx.translate(540, y + h / 2); ctx.scale(pop, pop); ctx.translate(-540, -(y + h / 2));
    rr(ctx, x, y, w, h, 34); ctx.fillStyle = '#FFFFFF'; ctx.fill(); ctx.lineWidth = 9; ctx.strokeStyle = INK_; ctx.stroke();
    rr(ctx, x, y, w, 86, 34); ctx.fillStyle = '#1F6F78'; ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#FFFFFF'; ctx.font = '900 42px "Arial Black", Arial, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(String(pn.title || '').toUpperCase(), 540, y + 46);
    rows.forEach((r, k) => {
      const cStep = Math.min(0.45, Math.max(0.1, (panelAvail(sc) - 0.5) / Math.max(1, rows.length))), rd = d - 0.3 - k * cStep; if (rd < 0) return; const rp = clamp(rd / 0.2), ry = y + 138 + k * 96;
      ctx.save(); ctx.globalAlpha = a * rp; ctx.beginPath(); ctx.arc(x + 70, ry, 28, 0, Math.PI * 2); ctx.fillStyle = r.done ? '#43A047' : '#E53935'; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = INK_; ctx.stroke();
      ctx.lineWidth = 8; ctx.strokeStyle = '#FFFFFF'; ctx.lineCap = 'round'; ctx.beginPath();
      if (r.done) { ctx.moveTo(x + 58, ry); ctx.lineTo(x + 67, ry + 10); ctx.lineTo(x + 84, ry - 10); } else { ctx.moveTo(x + 59, ry - 11); ctx.lineTo(x + 81, ry + 11); ctx.moveTo(x + 81, ry - 11); ctx.lineTo(x + 59, ry + 11); }
      ctx.stroke(); ctx.fillStyle = INK_; ctx.font = '800 40px Arial, sans-serif'; ctx.textAlign = 'left'; ctx.fillText(r.text, x + 124, ry + 2); ctx.restore();
    });
  } else if (pn.type === 'angka') {
    const w = 800, h = 360, x = 540 - w / 2, y = 190;
    ctx.translate(540, y + h / 2); ctx.scale(pop, pop); ctx.translate(-540, -(y + h / 2));
    rr(ctx, x, y, w, h, 40); ctx.fillStyle = '#FFFFFF'; ctx.fill(); ctx.lineWidth = 9; ctx.strokeStyle = INK_; ctx.stroke();
    ctx.fillStyle = INK_; ctx.textAlign = 'center'; ctx.font = '900 44px "Arial Black", Arial, sans-serif'; ctx.fillText(String(pn.label || '').toUpperCase(), 540, y + 78);
    const target = Number(pn.value), cDur = Math.min(1.3, Math.max(0.4, panelAvail(sc) - 0.3)), cur = target * (1 - Math.pow(1 - clamp((d - 0.1) / cDur), 3));
    const txt = (pn.prefix ? pn.prefix + ' ' : '') + fmtID(cur) + (pn.suffix ? ' ' + pn.suffix : '');
    let fs = 120; ctx.font = `900 ${fs}px "Arial Black", Arial, sans-serif`; while (fs > 56 && ctx.measureText(txt).width > w - 70) { fs -= 6; ctx.font = `900 ${fs}px "Arial Black", Arial, sans-serif`; }
    ctx.fillStyle = '#E53935'; ctx.fillText(txt, 540, y + 220);
  }
  ctx.restore();
}

function drawBokeh(ctx, t) {
  ctx.save();
  for (let k = 0; k < 14; k++) {
    const sp = 10 + (k % 4) * 5, x = ((k * 173 + t * (6 + (k % 3) * 4)) % 1180) - 50;
    const y = 1700 - ((k * 271 + t * sp) % 1700), r = 8 + (k * 7) % 19;
    ctx.globalAlpha = 0.12 + ((k * 13) % 10) / 80 + Math.sin(t * 1.3 + k) * 0.04;
    ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

const TIME_RULES = [
  [/bulan lalu/i, 'BULAN LALU'], [/minggu (ini|lalu|depan)/i, null], [/kemarin/i, 'KEMARIN'], [/semalam|tadi malam/i, 'SEMALAM'],
  [/tadi pagi/i, 'TADI PAGI'], [/besok/i, 'BESOK'], [/jam (\w+) (pagi|siang|sore|malam)/i, null],
  [/malam ini/i, 'MALAM INI'], [/hari ini/i, 'HARI INI'], [/subuh/i, 'SUBUH'], [/tengah malam/i, 'TENGAH MALAM'],
];
function timeLabelFor(sc) {
  const txt = String(sc.narration || '');
  for (const [re, fixed] of TIME_RULES) {
    const m = txt.match(re);
    if (m) return fixed || m[0].toUpperCase();
  }
  return '';
}

const SB_PAL = {
  warm:  ['#FFB347', '#FF7A3D'], cool: ['#5BC0EB', '#2E6FD8'], night: ['#4B3FA0', '#1B1650'],
  gold:  ['#FFE066', '#F29E1F'], red:  ['#FF6B6B', '#C21F3A'], green: ['#7BE0A3', '#1E9E6A'], sky: ['#8FD3FF', '#3FA0E8'],
};
const SB_BY_MOOD = { curious: 'cool', happy: 'warm', excited: 'gold', funny: 'gold', shock: 'red', panic: 'red', sad: 'night', tense: 'night', calm: 'sky', proud: 'gold' };
function drawSunburst(ctx, sc, t) {
  const pal = SB_PAL[sc.bg_palette] || SB_PAL[SB_BY_MOOD[String(sc.mood || '').toLowerCase()]] || SB_PAL.warm;
  ctx.save();
  const g = ctx.createRadialGradient(SAFE_CX, 740, 60, SAFE_CX, 740, 1400);
  g.addColorStop(0, pal[0]); g.addColorStop(1, pal[1]);
  ctx.fillStyle = g; ctx.fillRect(-300, -300, W + 600, H + 600);
  ctx.translate(SAFE_CX, 740); ctx.rotate(t * 0.05);
  const n = 18, step = Math.PI * 2 / n, R = 2600;
  ctx.fillStyle = 'rgba(255,255,255,0.13)';
  for (let k = 0; k < n; k += 1) {
    const a = k * step;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * R, Math.sin(a) * R); ctx.lineTo(Math.cos(a + step * 0.5) * R, Math.sin(a + step * 0.5) * R); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  ctx.save(); const cg = ctx.createRadialGradient(SAFE_CX, 740, 0, SAFE_CX, 740, 620);
  cg.addColorStop(0, 'rgba(255,255,255,0.28)'); cg.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = cg; ctx.fillRect(-300, -300, W + 600, H + 600); ctx.restore();
}

function headlineAt(sc, t) {
  const st = Number(sc.start || 0), en = Number(sc.end || st + 4);
  let cur = String(sc.headline || '').trim(), t0 = st;
  (Array.isArray(sc.headlines) ? sc.headlines : []).forEach((h) => {
    if (!h || !h.text) return;
    let ts = -1;
    if (h.word) ts = wordStart(sc, h.word);
    if (ts < 0 && typeof h.at === 'number') ts = st + h.at * (en - st);
    if (ts >= 0 && t >= ts - 0.02 && ts >= t0) { cur = String(h.text); t0 = ts; }
  });
  return { text: cur, t0 };
}
function hasHeadline(sc) { return !!(String(sc.headline || '').trim() || (Array.isArray(sc.headlines) && sc.headlines.length)); }

function drawHeadline(ctx, sc, t, isHookScene) {
  if (isHookScene && t < HOOK_DUR) return;
  const h = headlineAt(sc, t);
  const text = h.text.replace(/[*_`#]/g, '').trim().toUpperCase().slice(0, 28);
  if (!text) return;
  const d = Math.max(0, t - h.t0), p = clamp(d / 0.22);
  const pop = 1 + (p < 1 ? 0.28 * (1 - p) : Math.max(0, 0.05 * Math.sin((d - 0.22) * 14) * Math.exp(-(d - 0.22) * 5)));
  let lines = [text];
  if (text.length > 14 && text.includes(' ')) {
    const words = text.split(' '); let best = 1, bd = 1e9;
    for (let k = 1; k < words.length; k += 1) { const dd = Math.abs(words.slice(0, k).join(' ').length - words.slice(k).join(' ').length); if (dd < bd) { bd = dd; best = k; } }
    lines = [words.slice(0, best).join(' '), words.slice(best).join(' ')];
  }
  const size = lines.length === 1 ? 140 : 104, lh = size * 1.0, cy = lines.length === 1 ? 370 : 365;
  ctx.save(); ctx.globalAlpha = Math.min(1, p * 1.6);
  ctx.translate(SAFE_CX, cy); ctx.scale(pop * 0.88, pop);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  ctx.font = `900 ${size}px Impact, "Arial Black", "Arial Narrow", sans-serif`;
  let fit = 1; lines.forEach((ln) => { const w = ctx.measureText(ln).width * 0.88 * pop; if (w > 860) fit = Math.min(fit, 860 / w); });
  ctx.scale(fit, fit);
  lines.forEach((ln, k) => {
    const y = (k - (lines.length - 1) / 2) * lh;
    ctx.lineWidth = size * 0.17; ctx.strokeStyle = '#1B1426'; ctx.strokeText(ln, 0, y + 6);
    ctx.fillStyle = (lines.length === 1 || k === 1) ? '#FFD23F' : '#FFFFFF'; ctx.fillText(ln, 0, y);
  });
  ctx.restore();
}

function drawTimePill(ctx, sc, t, label) {
  const d = t - Number(sc.start || 0);
  if (!label || d < 0.05 || d > 2.3) return;
  const p = clamp((d - 0.05) / 0.25), fade = clamp((2.3 - d) / 0.25);
  ctx.save(); ctx.globalAlpha = Math.min(p, fade);
  ctx.font = '900 38px "Arial Black", Arial, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  const w = ctx.measureText(label).width + 56, x = 50 - (1 - p) * 60, y = 118;
  rr(ctx, x, y - 31, w, 62, 31); ctx.fillStyle = '#FFC83D'; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = '#1B1426'; ctx.stroke();
  ctx.fillStyle = '#1B1426'; ctx.fillText(label, x + 28, y + 2);
  ctx.restore();
}

function drawBigSubtitle(ctx, words, t, W, y) {
  const wl = (Array.isArray(words) ? words : []).map((w) => ({ word: String(w.word || '').replace(/[*_`#]/g, ''), start: Number(w.start), end: Number(w.end) })).filter((w) => w.word);
  if (!wl.length) return;
  const chunks = []; let cur = [], chars = 0;
  wl.forEach((w) => {
    cur.push(w); chars += w.word.length + 1;
    if ((/[.?!,;:]$/.test(w.word) && cur.length >= 2) || chars > 24 || cur.length >= 5) { chunks.push(cur); cur = []; chars = 0; }
  });
  if (cur.length) { if (cur.length === 1 && chunks.length && chunks[chunks.length - 1].length < 5) chunks[chunks.length - 1].push(cur[0]); else chunks.push(cur); }
  let ap = 0; chunks.forEach((c, k) => { if (c[0].start >= 0 && t >= c[0].start - 0.04) ap = k; });
  const ch = chunks[ap], total = ch.map((w) => w.word).join(' ').length;
  let lines = [ch];
  if (ch.length >= 2 && total > 16) {
    let best = 1, bd = 1e9;
    for (let k = 1; k < ch.length; k += 1) { const l1 = ch.slice(0, k).map((w) => w.word).join(' ').length, l2 = total - l1; const dd = Math.abs(l1 - l2); if (dd < bd) { bd = dd; best = k; } }
    lines = [ch.slice(0, best), ch.slice(best)];
  }
  ctx.save(); ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  let fs = 86; const gap = 22, maxW = 860;
  const font = () => { ctx.font = `900 ${fs}px "Arial Black", Impact, sans-serif`; };
  const widthOf = (ln) => ln.reduce((a, w) => a + ctx.measureText(w.word.toUpperCase()).width, 0) + gap * (ln.length - 1);
  font(); let mw = Math.max(...lines.map(widthOf));
  if (mw > maxW) { fs = Math.floor(fs * maxW / mw); font(); }
  const lh = fs * 1.16, y0 = y - (lines.length - 1) * lh / 2;
  lines.forEach((ln, li) => {
    let x = SAFE_CX - widthOf(ln) / 2; const yy = y0 + li * lh;
    ln.forEach((w) => {
      const txt = w.word.toUpperCase(), wd = ctx.measureText(txt).width;
      const active = t >= w.start - 0.02 && t < (w.end > 0 ? w.end + 0.05 : w.start + 0.4), since = t - w.start;
      const pop = active && since < 0.12 ? 1.1 - 0.1 * (Math.max(0, since) / 0.12) : 1;
      ctx.save(); ctx.translate(x + wd / 2, yy); ctx.scale(pop, pop); ctx.translate(-wd / 2, 0);
      ctx.lineWidth = fs * 0.2; ctx.strokeStyle = '#1B1426'; ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 6;
      ctx.strokeText(txt, 0, 0); ctx.shadowColor = 'transparent';
      ctx.fillStyle = active ? '#FFD23F' : '#FFFFFF'; ctx.fillText(txt, 0, 0);
      ctx.restore(); x += wd + gap;
    });
  });
  ctx.restore();
}

const SHARE_DUR = 1.8;
const EMOJI_IMG = {};
const EMOJI_STICKER = {};
function emojiReady(h) { return !!(h && h.emoji_hex && EMOJI_IMG[h.emoji_hex]); }
const EMOJI_DATA = {};
function loadEmoji(hex) {
  return new Promise((resolve) => {
    if (EMOJI_IMG[hex] !== undefined) return resolve();
    const srcs = [EMOJI_DATA[hex], `emoji/${hex}.svg`, `https://cdn.jsdelivr.net/gh/jdecked/twemoji@15.0.0/assets/svg/${hex}.svg`].filter(Boolean);
    let k = 0, done = false;
    const fin = (im) => { if (done) return; done = true; EMOJI_IMG[hex] = im || null; if (!im) console.log('[emoji] GAGAL dimuat:', hex); resolve(); };
    const next = () => {
      if (k >= srcs.length) return fin(null);
      const im = new Image(); const my = k; k += 1;
      im.onload = () => { if (im.naturalWidth > 0) fin(im); else next(); };
      im.onerror = () => next();
      im.src = srcs[my];
    };
    setTimeout(() => fin(null), 12000);
    next();
  });
}
function emojiSticker(hex) {
  if (EMOJI_STICKER[hex]) return EMOJI_STICKER[hex];
  const im = EMOJI_IMG[hex], S = 640, M = 440, o = (S - M) / 2;
  const base = document.createElement('canvas'); base.width = base.height = S;
  const bx = base.getContext('2d'); bx.drawImage(im, o, o, M, M);
  const sil = (color) => { const c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'); x.drawImage(base, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, S, S); return c; };
  const ink = sil('#1B1426'), white = sil('#FFFFFF');
  const out = document.createElement('canvas'); out.width = out.height = S; const ox = out.getContext('2d');
  for (let k = 0; k < 24; k += 1) { const a = k * Math.PI / 12; ox.drawImage(ink, Math.cos(a) * 26, Math.sin(a) * 26); }
  for (let k = 0; k < 24; k += 1) { const a = k * Math.PI / 12; ox.drawImage(white, Math.cos(a) * 17, Math.sin(a) * 17); }
  ox.shadowColor = 'rgba(0,0,0,0.0)'; ox.drawImage(base, 0, 0);
  EMOJI_STICKER[hex] = out; return out;
}
function heroList(sc) {
  let h = Array.isArray(sc.hero) ? sc.hero : [];
  h = h.map((x) => {
    if (!x) return null;
    if (emojiReady(x)) return x;
    if (x.icon && typeof ICON_NAMES !== 'undefined' && ICON_NAMES.includes(x.icon)) return Object.assign({}, x, { emoji_hex: '' });
    if (x.emoji_hex) return Object.assign({}, x, { icon: 'question', emoji_hex: '' });
    return null;
  }).filter(Boolean);
  if (!h.length && Array.isArray(sc.visuals)) h = sc.visuals.filter((v) => v && v.icon).slice(0, 1);
  return h.slice(0, 2);
}
function drawHero(ctx, sc, t) {
  const list = heroList(sc), n = list.length, st = Number(sc.start || 0), en = Number(sc.end || st + 4);
  const slow = 1 + 0.05 * clamp((t - st) / Math.max(0.5, en - st));
  list.forEach((h, k) => {
    const ts = h.word ? wordStart(sc, h.word) : -1;
    const t0 = k === 0 ? st + 0.05 : (ts >= 0 ? ts : st + 0.6);
    const d = t - t0; if (d < 0) return;
    const p = clamp(d / 0.35), size = n === 1 ? 500 : 370, x = n === 1 ? SAFE_CX : (k === 0 ? 270 : 690), y = 780;
    const pd = ts >= 0 ? t - ts : -1, punch = pd >= 0 && pd < 0.3 ? 0.14 * (1 - pd / 0.3) : 0;
    const shake = sc.fx === 'shake';
    const dx = shake ? Math.sin(t * 40) * 7 : 0, dy = Math.sin(t * 2.2 + k) * 10 + (shake ? Math.cos(t * 37) * 5 : 0), rot = Math.sin(t * 1.3 + k) * 0.03 + (shake ? Math.sin(t * 33) * 0.03 : 0);
    const sz = size * slow * (1 + punch);
    ctx.save(); ctx.globalAlpha = 0.25 * Math.min(1, p * 3); ctx.fillStyle = '#1B1426';
    ctx.beginPath(); ctx.ellipse(x, y + size * 0.52, size * 0.34, size * 0.05, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    const anim = ['spin', 'wobble', 'pulse'].includes(h.anim) ? h.anim : 'pop';
    if (emojiReady(h)) {
      const st2 = emojiSticker(h.emoji_hex), c1 = 1.70158, e = 1 + (c1 + 1) * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2), dsz = sz * 1.2 * Math.max(0.05, e);
      ctx.save(); ctx.globalAlpha = Math.min(1, p * 3); ctx.translate(x + dx, y + dy); ctx.rotate(rot); ctx.drawImage(st2, -dsz / 2, -dsz / 2, dsz, dsz); ctx.restore();
    } else drawIconAnim(ctx, h.icon, x + dx, y + dy, sz, anim, t, p, { rot });
    const cap = String(h.caption || '').toUpperCase().slice(0, 20);
    if (cap) {
      ctx.save(); ctx.globalAlpha = clamp((d - 0.2) / 0.25); ctx.font = '900 44px "Arial Black", Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const w = ctx.measureText(cap).width + 56, cy = y + size * 0.52 + 62;
      rr(ctx, x - w / 2, cy - 33, w, 66, 33); ctx.fillStyle = '#FFC83D'; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = '#1B1426'; ctx.stroke();
      ctx.fillStyle = '#1B1426'; ctx.fillText(cap, x, cy + 2); ctx.restore();
    }
  });
}

function drawFx(ctx, sc, t) {
  const st = Number(sc.start || 0), d = t - st;
  if (sc.fx === 'burst' && d >= 0 && d < 0.55) {
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (d < 0.22) { ctx.globalAlpha = 0.45 * (1 - d / 0.22); ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, W, H); }
    ctx.globalAlpha = 0.85 * (1 - d / 0.55); ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 16; ctx.lineCap = 'round';
    for (let k = 0; k < 16; k += 1) { const a = k * Math.PI / 8 + 0.2, r0 = 200 + d * 1500, r1 = r0 + 170; ctx.beginPath(); ctx.moveTo(SAFE_CX + Math.cos(a) * r0, 740 + Math.sin(a) * r0); ctx.lineTo(SAFE_CX + Math.cos(a) * r1, 740 + Math.sin(a) * r1); ctx.stroke(); }
    ctx.restore();
  }
  if (sc.fx === 'sparkle' && d >= 0) {
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = '#FFFFFF';
    for (let k = 0; k < 14; k += 1) {
      const px = 60 + ((k * 173) % 840), py = 480 + ((k * 257) % 600), a = 0.5 + 0.5 * Math.sin(t * 3 + k * 1.7), r = 10 + 14 * a;
      ctx.globalAlpha = a * 0.9; ctx.beginPath(); ctx.moveTo(px, py - r); ctx.lineTo(px + r * 0.28, py - r * 0.28); ctx.lineTo(px + r, py); ctx.lineTo(px + r * 0.28, py + r * 0.28);
      ctx.lineTo(px, py + r); ctx.lineTo(px - r * 0.28, py + r * 0.28); ctx.lineTo(px - r, py); ctx.lineTo(px - r * 0.28, py - r * 0.28); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
}

// ===== Modern 2D Flat: Highlight Fokus (bingkai glow + garis sinar radial) =====
function drawFocusHighlight(ctx, sc, t, targetX = SAFE_CX, targetY = 740, w = 260, h = 300) {
  const fx = sc.focus_highlight;
  if (!fx) return;
  const st = Number(sc.start || 0);
  const t0 = fx.word ? wordStart(sc, fx.word) : (st + (typeof fx.at === 'number' ? fx.at : 0.4));
  const d = t - t0;
  const durH = Number(fx.dur || 1.6);
  if (d < 0 || d > durH) return;

  const pIn = clamp(d / 0.22);
  const pOut = clamp((durH - d) / 0.25);
  const alpha = Math.min(pIn, pOut);
  const pulse = 1 + Math.sin(d * 10) * 0.04;
  const color = fx.color || '#FF3B30';

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = alpha;
  ctx.translate(targetX, targetY);
  ctx.scale(pulse, pulse);

  // 1) Garis sinar radial (clean 2D flat rays)
  ctx.strokeStyle = color;
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  const rays = 12;
  const baseR = Math.max(w, h) * 0.62;
  for (let k = 0; k < rays; k++) {
    const a = (k / rays) * Math.PI * 2 + d * 0.25;
    const r0 = baseR + 18 + Math.sin(d * 12 + k) * 8;
    const r1 = r0 + 52;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
    ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
    ctx.stroke();
  }

  // 2) Bingkai cahaya luar (flat glow)
  ctx.shadowColor = color;
  ctx.shadowBlur = 28;
  ctx.lineWidth = 12;
  ctx.strokeStyle = color;
  rr(ctx, -w / 2, -h / 2, w, h, 28);
  ctx.stroke();

  // 3) Bingkai dalam putih tipis supaya tajam (modern 2D flat)
  ctx.shadowBlur = 0;
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#FFFFFF';
  rr(ctx, -w / 2 + 8, -h / 2 + 8, w - 16, h - 16, 20);
  ctx.stroke();

  ctx.restore();
}

function drawShareCue(ctx, t, dur) {
  const d = t - (dur - SHARE_DUR);
  if (d < 0) return;
  const p = clamp(d / 0.3), text = String(window.__CTA || 'FOLLOW UNTUK CERITA LAINNYA').toUpperCase().slice(0, 34);
  ctx.save();
  ctx.globalAlpha = p; let fs = 44; ctx.font = '900 44px "Arial Black", Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  while (ctx.measureText(text).width > 780 && fs > 26) { fs -= 2; ctx.font = `900 ${fs}px "Arial Black", Arial, sans-serif`; }
  const w = ctx.measureText(text).width + 70, h = 88, y = 1440 + (1 - p) * 40;
  rr(ctx, SAFE_CX - w / 2, y - h / 2, w, h, 44); ctx.fillStyle = '#FFC83D'; ctx.fill(); ctx.lineWidth = 7; ctx.strokeStyle = '#1B1426'; ctx.stroke();
  ctx.fillStyle = '#1B1426'; ctx.fillText(text, SAFE_CX, y + 2);
  ctx.restore();
}

function wordStart(scene, keyword) {
  const kw = norm(keyword);
  if (!kw) return -1;
  const w = (scene.words || []).find((x) => norm(x.word).includes(kw) && Number(x.start) >= 0);
  return w ? Number(w.start) : -1;
}

function propProgress(scene, t) {
  const st = Number(scene.start || 0);
  let p = typeof getWordTriggerProgress === 'function' && scene.trigger_keyword
    ? getWordTriggerProgress(scene.words, [scene.trigger_keyword], t, 0.35) : 0;
  if (p <= 0 && t - st > 0.3) p = clamp((t - st) / 0.35);
  return p;
}

function drawLegacyProp(ctx, scene, t) {
  const p = propProgress(scene, t);
  const d = scene.diagram_data || {};
  const dt = scene.diagram_type, pt = scene.prop_type, txt = String(scene.prop_text || '').replace(/[*_`#]/g, '').slice(0, 16);
  if (dt && dt !== 'none') {
    if (dt === 'grid_wall') drawGridWall(ctx, d.label, d.count, p, d.color);
    else if (dt === 'counter') drawAnimatedCounter(ctx, d.start, d.end, d.unit, d.stack, p);
    else if (dt === 'split_screen') drawSplitScreen(ctx, d.top, d.bottom, d.top_color, d.bottom_color, p);
    else if (dt === 'thought_cloud') drawThoughtCloud(ctx, d.label, d.icon, 540, 430, t, p);
  } else if (pt && pt !== 'none') {
    if (pt === 'stamp') drawRubberStamp(ctx, txt, 560, 430, -9, p);
    else if (pt === 'nameplate') drawNameplate(ctx, txt, 540, 440, p);
    else if (pt === 'idea_bulb') drawIdeaBulb(ctx, 420, 560, t, p);
    else if (pt === 'question') drawQuestionMarks(ctx, 540, 520, t);
    else if (pt === 'stat') drawSpotlightStat(ctx, txt, '', p);
    else if (pt === 'padlock') drawPadlock(ctx, txt, 540, 490, p);
  }
}

(async () => {
  try {
    const cv = document.getElementById('cv');
    const ctx = cv.getContext('2d');
    const script = await (await fetch('script.json', { cache: 'no-store' })).json();
    const scenes = (script.shots || script.scenes || []).slice().sort((a, b) => Number(a.start) - Number(b.start));
    if (!scenes.length) throw new Error('script.json tidak punya shots/scenes');
    const dur = Number(script.totalDuration || scenes[scenes.length - 1].end || 30);

    const SAFE_ALT = { cafe_room: ['restaurant_room'], restaurant_room: ['cafe_room'], street_road: ['day_city', 'sunset_city'], day_city: ['street_road', 'sunset_city'],
      sunset_city: ['street_road', 'day_city'], night_city: ['street_road'] };
    const usedIcons = {}, lastSeen = {};
    const ALIAS = { notif: 'phone', chat: 'phone', mail: 'phone', laptop: 'phone', hourglass: 'clock', calendar: 'clock',
      coin: 'money', wallet: 'money', cart: 'money', receipt: 'money', fire: 'bolt', bomb: 'bolt',
      sad: 'sadface', broken_heart: 'sadface', thumbs_down: 'sadface', shock: 'shockface', exclaim: 'shockface',
      car: 'vehicle', bus: 'vehicle', motor: 'vehicle', traffic: 'vehicle', shower: 'water', cloud_rain: 'water', es_teh: 'drink', coffee: 'drink' };
    const canon = (n) => ALIAS[n] || n;
    const BADCAP = /sfx|audio|visual|scene|prompt|storyboard|\bcue\b/i;
    let run = 0;
    scenes.forEach((sc, i) => {
      let th = sc.backdrop_theme || 'day_city';
      const p1 = i > 0 ? scenes[i - 1].backdrop_theme : null, p2 = i > 1 ? scenes[i - 2].backdrop_theme : null;
      if (i > 1 && th === p1 && th === p2) {
        const cands = (SAFE_ALT[th] || []).filter((x) => x !== p1 && x !== p2);
        if (cands.length) { th = cands[i % cands.length]; sc.backdrop_theme = th; if (!sc.transition || sc.transition === 'cut') sc.transition = 'whip'; }
      }
      if (sc.action === 'door_pass' && (sc.backdrop_theme === 'door')) sc.backdrop_theme = 'street_road';
      run = (i > 0 && sc.backdrop_theme === scenes[i - 1].backdrop_theme) ? run + 1 : 0;
      sc._flip = false;
      sc._tint = null;
      sc._timeLabel = i > 0 ? timeLabelFor(sc) : '';
      if (sc.cta) window.__CTA = String(sc.cta);
      if (!Array.isArray(sc.visuals)) sc.visuals = [];
      if (sc.shot === 'character') sc.visuals = [];
      if (i === 0) sc.panel = null;
      if (sc.panel && sc.panel.type) { sc.visuals = []; sc.chat = []; }
      const hookIcon = i === 0 ? canon(sc.hook_icon || '') : '';
      if (hookIcon) { usedIcons[hookIcon] = 1; lastSeen[hookIcon] = 0; }
      const prevIcons = i > 0 && Array.isArray(scenes[i - 1].visuals) ? scenes[i - 1].visuals.map((v) => canon(v.icon)) : [];
      sc.visuals = sc.visuals.filter((v) => {
        if (!v || !v.icon) return false;
        const c = canon(v.icon);
        if (i === 0 && c === hookIcon) return false;
        if (prevIcons.includes(c)) return false;
        if ((usedIcons[c] || 0) >= 2) return false;
        if (lastSeen[c] !== undefined && i - lastSeen[c] < 3) return false;
        usedIcons[c] = (usedIcons[c] || 0) + 1;
        lastSeen[c] = i;
        if (v.caption && BADCAP.test(String(v.caption))) v.caption = '';
        return true;
      });
    });

    // Mode Modern 2D Flat: default false agar bersih, tajam, tanpa grain/blur berat
    const CHANNEL_STYLE = '';
    const STYLE_Q = (location.search.match(/[?&]style=(\w+)/) || [])[1] || '';
    const STYLE = STYLE_Q === 'off' ? '' : (STYLE_Q || CHANNEL_STYLE);
    const FX_ON = false;
    const DEPTH_ON = false;

    const FX = (() => {
      const rnd = (n) => { let t = (n * 2654435761 + 0x6D2B79F5) | 0; t = Math.imul(t ^ (t >>> 15), 1 | t); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
      const small = document.createElement('canvas'); small.width = 135; small.height = 240; const sctx = small.getContext('2d');
      const gr = document.createElement('canvas'); gr.width = gr.height = 192;
      { const g = gr.getContext('2d'), id = g.createImageData(192, 192); for (let k = 0; k < id.data.length; k += 4) { const v = 128 + (rnd(k + 11) - 0.5) * 255; id.data[k] = id.data[k + 1] = id.data[k + 2] = v; id.data[k + 3] = 255; } g.putImageData(id, 0, 0); }
      const grainPat = ctx.createPattern(gr, 'repeat');
      const vig = ctx.createRadialGradient(W / 2, H * 0.48, H * 0.30, W / 2, H * 0.48, H * 0.78);
      vig.addColorStop(0, 'rgba(24,12,40,0)'); vig.addColorStop(1, 'rgba(24,12,40,0.42)');
      const motes = Array.from({ length: 28 }, (_, k) => ({ x: rnd(k * 7 + 1), y: rnd(k * 7 + 2), r: 2.5 + rnd(k * 7 + 3) * 5.5, sp: 0.012 + rnd(k * 7 + 4) * 0.03, ph: rnd(k * 7 + 5) * 6.283, dr: 0.02 + rnd(k * 7 + 6) * 0.05 }));
      const GRADE = { happy: ['255,196,120', 0.34], funny: ['255,190,110', 0.34], curious: ['150,210,230', 0.22], shock: ['90,120,220', 0.34], panic: ['100,90,210', 0.36], scheming: ['150,80,190', 0.32] };
      const NIGHT = { night_city: 1, bedroom: 0.5, sunset_city: 0.35 };
      return { rnd, small, sctx, grainPat, vig, motes, GRADE, NIGHT };
    })();

    const PXPAL = '#be4a2f #d77643 #ead4aa #e4a672 #b86f50 #733e39 #3e2731 #a22633 #e43b44 #f77622 #feae34 #fee761 #63c74d #3e8948 #265c42 #193c3e #124e89 #0099db #2ce8f5 #ffffff #c0cbdc #8b9bb4 #5a6988 #3a4466 #262b44 #181425 #ff0044 #68386c #b55088 #f6757a #e8b796 #c28569'.split(' ').map((h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
    const PXLUT = new Uint8Array(32768).fill(255);
    const pxIdx = (r, g, b) => { const k = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3); let v = PXLUT[k]; if (v !== 255) return v; let bi = 0, bd = 1e9; const rr = (r & 248) + 4, gg = (g & 248) + 4, bb = (b & 248) + 4; for (let i = 0; i < PXPAL.length; i++) { const q = PXPAL[i], dr = q[0] - rr, dg = q[1] - gg, db = q[2] - bb, dd = dr * dr * 0.9 + dg * dg * 1.2 + db * db * 0.8; if (dd < bd) { bd = dd; bi = i; } } return (PXLUT[k] = bi); };
    const PXW = document.createElement('canvas'); PXW.width = 135; PXW.height = 240; const PXWX = PXW.getContext('2d', { willReadFrequently: true });
    const PXU = document.createElement('canvas'); PXU.width = 270; PXU.height = 480; const PXUX = PXU.getContext('2d', { willReadFrequently: true });
    function pxPass(c, cvs, cx2, w, h, outline) {
      c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1;
      cx2.imageSmoothingEnabled = true; cx2.clearRect(0, 0, w, h); cx2.drawImage(cv, 0, 0, w, h);
      const id = cx2.getImageData(0, 0, w, h), d = id.data, ix = new Uint8Array(w * h), lum = new Float32Array(w * h);
      for (let k = 0, n = 0; k < d.length; k += 4, n++) { const i = pxIdx(d[k], d[k + 1], d[k + 2]); ix[n] = i; const q = PXPAL[i]; lum[n] = q[0] * 0.3 + q[1] * 0.59 + q[2] * 0.11; }
      const DK = PXPAL[25];
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const n = y * w + x; let edge = false;
        if (outline) { if (x + 1 < w && lum[n + 1] - lum[n] > 70) edge = true; if (y + 1 < h && lum[n + w] - lum[n] > 70) edge = true; if (x > 0 && lum[n - 1] - lum[n] > 70) edge = true; if (y > 0 && lum[n - w] - lum[n] > 70) edge = true; }
        const q = edge ? DK : PXPAL[ix[n]], k = n * 4; d[k] = q[0]; d[k + 1] = q[1]; d[k + 2] = q[2]; d[k + 3] = 255;
      }
      cx2.putImageData(id, 0, 0); c.imageSmoothingEnabled = false; c.drawImage(cvs, 0, 0, W, H); c.imageSmoothingEnabled = true; c.restore();
    }
    function pixelateWorld(c) { pxPass(c, PXW, PXWX, 135, 240, true); }
    function pixelateUI(c) { pxPass(c, PXU, PXUX, 270, 480, false); }
    function drawStylePost(c, t) { if (!STYLE) return; }
    function drawCinematic(c, sc, t, dur2, idx) { if (!FX_ON) return; }
    function drawDepthBack(c, sc) { if (!DEPTH_ON) return; }
    function drawForeground(c, sc, t) { if (!DEPTH_ON) return; }

    const TWIST_IDX = (() => {
      const ts = scenes.findIndex(sc => String(sc.stage || '').toUpperCase() === 'TWIST'); if (ts >= 0) return ts;
      let k = -1; scenes.forEach((sc, i) => { if (i >= 3 && i <= scenes.length - 2 && sc.transition === 'flash') k = i; }); return k; })();

    for (let i = 1; i < scenes.length - 1; i++) {
      const a = scenes[i - 1].camera_angle || 'medium_shot', b = scenes[i].camera_angle || 'medium_shot', c = scenes[i + 1].camera_angle || 'medium_shot';
      if (a === b && b === c && b !== 'close_up' && !scenes[i].shot && !(scenes[i].panel && scenes[i].panel.type) && !(scenes[i].chat && scenes[i].chat.length) && (!scenes[i].action || scenes[i].action === 'none')) scenes[i].camera_angle = 'close_up';
    }
    scenes.forEach((sc, i) => {
      if (i > 0 && sc.backdrop_theme === scenes[i - 1].backdrop_theme) { sc._g0 = scenes[i - 1]._g0; } else { sc._g0 = Number(sc.start || 0); }
    });
    for (let i = scenes.length - 1; i >= 0; i--) {
      const nx = scenes[i + 1];
      scenes[i]._g1 = (nx && nx.backdrop_theme === scenes[i].backdrop_theme) ? nx._g1 : Number(scenes[i].end || Number(scenes[i].start || 0) + 4);
    }
    const sceneAt = (t) => { let i = scenes.length - 1; while (i > 0 && Number(scenes[i].start) > t) i--; return i; };

    function draw(t) {
      t = clamp(t, 0, dur - 1e-4);
      const i = sceneAt(t), sc = scenes[i];
      const B = resolveBeat(sc, t);
      const P = wordStart(sc, sc.punch_keyword);
      const AP = actionPose(sc, t, P);
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, W, H);

      // ===== Modern 2D Flat: Kamera Zoom-In/Out + Parallax 2.5D =====
      const st0 = Number(sc._g0 ?? sc.start ?? 0);
      const en0 = Number(sc._g1 ?? sc.end ?? st0 + 4);
      const pr = clamp((t - st0) / Math.max(0.5, en0 - st0));
      const dramatic = sc.stage === 'KLIMAKS' || B.cameraAngle === 'close_up' || B.expression === 'shock' || B.expression === 'panic';
      const gi = scenes.findIndex((x) => Number(x.start) === st0);

      let zk = 1.08 + ((dramatic || gi % 2 === 0) ? 0.05 * easeIO(pr) : 0.05 * (1 - easeIO(pr)));

      let focusZoom = 0;
      if (sc.focus_highlight) {
        const t0 = sc.focus_highlight.word ? wordStart(sc, sc.focus_highlight.word) : (st0 + (typeof sc.focus_highlight.at === 'number' ? sc.focus_highlight.at : 0.4));
        const durH = Number(sc.focus_highlight.dur || 1.6);
        const d = t - t0;
        if (d >= 0 && d <= durH) {
          const zIn = easeIO(clamp(d / 0.35));
          const zOut = easeIO(clamp((durH - d) / 0.35));
          focusZoom = Math.min(zIn, zOut) * 0.22;
        }
      }
      zk += focusZoom;

      const em = (!sc.panel || !sc.panel.type) ? emphasisAt(sc, t).e : 0;
      const shakeAmp = (B.expression === 'panic' || B.expression === 'shock') ? 3 + 5 * em : 0;
      const camX = (AP.x - 540) * -0.18 + Math.sin(t * 0.9) * 8 + Math.sin(t * 31) * shakeAmp;
      const camY = Math.cos(t * 1.1) * 4 + Math.cos(t * 27) * shakeAmp;

      // Layer 1: Backdrop (bergerak 0.35x -> terasa jauh)
      ctx.save();
      ctx.translate(540 + camX * 0.35, camY * 0.35);
      ctx.scale(1.06 + (zk - 1.08) * 0.4, 1.06 + (zk - 1.08) * 0.4);
      ctx.translate(-540, 0);
      if (sc._flip) { ctx.translate(540, 0); ctx.scale(-1, 1); ctx.translate(-540, 0); }
      if (sc.bg_mode === 'sunburst') drawSunburst(ctx, sc, t);
      else drawCartoonBackdrop(ctx, W, H, t, sc.backdrop_theme || 'day_city');
      ctx.restore();

      // Layer 2: Dunia utama / Midground (bergerak 1.0x)
      ctx.save();
      ctx.translate(540 + camX, camY);
      ctx.rotate(Math.sin(t * 0.7) * 0.0025);
      ctx.scale(zk, zk);
      ctx.translate(-540, 0);

      if (sc.bg_mode !== 'sunburst') drawDepthBack(ctx, sc);
      if (sc._tint) { ctx.fillStyle = sc._tint; ctx.fillRect(0, 0, W, H); }
      drawBokeh(ctx, t);
      if (AP.door) drawDoor(ctx, AP.door, t);

      const isMain = !sc.actor_role || sc.actor_role === 'main' || sc.actor_role === 'both';
      const EM = emphasisAt(sc, t), HOP = isMain ? hopAt(sc, t) : { yo: 0, sy: 1 };
      const vyA = (actionPose(sc, t + 0.02, P).y - actionPose(sc, Math.max(Number(sc.start || 0), t - 0.02), P).y) / 0.04;
      const syAct = 1 + clamp(-vyA / 1500, -0.07, 0.11);
      const SY = HOP.sy * syAct, SX = 1 / Math.sqrt(SY);
      const sway = isMain ? swayAt(sc, t, P) : 0;

      let poseNow = B.pose || 'idle';
      if (isMain && poseNow === 'idle' && EM.e > 0.35) {
        const ex = B.expression || 'happy';
        poseNow = (ex === 'shock' || ex === 'panic') ? 'hands_up' : ex === 'confused' ? 'shrug' : (ex === 'angry' || ex === 'smug' || ex === 'happy') ? 'point' : 'idle';
      }

      if (sc.shot !== 'visual') {
        ctx.save();
        if (sc.shot === 'character') { ctx.translate(-55, -290); ctx.translate(540, 1290); ctx.scale(0.9, 0.9); ctx.translate(-540, -1290); }
        {
          const lift = clamp(-(HOP.yo + (AP.y - 1090)) / 160, 0, 1.2);
          const drawShadow = (sx, k) => { ctx.save(); ctx.globalAlpha = 0.30 * (1 - 0.55 * k); ctx.fillStyle = '#1B1426'; ctx.beginPath(); ctx.ellipse(sx, 1296, 108 * (1 - 0.35 * k), 20 * (1 - 0.35 * k), 0, 0, Math.PI * 2); ctx.fill(); ctx.restore(); };
          if (sc.actor_role === 'both') { drawShadow(340, lift); drawShadow(750, 0); }
          else if (!sc.actor_role || sc.actor_role === 'main') drawShadow(AP.x, lift);
          else drawShadow(540, 0);
        }
        const pvx = (sc.actor_role === 'both') ? 540 : AP.x;
        ctx.save();
        ctx.translate(pvx, 1290); ctx.scale(isMain ? SX : 1, isMain ? SY : 1); ctx.translate(-pvx, -1290);
        drawChibiCharacter(ctx, {
          x: AP.x, y: AP.y + HOP.yo + Math.sin(t * 2.3) * 1.0, rot: (AP.rot || 0) + Math.sin(t * 1.35) * 0.012 + (isMain ? EM.e * 0.05 * EM.dir : 0), scale: 1.18 + Math.sin(t * 2.3) * 0.004, t, sway,
          sceneIndex: i, sceneStart: Number(sc.start || 0), sceneEnd: Number(sc.end || (Number(sc.start || 0) + 4)),
          prevCameraAngle: i > 0 ? (scenes[i - 1].camera_angle || 'medium_shot') : null,
          cameraAngle: B.cameraAngle || 'medium_shot', cameraMove: sc.camera_move || 'none',
          punchAt: P, shakeAt: P,
          visualEffect: B.visualEffect || 'none', expression: B.expression || 'happy', pose: poseNow,
          actorRole: sc.actor_role || 'main', activeSpeaker: sc.active_speaker || 'main',
          npcCostume: sc.npc_costume || 'warga', npcExpression: B.npcExpression || 'happy', npcPose: B.npcPose || 'idle',
          heldItem: B.heldItem || 'none', words: sc.words || [], focusActor: sc.focus_actor || 'auto', enterFrom: sc.enter_from || 'none',
        });
        ctx.restore();
        ctx.restore();
      }
      if (STYLE === 'pixel') pixelateWorld(ctx);

      const hookOn = i === 0 && sc.hook_text && t < HOOK_DUR && sc.shot !== 'visual';
      if (!hookOn) { if (sc.shot === 'visual') { /* hero digambar di UI */ } else if (sc.panel && sc.panel.type) drawPanel(ctx, sc, t); else drawSceneVisuals(ctx, sc, t); }
      if (!sc.shot && (!Array.isArray(sc.visuals) || sc.visuals.length === 0) && !(Array.isArray(sc.chat) && sc.chat.length) && !(sc.panel && sc.panel.type)) drawLegacyProp(ctx, sc, t);
      drawSceneTransition(ctx, sc.transition || 'cut', t, Number(sc.start || 0), W, H);
      ctx.restore();

      // lapisan UI: kartu hook + highlight + subtitle + progress
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;

      // Layer 3: Foreground (bergerak 1.6x -> terasa paling dekat dengan kamera)
      ctx.save();
      ctx.translate(camX * 1.6, 0);
      drawForeground(ctx, sc, t);
      ctx.restore();

      if (sc.shot === 'visual') drawHero(ctx, sc, t);
      drawFocusHighlight(ctx, sc, t, SAFE_CX, sc.shot === 'visual' ? 780 : 960, sc.focus_highlight?.w || 320, sc.focus_highlight?.h || 320);
      drawFx(ctx, sc, t);
      drawCinematic(ctx, sc, t, dur, i);
      drawStylePost(ctx, t);
      if (i === 0) drawHookCard(ctx, sc, t);
      if (i > 0 && !hasHeadline(sc)) drawTimePill(ctx, sc, t, sc._timeLabel);
      if (hasHeadline(sc)) drawHeadline(ctx, sc, t, i === 0 && sc.shot !== 'visual');
      if (i === TWIST_IDX) drawTwistStamp(ctx, sc, t);
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
      drawBigSubtitle(ctx, sc.words || [], t, W, 1275);
      drawShareCue(ctx, t, dur);
      if (STYLE === 'pixel') pixelateUI(ctx);
      drawProgressBar(ctx, t, dur, W, H);
    }

    OP.script = script;
    OP.duration = () => dur;
    OP.draw = draw;
    OP.debug = () => scenes.map((sc, i) => ({ i, theme: sc.backdrop_theme, transition: sc.transition || 'cut', icons: (sc.visuals || []).map((v) => v.icon) }));
    OP.frame = (t, q = 0.92) => { draw(t); return cv.toDataURL('image/jpeg', q); };
    OP.shots = () => scenes.map((s, i) => ({ id: s.id || `shot_${i + 1}`, at: +Number(s.start).toFixed(3), end: +Number(s.end).toFixed(3), note: s.visual_plan || '' }));
    OP.captions = () => scenes.map((s) => ({ s: +Number(s.start).toFixed(3), e: +Number(s.end).toFixed(3), text: String(s.narration || '') }));
    OP.cues = () => {
      const out = [];
      scenes.forEach((s, i) => {
        const st = Number(s.start || 0);
        if (i === 0 && s.hook_text) out.push({ t: 0.05, type: 'slam', gain: 0.7 });
        if (s.action === 'walk_right' || s.action === 'walk_left' || s.action === 'door_pass') out.push({ t: +(st + 0.1).toFixed(3), type: 'whoosh', gain: 0.4 });
        if (s.action === 'run_right' || s.action === 'run_left') out.push({ t: +(st + 0.05).toFixed(3), type: 'zip', gain: 0.5 });
        if (s.action === 'fall') { const j = wordStart(s, s.punch_keyword); const ft = j >= 0 ? j + 0.4 : st + (Number(s.end || st + 4) - st) * 0.7; out.push({ t: +ft.toFixed(3), type: 'thud', gain: 0.75 }); }
        if (Array.isArray(s.chat)) s.chat.forEach((m, mi) => { if (m && m.from !== 'me') out.push({ t: +(st + 0.15 + mi * 0.5).toFixed(3), type: 'pop', gain: 0.35 }); });
        (s.visuals || []).forEach((v) => { if (v && v.anim === 'slam') out.push({ t: +(st + 0.3).toFixed(3), type: 'slam', gain: 0.5 }); });
        if (s.action === 'jump_scare') { const j = wordStart(s, s.punch_keyword); if (j >= 0) out.push({ t: +j.toFixed(3), type: 'boing', gain: 0.65 }); }
        if (s.panel && s.panel.type) { const pt = panelStart(s); out.push({ t: +pt.toFixed(3), type: 'pop', gain: 0.5 }); if (s.panel.type === 'struk' && s.panel.total) out.push({ t: +(pt + strukTiming(s).doneAt).toFixed(3), type: 'ding', gain: 0.6 }); }
        if (i === TWIST_IDX) out.push({ t: +(st + 0.2).toFixed(3), type: 'stamp', gain: 0.8 });
        if (i > 0 && s.transition && s.transition !== 'cut') out.push({ t: +(st + 0.02).toFixed(3), type: s.transition === 'flash' ? 'sparkle' : 'whoosh', gain: 0.55 });
        const type = CUE_MAP[String(s.sfx_cue || 'none').toLowerCase()];
        if (type) {
          let at = wordStart(s, s.punch_keyword);
          if (at < 0) at = wordStart(s, s.trigger_keyword);
          if (at < 0) at = st + 0.3;
          out.push({ t: +at.toFixed(3), type, gain: 0.7 });
        }
        (s.visuals || []).forEach((v) => {
          const a = v.word ? wordStart(s, v.word) : (typeof v.at === 'number' ? st + v.at * (Number(s.end) - st) : -1);
          if (a >= 0) out.push({ t: +a.toFixed(3), type: 'pop', gain: 0.45 });
        });
      });
      return out.sort((a, b) => a.t - b.t);
    };
    const hexes = new Set(); scenes.forEach((sc0) => (Array.isArray(sc0.hero) ? sc0.hero : []).forEach((h0) => { if (h0 && h0.emoji_hex) { hexes.add(h0.emoji_hex); if (h0.emoji_data) EMOJI_DATA[h0.emoji_hex] = h0.emoji_data; } }));
    await Promise.all([...hexes].map(loadEmoji));
    console.log('[emoji] dimuat:', [...hexes].filter((x) => EMOJI_IMG[x]).length, 'dari', hexes.size);
    OP.ready = true;

    const q = new URLSearchParams(location.search);
    if (!q.has('capture') && q.has('t')) draw(+q.get('t'));
  } catch (e) { OP.bootError = String((e && e.stack) || e); console.error(e); }
})();
