// scripts/chibi_main.js  (v4.3)
// Pengganti src/main.js untuk gaya 'tall-tale': merender video 2D Si Chibi SECARA DETERMINISTIK
// langsung dari script.json + cartoon_kit.js. Tidak ada kode buatan LLM, tidak ada three.js,
// tidak ada caption ganda. Kontrak OP sama dengan main.js asli sehingga tools/capture.mjs jalan apa adanya.

const W = 1080, H = 1920;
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
    // jalan dari kiri, berhenti sebentar di depan pintu, lalu lanjut ke kanan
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

// Kartu HOOK di 2,3 detik pertama: pertanyaan besar + ikon besar, menimpa adegan pertama.
const HOOK_DUR = 1.9;
function drawHookCard(ctx, sc, t) {
  const text = String(sc.hook_text || '').replace(/[*_`#]/g, '').trim().toUpperCase().slice(0, 40);
  if (!text || t >= HOOK_DUR) return;
  const p = 0.55 + 0.45 * clamp(t / 0.2), fadeOut = clamp((HOOK_DUR - t) / 0.3);
  ctx.save();
  ctx.globalAlpha = 0.28 * fadeOut; ctx.fillStyle = '#1B1426'; ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = fadeOut;
  const icon = (typeof ICON_NAMES !== 'undefined' && ICON_NAMES.includes(sc.hook_icon)) ? sc.hook_icon : 'question';
  const pulse = 1 + Math.sin(t * 7) * 0.03;
  ctx.beginPath(); ctx.arc(540, 450, 215 * Math.max(0.2, Math.min(1.05, p)) * pulse, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF'; ctx.fill(); ctx.lineWidth = 12; ctx.strokeStyle = '#1B1426'; ctx.stroke();
  // label kecil di atas kartu (hierarki: label -> ikon -> judul)
  { const kt = 'CERITA SI CHIBI  \u00B7  POV'; ctx.font = '900 34px "Arial Black", Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const kw = ctx.measureText(kt).width + 56; rr(ctx, 540 - kw / 2, 150, kw, 62, 31); ctx.fillStyle = '#1B1426'; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = '#FFC83D'; ctx.stroke(); ctx.fillStyle = '#FFC83D'; ctx.fillText(kt, 540, 182); }
  // cincin getar yang melebar agar mata langsung tertarik di detik pertama
  for (let k = 0; k < 2; k++) {
    const ph = ((t * 1.6 + k * 0.5) % 1), rad = 215 + ph * 130;
    ctx.save(); ctx.globalAlpha = fadeOut * (1 - ph) * 0.6; ctx.lineWidth = 10; ctx.strokeStyle = '#FFC83D';
    ctx.beginPath(); ctx.arc(540, 450, rad, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  }
  drawIconAnim(ctx, icon, 540, 450, 320 * pulse, 'pop', t, p, { shadow: false });
  // teks: dibungkus maksimal 2 baris, font menyesuaikan lebar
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

// stempel "PLOT TWIST!" di adegan twist (adegan pertama dengan transisi flash, setelah adegan 3)
const STAMP_DUR = 1.15;
function drawTwistStamp(ctx, sc, t) {
  const st = Number(sc.start || 0) + 0.15, d = t - st;
  if (d < 0 || d > STAMP_DUR) return;
  const pop = d < 0.22 ? 1.35 - 0.35 * (d / 0.22) + Math.sin(d / 0.22 * Math.PI) * 0.18 : 1;
  const fade = clamp((STAMP_DUR - d) / 0.25);
  const text = 'PLOT TWIST!';
  ctx.save();
  ctx.globalAlpha = fade; ctx.translate(540, 285); ctx.rotate(-0.1); ctx.scale(pop, pop);
  ctx.font = '900 92px "Arial Black", Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + 90, h = 150;
  ctx.fillStyle = 'rgba(27,20,38,0.35)'; rr(ctx, -w / 2 + 10, -h / 2 + 12, w, h, 26); ctx.fill();
  rr(ctx, -w / 2, -h / 2, w, h, 26); ctx.fillStyle = '#E53935'; ctx.fill(); ctx.lineWidth = 10; ctx.strokeStyle = '#1B1426'; ctx.stroke();
  rr(ctx, -w / 2 + 14, -h / 2 + 14, w - 28, h - 28, 16); ctx.lineWidth = 4; ctx.strokeStyle = '#FFFFFF'; ctx.stroke();
  ctx.fillStyle = '#FFFFFF'; ctx.fillText(text, 0, 4);
  ctx.restore();
}

// partikel bokeh melayang pelan di latar (membuat latar tidak terasa mati)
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

// pil waktu otomatis dari kata di narasi ("kemarin", "jam 4 sore", dst.), tampil 2,2 detik di awal adegan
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

// ajakan relate di 1,8 detik terakhir agar penonton tergerak membagikan / menandai teman
const SHARE_DUR = 1.8;
function drawShareCue(ctx, t, dur) {
  const d = t - (dur - SHARE_DUR);
  if (d < 0) return;
  const p = clamp(d / 0.3), text = 'TAG TEMEN LU YANG KAYAK GINI';
  ctx.save();
  ctx.globalAlpha = p; ctx.font = '900 44px "Arial Black", Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + 70, h = 88, y = 1700 + (1 - p) * 40;
  rr(ctx, 540 - w / 2, y - h / 2, w, h, 44); ctx.fillStyle = '#FFC83D'; ctx.fill(); ctx.lineWidth = 7; ctx.strokeStyle = '#1B1426'; ctx.stroke();
  ctx.fillStyle = '#1B1426'; ctx.fillText(text, 540, y + 2);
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


    // ---- variasi otomatis: backdrop tidak boleh sama 3x berturut-turut, ikon tidak boleh diulang ----
    const GROUPS = [
      ['bedroom', 'cafe_room', 'office_room', 'classroom', 'restaurant_room', 'mall', 'bathroom', 'angkot_inside'],
      ['street_road', 'day_city', 'sunset_city', 'night_city', 'teras_kos', 'parking_lot', 'campus'],
      ['spotlight_stage'],
    ];
    const groupOf = (th) => GROUPS.find((g) => g.includes(th)) || GROUPS[0];
    const usedIcons = {}, lastSeen = {};
    // ikon yang maknanya sama dianggap satu (phone ~ notif ~ chat, dst.)
    const ALIAS = { notif: 'phone', chat: 'phone', mail: 'phone', laptop: 'phone', hourglass: 'clock', calendar: 'clock',
      coin: 'money', wallet: 'money', cart: 'money', receipt: 'money', fire: 'bolt', bomb: 'bolt',
      sad: 'sadface', broken_heart: 'sadface', thumbs_down: 'sadface', shock: 'shockface', exclaim: 'shockface',
      car: 'vehicle', bus: 'vehicle', motor: 'vehicle', traffic: 'vehicle', shower: 'water', cloud_rain: 'water', es_teh: 'drink', coffee: 'drink' };
    const canon = (n) => ALIAS[n] || n;
    // caption teknis yang bocor dari prompt tidak boleh tampil
    const BADCAP = /sfx|audio|visual|scene|prompt|storyboard|\bcue\b/i;
    let run = 0;
    scenes.forEach((sc, i) => {
      // backdrop
      let th = sc.backdrop_theme || 'day_city';
      const p1 = i > 0 ? scenes[i - 1].backdrop_theme : null, p2 = i > 1 ? scenes[i - 2].backdrop_theme : null;
      if (i > 1 && th === p1 && th === p2) {
        const cands = groupOf(th).filter((x) => x !== th && x !== p1 && x !== p2);
        const pool = cands.length ? cands : GROUPS.flat().filter((x) => x !== th && x !== 'spotlight_stage');
        th = pool[i % pool.length];
        sc.backdrop_theme = th;
        if (!sc.transition || sc.transition === 'cut') sc.transition = 'whip';
      }
      if (sc.action === 'door_pass' && (sc.backdrop_theme === 'door')) sc.backdrop_theme = 'street_road';
      // latar yang sama berturut-turut: selang-seling cermin kiri-kanan + warna cahaya berbeda agar tidak terasa monoton
      run = (i > 0 && sc.backdrop_theme === scenes[i - 1].backdrop_theme) ? run + 1 : 0;
      // hanya latar tanpa tulisan yang boleh dicerminkan (supaya teks seperti MENU KOPI tidak terbalik)
      const CANFLIP = ['bedroom', 'street_road', 'day_city', 'sunset_city', 'night_city', 'bathroom'];
      sc._flip = run % 2 === 1 && CANFLIP.includes(sc.backdrop_theme);
      sc._tint = run === 0 ? null : ['rgba(255,170,80,0.10)', 'rgba(90,120,255,0.10)', 'rgba(255,120,160,0.09)'][(run - 1) % 3];
      sc._timeLabel = i > 0 ? timeLabelFor(sc) : '';
      // ikon
      if (!Array.isArray(sc.visuals)) sc.visuals = [];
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

    const TWIST_IDX = (() => { // adegan flash paling akhir sebelum ending = twist sebenarnya
      let k = -1; scenes.forEach((sc, i) => { if (i >= 3 && i <= scenes.length - 2 && sc.transition === 'flash') k = i; }); return k; })();
    const sceneAt = (t) => { let i = scenes.length - 1; while (i > 0 && Number(scenes[i].start) > t) i--; return i; };

    function draw(t) {
      t = clamp(t, 0, dur - 1e-4);
      const i = sceneAt(t), sc = scenes[i];
      const B = resolveBeat(sc, t);
      const P = wordStart(sc, sc.punch_keyword);
      const AP = actionPose(sc, t, P);
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, W, H);

      // dunia (latar + karakter + visual) diperbesar 12% dari tepi atas agar karakter lebih besar dan lantai kosong berkurang
      ctx.save();
      ctx.translate(540, 0); ctx.scale(1.12, 1.12); ctx.translate(-540, 0);
      ctx.save();
      if (sc._flip) { ctx.translate(540, 0); ctx.scale(-1, 1); ctx.translate(-540, 0); }
      drawCartoonBackdrop(ctx, W, H, t, sc.backdrop_theme || 'day_city');
      ctx.restore();
      if (sc._tint) { ctx.fillStyle = sc._tint; ctx.fillRect(0, 0, W, H); }
      drawBokeh(ctx, t);
      if (AP.door) drawDoor(ctx, AP.door, t);
      drawChibiCharacter(ctx, {
        x: AP.x, y: AP.y, rot: AP.rot || 0, scale: 1.18, t,
        sceneIndex: i, sceneStart: Number(sc.start || 0), sceneEnd: Number(sc.end || (Number(sc.start || 0) + 4)),
        prevCameraAngle: i > 0 ? (scenes[i - 1].camera_angle || 'medium_shot') : null,
        cameraAngle: B.cameraAngle || 'medium_shot', cameraMove: sc.camera_move || 'none',
        punchAt: P, shakeAt: P,
        visualEffect: B.visualEffect || 'none', expression: B.expression || 'happy', pose: B.pose || 'idle',
        actorRole: sc.actor_role || 'main', activeSpeaker: sc.active_speaker || 'main',
        npcCostume: sc.npc_costume || 'warga', npcExpression: B.npcExpression || 'happy', npcPose: B.npcPose || 'idle',
        heldItem: B.heldItem || 'none', words: sc.words || [], focusActor: sc.focus_actor || 'auto', enterFrom: sc.enter_from || 'none',
      });
      // selama kartu hook tampil, visual adegan 1 disembunyikan agar layar tidak menumpuk
      const hookOn = i === 0 && sc.hook_text && t < HOOK_DUR;
      if (!hookOn) drawSceneVisuals(ctx, sc, t);
      if ((!Array.isArray(sc.visuals) || sc.visuals.length === 0) && !(Array.isArray(sc.chat) && sc.chat.length)) drawLegacyProp(ctx, sc, t);
      drawSceneTransition(ctx, sc.transition || 'cut', t, Number(sc.start || 0), W, H);
      ctx.restore();

      // lapisan UI: kartu hook + subtitle + progress (tidak ikut diperbesar)
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
      if (i === 0) drawHookCard(ctx, sc, t);
      if (i > 0) drawTimePill(ctx, sc, t, sc._timeLabel);
      if (i === TWIST_IDX) drawTwistStamp(ctx, sc, t);
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
      drawTornPaperSubtitle(ctx, sc.words || [], t, W, 1560);
      drawShareCue(ctx, t, dur);
      drawProgressBar(ctx, t, dur, W, H);

      // tanpa fade hitam di awal/akhir: video lebih enak di-loop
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
    OP.ready = true;

    const q = new URLSearchParams(location.search);
    if (!q.has('capture') && q.has('t')) draw(+q.get('t'));
  } catch (e) { OP.bootError = String((e && e.stack) || e); console.error(e); }
})();
