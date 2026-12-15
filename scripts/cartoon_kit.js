// scripts/cartoon_kit.js
// 2D Chibi Flat-Vector Cartoon Engine v4.1 (beats, camera_move, punch, transisi)
// Dynamic Camera & Shake, Word-Beat Triggers, 4 Parametric Visual Generators, Eye-Blink & Lip-Sync

(function () {
  const INK = '#1B1426';

  const NPC_PRESETS = {
    parkir: { suitColor: '#FF6D00', shirtColor: '#1565C0', tieColor: '#EEFF41', hat: 'cap', hatColor: '#1B1426', mustache: false, glasses: false, vestStripe: true },
    kasir: { suitColor: '#0277BD', shirtColor: '#FFF59D', tieColor: '#E53935', hat: 'visor', hatColor: '#01579B', mustache: false, glasses: false, vestStripe: false },
    satpam: { suitColor: '#1A237E', shirtColor: '#E8EAF6', tieColor: '#FFD54F', hat: 'cap', hatColor: '#1A237E', mustache: true, glasses: false, vestStripe: false },
    bos: { suitColor: '#311B92', shirtColor: '#FFFFFF', tieColor: '#FFB300', hat: 'none', hatColor: '#212121', mustache: true, glasses: true, vestStripe: false },
    teman: { suitColor: '#00897B', shirtColor: '#E0F2F1', tieColor: '#00695C', hat: 'none', hatColor: '#263238', mustache: false, glasses: false, vestStripe: false },
    pelayan: { suitColor: '#5D4037', shirtColor: '#FFFFFF', tieColor: '#FFCA28', hat: 'visor', hatColor: '#4E342E', mustache: false, glasses: false, vestStripe: false },
    kurir: { suitColor: '#2E7D32', shirtColor: '#C8E6C9', tieColor: '#EEFF41', hat: 'cap', hatColor: '#1B5E20', mustache: false, glasses: false, vestStripe: true },
    dokter: { suitColor: '#ECEFF1', shirtColor: '#80DEEA', tieColor: '#00838F', hat: 'none', hatColor: '#263238', mustache: false, glasses: true, vestStripe: false },
    teller: { suitColor: '#1565C0', shirtColor: '#FFFFFF', tieColor: '#FFD54F', hat: 'none', hatColor: '#263238', mustache: false, glasses: false, vestStripe: false },
    ibu_kos: { suitColor: '#8E24AA', shirtColor: '#F3E5F5', tieColor: '#CE93D8', hat: 'hijab', hatColor: '#6A1B9A', mustache: false, glasses: true, vestStripe: false },
    montir: { suitColor: '#37474F', shirtColor: '#B0BEC5', tieColor: '#FF6F00', hat: 'cap', hatColor: '#263238', mustache: true, glasses: false, vestStripe: true },
    barber: { suitColor: '#212121', shirtColor: '#FFFFFF', tieColor: '#D32F2F', hat: 'none', hatColor: '#111111', mustache: true, glasses: false, vestStripe: false },
    dosen: { suitColor: '#6D4C41', shirtColor: '#FFE0B2', tieColor: '#4E342E', hat: 'none', hatColor: '#263238', mustache: true, glasses: true, vestStripe: false },
    warga: { suitColor: '#5C6BC0', shirtColor: '#FFFFFF', tieColor: '#3949AB', hat: 'none', hatColor: '#263238', mustache: false, glasses: false, vestStripe: false },
  };

  function roundRectPath(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  function isCurrentlySpeaking(words, t, fallbackBool = false) {
    if (Array.isArray(words) && words.length > 0) {
      for (let i = 0; i < words.length; i++) {
        const st = Number(words[i].start ?? -1);
        const en = Number(words[i].end ?? -1);
        if (st >= 0 && en >= st && t >= st - 0.02 && t <= en + 0.02) {
          return true;
        }
      }
      return false;
    }
    return Boolean(fallbackBool);
  }

  // Helper permanen: memicu animasi/zoom tepat di milidetik kata kunci diucapkan
  function getWordTriggerProgress(words = [], keywords = [], currentTime = 0, animDuration = 0.35) {
    if (!Array.isArray(words) || words.length === 0) return 0;
    const kwList = Array.isArray(keywords)
      ? keywords.map((k) => String(k).toLowerCase())
      : [String(keywords).toLowerCase()];

    for (let i = 0; i < words.length; i++) {
      const w = String(words[i].word || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const st = Number(words[i].start ?? -1);
      if (st >= 0 && kwList.some((kw) => kw && w.includes(kw))) {
        if (currentTime < st) return 0;
        return Math.min(1, (currentTime - st) / Math.max(0.1, animDuration));
      }
    }
    return 0;
  }

  function getTargetCameraTransform(cameraAngle, baseScale, baseY) {
    if (cameraAngle === 'wide_shot') {
      return { scale: baseScale * 0.84, y: baseY + 18, rot: 0 };
    }
    if (cameraAngle === 'close_up') {
      return { scale: baseScale * 1.44, y: baseY + 165, rot: 0 };
    }
    if (cameraAngle === 'dutch_tilt') {
      return { scale: baseScale * 1.18, y: baseY + 38, rot: -0.075 };
    }
    return { scale: baseScale, y: baseY, rot: 0 };
  }

  // v4.1: kamera stateless (aman saat capture seek/re-render) + camera_move + punch
  function getSmoothedCamera(sceneIndex, sceneStart, t, cameraAngle, baseScale, baseY, prevAngle) {
    const target = getTargetCameraTransform(cameraAngle, baseScale, baseY);
    let from = null;
    if (prevAngle) {
      from = getTargetCameraTransform(prevAngle, baseScale, baseY);
    } else if (typeof window !== 'undefined') {
      // fallback kompatibel untuk shots.js lama yang belum mengirim prevAngle
      if (!window.__chibiCamTracker) window.__chibiCamTracker = { activeIdx: sceneIndex, from: target, current: target };
      const tr = window.__chibiCamTracker;
      if (tr.activeIdx !== sceneIndex) { tr.from = { ...tr.current }; tr.activeIdx = sceneIndex; }
      from = tr.from;
    } else {
      return target;
    }
    const elapsed = Math.max(0, t - Number(sceneStart || 0));
    const p = Math.min(1, elapsed / 0.32);
    const ease = 1 - Math.pow(1 - p, 3);
    const out = {
      scale: from.scale + (target.scale - from.scale) * ease,
      y: from.y + (target.y - from.y) * ease,
      rot: from.rot + (target.rot - from.rot) * ease,
    };
    if (!prevAngle && typeof window !== 'undefined') window.__chibiCamTracker.current = out;
    return out;
  }

  // Gerak kamera sepanjang adegan: none | push_in | pull_out | drift_left | drift_right
  function getCameraMove(move, progress) {
    const p = Math.max(0, Math.min(1, progress));
    const e = p * p * (3 - 2 * p);
    if (move === 'push_in') return { scaleMul: 1 + 0.09 * e, dx: 0 };
    if (move === 'pull_out') return { scaleMul: 1.09 - 0.09 * e, dx: 0 };
    if (move === 'drift_left') return { scaleMul: 1.04, dx: 34 - 68 * e };
    if (move === 'drift_right') return { scaleMul: 1.04, dx: -34 + 68 * e };
    return { scaleMul: 1, dx: 0 };
  }

  // Punch-in singkat tepat saat kata kunci/beat (meluruh ~0.28 dtk)
  function getPunch(t, at, strength = 0.12) {
    if (at == null || at < 0 || t < at) return 1;
    const d = (t - at) / 0.28;
    if (d >= 1) return 1;
    return 1 + strength * Math.pow(1 - d, 2);
  }

  // Beat: ganti ekspresi/pose/efek di tengah adegan.
  // beat = { at: 0..1 (fraksi adegan) ATAU word: "kata", expression, pose, visual_effect, camera_angle, held_item }
  function resolveBeat(scene, t) {
    const base = {
      expression: scene.expression, pose: scene.pose, visualEffect: scene.visual_effect,
      cameraAngle: scene.camera_angle, heldItem: scene.held_item,
      npcExpression: scene.npc_expression, npcPose: scene.npc_pose,
      beatStart: Number(scene.start || 0), beatIndex: -1,
    };
    const beats = Array.isArray(scene.beats) ? scene.beats : [];
    const st = Number(scene.start || 0);
    const en = Number(scene.end != null ? scene.end : st + 4);
    const words = Array.isArray(scene.words) ? scene.words : [];
    beats.forEach((b, i) => {
      let at = null;
      if (b.word) {
        const kw = String(b.word).toLowerCase().replace(/[^a-z0-9]/g, '');
        const w = words.find((x) => kw && String(x.word || '').toLowerCase().replace(/[^a-z0-9]/g, '').includes(kw));
        if (w && Number(w.start) >= 0) at = Number(w.start);
      }
      if (at == null && typeof b.at === 'number') at = st + b.at * (en - st);
      if (at == null || t < at - 0.001) return;
      if (b.expression) base.expression = b.expression;
      if (b.pose) base.pose = b.pose;
      if (b.visual_effect) base.visualEffect = b.visual_effect;
      if (b.camera_angle) base.cameraAngle = b.camera_angle;
      if (b.held_item) base.heldItem = b.held_item;
      if (b.npc_expression) base.npcExpression = b.npc_expression;
      if (b.npc_pose) base.npcPose = b.npc_pose;
      base.beatStart = at;
      base.beatIndex = i;
    });
    return base;
  }

  // Transisi antar adegan, gambar SETELAH semua elemen (sebelum subtitle). kind: cut | flash | whip | dip
  function drawSceneTransition(ctx, kind, t, sceneStart, W = 1080, H = 1920) {
    const e = t - Number(sceneStart || 0);
    if (kind === 'flash' && e < 0.22) {
      ctx.save(); ctx.globalAlpha = 0.85 * (1 - e / 0.22); ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, W, H); ctx.restore();
    } else if (kind === 'dip' && e < 0.3) {
      ctx.save(); ctx.globalAlpha = 1 - e / 0.3; ctx.fillStyle = '#1B1426'; ctx.fillRect(0, 0, W, H); ctx.restore();
    } else if (kind === 'whip' && e < 0.2) {
      const k = 1 - e / 0.2;
      ctx.save(); ctx.globalAlpha = 0.55 * k; ctx.fillStyle = '#1B1426';
      for (let i = 0; i < 7; i++) { ctx.fillRect(0, (i * H) / 7 + (i % 2) * 30, W * k, H / 14); }
      ctx.restore();
    }
  }

  function drawSparkle(ctx, x, y, size = 14, color = '#FFF59D') {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = color;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const r = i % 2 === 0 ? size : size * 0.28;
      const a = (i * Math.PI) / 4;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawSteamWisp(ctx, x, y, t = 0) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    for (let i = 0; i < 2; i++) {
      const phase = (t * 0.8 + i * 0.5) % 1;
      const sy = y - phase * 42;
      const sx = x + (i === 0 ? -8 : 8) + Math.sin(t * 4 + i * 2) * 5;
      ctx.globalAlpha = Math.sin(phase * Math.PI) * 0.8;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(sx - 6, sy - 10, sx + 4, sy - 20);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawCloud(ctx, x, y, scale = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(-36, 8, 24, Math.PI * 0.5, Math.PI * 1.5);
    ctx.arc(-8, -10, 30, Math.PI * 1.0, Math.PI * 1.95);
    ctx.arc(28, -4, 24, Math.PI * 1.2, Math.PI * 0.45);
    ctx.lineTo(-36, 32);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawTree(ctx, x, y, scale = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = '#6D4C41';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    roundRectPath(ctx, -12, -45, 24, 55, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#4CAF50';
    ctx.beginPath();
    ctx.arc(0, -82, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawPottedPlant(ctx, x, y, scale = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;

    const leaves = [
      { cx: -28, cy: -115, rx: 18, ry: 38, rot: -0.45, color: '#43A047' },
      { cx: 28, cy: -115, rx: 18, ry: 38, rot: 0.45, color: '#43A047' },
      { cx: -14, cy: -138, rx: 17, ry: 44, rot: -0.18, color: '#66BB6A' },
      { cx: 14, cy: -138, rx: 17, ry: 44, rot: 0.18, color: '#66BB6A' },
      { cx: 0, cy: -148, rx: 18, ry: 46, rot: 0, color: '#2E7D32' },
    ];
    leaves.forEach((lf) => {
      ctx.save();
      ctx.translate(lf.cx, lf.cy);
      ctx.rotate(lf.rot);
      ctx.fillStyle = lf.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, lf.rx, lf.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    });

    ctx.fillStyle = '#D84315';
    ctx.beginPath();
    ctx.moveTo(-42, -78);
    ctx.lineTo(42, -78);
    ctx.lineTo(30, 0);
    ctx.lineTo(-30, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#BF360C';
    roundRectPath(ctx, -48, -92, 96, 18, 6);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawStreetLamp(ctx, x, y) {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.5;

    ctx.fillStyle = '#37474F';
    roundRectPath(ctx, -14, -18, 28, 18, 5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#455A64';
    ctx.fillRect(-6, -440, 12, 422);
    ctx.strokeRect(-6, -440, 12, 422);

    ctx.beginPath();
    ctx.moveTo(0, -440);
    ctx.quadraticCurveTo(0, -475, 42, -475);
    ctx.stroke();

    ctx.fillStyle = '#FFF59D';
    roundRectPath(ctx, 26, -472, 36, 20, 8);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawParkBench(ctx, x, y) {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.5;

    ctx.fillStyle = '#37474F';
    ctx.fillRect(-130, -90, 14, 90);
    ctx.strokeRect(-130, -90, 14, 90);
    ctx.fillRect(116, -90, 14, 90);
    ctx.strokeRect(116, -90, 14, 90);

    ctx.fillStyle = '#8D6E63';
    roundRectPath(ctx, -145, -96, 290, 20, 6);
    ctx.fill();
    ctx.stroke();
    roundRectPath(ctx, -145, -66, 290, 20, 6);
    ctx.fill();
    ctx.stroke();
    roundRectPath(ctx, -152, -36, 304, 18, 6);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawParkedScooter(ctx, x, y, bodyColor = '#E53935') {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.5;

    [-68, 68].forEach((wx) => {
      ctx.fillStyle = '#263238';
      ctx.beginPath();
      ctx.arc(wx, -34, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#CFD8DC';
      ctx.beginPath();
      ctx.arc(wx, -34, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });

    ctx.fillStyle = bodyColor;
    roundRectPath(ctx, -82, -104, 148, 56, 24);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#212121';
    roundRectPath(ctx, -68, -120, 96, 22, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = bodyColor;
    roundRectPath(ctx, 42, -162, 24, 72, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFF59D';
    ctx.beginPath();
    ctx.arc(70, -142, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawAnimatedWallClock(ctx, clockX, clockY, t = 0) {
    ctx.save();
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(clockX, clockY, 56, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.lineWidth = 4;
    for (let m = 0; m < 4; m++) {
      const a = (m * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(clockX + Math.cos(a) * 38, clockY + Math.sin(a) * 38);
      ctx.lineTo(clockX + Math.cos(a) * 47, clockY + Math.sin(a) * 47);
      ctx.stroke();
    }
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(clockX, clockY);
    ctx.lineTo(clockX - 24, clockY + 14);
    ctx.moveTo(clockX, clockY);
    ctx.lineTo(clockX - 14, clockY - 34);
    ctx.stroke();

    const secAngle = (t * Math.PI) / 30 - Math.PI / 2;
    ctx.strokeStyle = '#E53935';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(clockX, clockY);
    ctx.lineTo(clockX + Math.cos(secAngle) * 42, clockY + Math.sin(secAngle) * 42);
    ctx.stroke();

    ctx.fillStyle = '#E53935';
    ctx.beginPath();
    ctx.arc(clockX, clockY, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawCartoonBackdrop(ctx, W, H, t = 0, theme = 'day_city') {
    ctx.save();

    if (theme === 'spotlight_stage') {
      const grad = ctx.createRadialGradient(W * 0.5, H * 0.42, 60, W * 0.5, H * 0.5, H * 0.78);
      grad.addColorStop(0, '#5C4938');
      grad.addColorStop(0.55, '#2A2226');
      grad.addColorStop(1, '#120F17');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      const sway = Math.sin(t * 2) * 35;
      ctx.fillStyle = 'rgba(255, 241, 118, 0.14)';
      ctx.beginPath();
      ctx.moveTo(420, 0);
      ctx.lineTo(660, 0);
      ctx.lineTo(920 + sway, 1320);
      ctx.lineTo(160 + sway, 1320);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = INK;
      ctx.lineWidth = 5;
      ctx.fillStyle = '#8E0000';
      roundRectPath(ctx, -20, -10, 185, 1335, 16);
      ctx.fill();
      ctx.stroke();
      roundRectPath(ctx, W - 165, -10, 185, 1335, 16);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#B71C1C';
      ctx.fillRect(-10, -10, W + 20, 115);
      ctx.strokeRect(-10, -10, W + 20, 115);

      ctx.fillStyle = '#37474F';
      ctx.fillRect(215, 920, 12, 400);
      ctx.strokeRect(215, 920, 12, 400);
      roundRectPath(ctx, 180, 1308, 82, 16, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#B0BEC5';
      roundRectPath(ctx, 206, 882, 30, 44, 14);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#5D4037';
      ctx.fillRect(-5, 1320, W + 10, H - 1320 + 10);
      ctx.strokeRect(-5, 1320, W + 10, 26);

      ctx.restore();
      return;
    }

    if (theme === 'minimarket_exterior') {
      const sky = ctx.createLinearGradient(0, 0, 0, H * 0.65);
      sky.addColorStop(0, '#5AA9F7');
      sky.addColorStop(1, '#CBE6FF');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);

      const drift = (t * 16) % (W + 300);
      drawCloud(ctx, ((200 + drift) % (W + 240)) - 120, 210, 1.05);
      drawCloud(ctx, ((740 + drift * 0.7) % (W + 240)) - 120, 165, 0.85);

      ctx.fillStyle = '#F5F7FA';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5;
      roundRectPath(ctx, 70, 480, 940, 840, 18);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#E53935';
      ctx.fillRect(70, 480, 940, 56);
      ctx.strokeRect(70, 480, 940, 56);
      ctx.fillStyle = '#0288D1';
      ctx.fillRect(70, 536, 940, 46);
      ctx.strokeRect(70, 536, 940, 46);
      ctx.fillStyle = '#FDD835';
      ctx.fillRect(70, 582, 940, 24);
      ctx.strokeRect(70, 582, 940, 24);

      ctx.fillStyle = '#FFFFFF';
      roundRectPath(ctx, 290, 492, 500, 74, 14);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#01579B';
      ctx.font = '900 40px "Arial Black", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('MINIMARKET 24J', 540, 530);

      ctx.fillStyle = '#B3E5FC';
      roundRectPath(ctx, 360, 720, 360, 595, 10);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(540, 720);
      ctx.lineTo(540, 1315);
      ctx.stroke();

      [120, 770].forEach((wx) => {
        ctx.fillStyle = '#E1F5FE';
        roundRectPath(ctx, wx, 740, 190, 360, 10);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FF8A65';
        ctx.fillRect(wx + 24, 830, 142, 24);
        ctx.fillStyle = '#81C784';
        ctx.fillRect(wx + 24, 930, 142, 24);
      });

      ctx.fillStyle = '#FFD54F';
      roundRectPath(ctx, 95, 1125, 115, 190, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#D32F2F';
      ctx.font = '900 22px "Arial Black", sans-serif';
      ctx.fillText('PROMO', 152, 1185);
      ctx.fillText('HEMAT', 152, 1218);

      drawParkedScooter(ctx, 885, 1315, '#E53935');

      ctx.fillStyle = '#B0BEC5';
      ctx.fillRect(-5, 1315, W + 10, H - 1315 + 10);
      ctx.strokeRect(-5, 1315, W + 10, 24);

      ctx.strokeStyle = '#ECEFF1';
      ctx.lineWidth = 10;
      for (let px = 140; px <= 940; px += 260) {
        ctx.beginPath();
        ctx.moveTo(px, 1345);
        ctx.lineTo(px - 60, 1520);
        ctx.stroke();
      }

      ctx.restore();
      return;
    }

    if (theme === 'minimarket') {
      ctx.fillStyle = '#F4F6F8';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#0288D1';
      ctx.fillRect(0, 0, W, 130);
      ctx.fillStyle = '#E53935';
      ctx.fillRect(0, 130, W, 24);

      ctx.strokeStyle = INK;
      ctx.lineWidth = 4.5;
      ctx.fillStyle = '#FFF9C4';
      roundRectPath(ctx, 250, 36, 580, 58, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#01579B';
      ctx.font = '900 28px "Arial Black", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('MINUMAN & CAMILAN', 540, 66);

      const shelfColors = ['#EF5350', '#FFA726', '#66BB6A', '#42A5F5', '#AB47BC'];
      [50, 670].forEach((sx) => {
        ctx.fillStyle = '#CFD8DC';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 4.5;
        ctx.fillRect(sx, 225, 360, 925);
        ctx.strokeRect(sx, 225, 360, 925);

        for (let row = 0; row < 4; row++) {
          const sy = 260 + row * 215;
          ctx.fillStyle = '#37474F';
          ctx.fillRect(sx + 12, sy + 150, 336, 18);
          ctx.fillStyle = '#FDD835';
          ctx.fillRect(sx + 22, sy + 153, 316, 10);
          for (let col = 0; col < 5; col++) {
            ctx.fillStyle = shelfColors[(row + col) % shelfColors.length];
            roundRectPath(ctx, sx + 22 + col * 64, sy + 52, 50, 96, 8);
            ctx.fill();
            ctx.lineWidth = 3;
            ctx.stroke();
          }
        }
      });

      ctx.fillStyle = '#0277BD';
      ctx.lineWidth = 5;
      roundRectPath(ctx, 335, 1070, 410, 250, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ECEFF1';
      roundRectPath(ctx, 320, 1052, 440, 24, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#263238';
      roundRectPath(ctx, 475, 945, 130, 90, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#80DEEA';
      ctx.fillRect(487, 957, 106, 66);
      ctx.fillRect(528, 1035, 24, 17);

      ctx.fillStyle = '#E53935';
      roundRectPath(ctx, 185, 1235, 110, 85, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#263238';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5;
      ctx.fillRect(-5, 1320, W + 10, H - 1320 + 10);
      ctx.strokeRect(-5, 1320, W + 10, 28);
      ctx.restore();
      return;
    }

    if (theme === 'cafe_room') {
      ctx.strokeStyle = INK;
      ctx.fillStyle = '#EFE2D0';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#D7B899';
      ctx.fillRect(0, 820, W, 505);
      ctx.fillStyle = '#8D6E63';
      ctx.lineWidth = 4;
      ctx.fillRect(-5, 810, W + 10, 20);
      ctx.strokeRect(-5, 810, W + 10, 20);

      [285, 805].forEach((lx) => {
        ctx.strokeStyle = INK;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(lx, 0);
        ctx.lineTo(lx, 125);
        ctx.stroke();

        ctx.fillStyle = '#FFF59D';
        ctx.beginPath();
        ctx.arc(lx, 165, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#FFB300';
        ctx.beginPath();
        ctx.arc(lx, 162, 52, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      });

      ctx.fillStyle = '#263238';
      ctx.strokeStyle = '#5D4037';
      ctx.lineWidth = 12;
      roundRectPath(ctx, 85, 225, 435, 340, 14);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FFD54F';
      ctx.font = '900 32px "Arial Black", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('MENU KOPI', 120, 285);
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 4;
      [325, 368, 411, 454].forEach((ly, idx) => {
        ctx.beginPath();
        ctx.moveTo(120, ly);
        ctx.lineTo(340 - idx * 18, ly);
        ctx.stroke();
      });
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 4;
      roundRectPath(ctx, 375, 375, 95, 80, 12);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(470, 412, 20, -Math.PI * 0.5, Math.PI * 0.5);
      ctx.stroke();

      ctx.fillStyle = '#B3E5FC';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 6;
      roundRectPath(ctx, 595, 225, 395, 420, 16);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(700, 320, 26, 0, Math.PI * 2);
      ctx.arc(730, 315, 32, 0, Math.PI * 2);
      ctx.arc(762, 322, 24, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = INK;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(792, 225);
      ctx.lineTo(792, 645);
      ctx.moveTo(595, 435);
      ctx.lineTo(990, 435);
      ctx.stroke();

      ctx.fillStyle = '#6D4C41';
      ctx.lineWidth = 4.5;
      roundRectPath(ctx, 575, 640, 435, 24, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#795548';
      ctx.lineWidth = 5;
      roundRectPath(ctx, 210, 1055, 660, 265, 14);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#A1887F';
      roundRectPath(ctx, 195, 1038, 690, 26, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#455A64';
      roundRectPath(ctx, 265, 932, 118, 106, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#CFD8DC';
      ctx.fillRect(285, 965, 78, 52);
      ctx.strokeRect(285, 965, 78, 52);

      ctx.fillStyle = '#FFFFFF';
      roundRectPath(ctx, 415, 995, 46, 42, 8);
      ctx.fill();
      ctx.stroke();
      drawSteamWisp(ctx, 438, 985, t);

      ctx.fillStyle = '#FFCC80';
      roundRectPath(ctx, 710, 965, 64, 72, 14);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#D84315';
      roundRectPath(ctx, 704, 952, 76, 16, 6);
      ctx.fill();
      ctx.stroke();

      drawPottedPlant(ctx, 95, 1320, 1.05);
      drawPottedPlant(ctx, 985, 1320, 1.0);

      ctx.fillStyle = '#6D4C41';
      ctx.fillRect(-5, 1320, W + 10, H - 1320 + 10);
      ctx.strokeRect(-5, 1320, W + 10, 26);
      ctx.restore();
      return;
    }

    if (theme === 'restaurant_room') {
      ctx.strokeStyle = INK;
      ctx.fillStyle = '#FFF3E0';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#FFCCBC';
      ctx.fillRect(0, 815, W, 505);
      ctx.fillStyle = '#D84315';
      ctx.lineWidth = 4.5;
      ctx.fillRect(-5, 805, W + 10, 20);
      ctx.strokeRect(-5, 805, W + 10, 20);

      ctx.fillStyle = '#FFFDE7';
      ctx.lineWidth = 6;
      roundRectPath(ctx, 82, 195, 360, 410, 14);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#D84315';
      roundRectPath(ctx, 112, 215, 300, 56, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 30px "Arial Black", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('DAFTAR MENU', 262, 244);

      ctx.strokeStyle = '#5D4037';
      ctx.lineWidth = 5;
      for (let r = 0; r < 5; r++) {
        const ry = 315 + r * 54;
        ctx.beginPath();
        ctx.moveTo(118, ry);
        ctx.lineTo(315, ry);
        ctx.moveTo(350, ry);
        ctx.lineTo(405, ry);
        ctx.stroke();
      }

      ctx.strokeStyle = INK;
      ctx.fillStyle = '#ECEFF1';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(540, 285, 72, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.save();
      ctx.translate(540, 285);
      ctx.rotate(t * 9);
      ctx.fillStyle = '#0288D1';
      for (let b = 0; b < 3; b++) {
        ctx.rotate((Math.PI * 2) / 3);
        roundRectPath(ctx, -8, -56, 16, 48, 8);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();

      ctx.fillStyle = '#37474F';
      ctx.beginPath();
      ctx.arc(540, 285, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#B3E5FC';
      roundRectPath(ctx, 645, 205, 365, 390, 14);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(827, 205);
      ctx.lineTo(827, 595);
      ctx.moveTo(645, 400);
      ctx.lineTo(1010, 400);
      ctx.stroke();

      ctx.fillStyle = '#8D6E63';
      roundRectPath(ctx, 220, 1065, 640, 255, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#BCAAA4';
      roundRectPath(ctx, 200, 1045, 680, 26, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      roundRectPath(ctx, 310, 1025, 110, 20, 8);
      ctx.fill();
      ctx.stroke();
      drawSteamWisp(ctx, 365, 1012, t);

      ctx.fillStyle = '#E53935';
      roundRectPath(ctx, 515, 982, 34, 63, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFF59D';
      roundRectPath(ctx, 645, 998, 95, 47, 8);
      ctx.fill();
      ctx.stroke();

      drawPottedPlant(ctx, 95, 1320, 1.05);
      drawPottedPlant(ctx, 985, 1320, 1.05);

      ctx.fillStyle = '#5D4037';
      ctx.fillRect(-5, 1320, W + 10, H - 1320 + 10);
      ctx.strokeRect(-5, 1320, W + 10, 26);
      ctx.restore();
      return;
    }

    if (theme === 'hospital_clinic') {
      ctx.strokeStyle = INK;
      ctx.fillStyle = '#E8F5E9';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#C8E6C9';
      ctx.fillRect(0, 825, W, 495);
      ctx.fillStyle = '#2E7D32';
      ctx.lineWidth = 4;
      ctx.fillRect(-5, 815, W + 10, 18);
      ctx.strokeRect(-5, 815, W + 10, 18);

      ctx.fillStyle = '#FFFFFF';
      ctx.lineWidth = 6;
      roundRectPath(ctx, 110, 185, 450, 135, 16);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#2E7D32';
      ctx.fillRect(158, 212, 28, 82);
      ctx.fillRect(131, 239, 82, 28);
      ctx.fillStyle = '#1B5E20';
      ctx.font = '900 34px "Arial Black", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('KLINIK SEHAT', 236, 254);

      ctx.fillStyle = '#FFFFFF';
      roundRectPath(ctx, 665, 185, 290, 410, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = INK;
      ctx.textAlign = 'center';
      ctx.font = '900 62px "Arial Black", sans-serif';
      ctx.fillText('E', 810, 255);
      ctx.font = '900 42px "Arial Black", sans-serif';
      ctx.fillText('F  P', 810, 325);
      ctx.font = '900 30px "Arial Black", sans-serif';
      ctx.fillText('T  O  Z', 810, 385);
      ctx.font = '900 22px "Arial Black", sans-serif';
      ctx.fillText('L  P  E  D', 810, 440);

      ctx.fillStyle = '#FFFFFF';
      roundRectPath(ctx, 210, 1055, 660, 265, 14);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#4DB6AC';
      roundRectPath(ctx, 195, 1038, 690, 28, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#37474F';
      roundRectPath(ctx, 465, 920, 150, 100, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#B2EBF2';
      ctx.fillRect(479, 934, 122, 72);
      ctx.fillRect(528, 1020, 24, 18);

      drawPottedPlant(ctx, 95, 1320, 1.1);
      drawPottedPlant(ctx, 985, 1320, 1.1);

      ctx.fillStyle = '#90A4AE';
      ctx.fillRect(-5, 1320, W + 10, H - 1320 + 10);
      ctx.strokeRect(-5, 1320, W + 10, 26);
      ctx.restore();
      return;
    }

    if (theme === 'bank_atm') {
      ctx.strokeStyle = INK;
      ctx.fillStyle = '#E3F2FD';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#BBDEFB';
      ctx.fillRect(0, 825, W, 495);
      ctx.fillStyle = '#1565C0';
      ctx.lineWidth = 4;
      ctx.fillRect(-5, 815, W + 10, 18);
      ctx.strokeRect(-5, 815, W + 10, 18);

      ctx.fillStyle = '#0D47A1';
      ctx.lineWidth = 6;
      roundRectPath(ctx, 220, 165, 640, 96, 16);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFD54F';
      ctx.font = '900 38px "Arial Black", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('LAYANAN ATM 24 JAM', 540, 214);

      [255, 575].forEach((ax, idx) => {
        ctx.fillStyle = '#1976D2';
        roundRectPath(ctx, ax, 620, 250, 700, 16);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#80DEEA';
        roundRectPath(ctx, ax + 34, 675, 182, 135, 10);
        ctx.fill();
        ctx.stroke();

        const blink = Math.sin(t * 5 + idx) > 0;
        ctx.fillStyle = blink ? '#76FF03' : '#263238';
        ctx.fillRect(ax + 150, 845, 58, 16);
        ctx.strokeRect(ax + 150, 845, 58, 16);

        ctx.fillStyle = '#CFD8DC';
        roundRectPath(ctx, ax + 42, 845, 92, 68, 6);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#263238';
        roundRectPath(ctx, ax + 42, 945, 166, 24, 6);
        ctx.fill();
        ctx.stroke();
      });

      drawPottedPlant(ctx, 110, 1320, 1.1);
      drawPottedPlant(ctx, 970, 1320, 1.1);

      ctx.fillStyle = '#546E7A';
      ctx.fillRect(-5, 1320, W + 10, H - 1320 + 10);
      ctx.strokeRect(-5, 1320, W + 10, 26);
      ctx.restore();
      return;
    }

    if (theme === 'teras_kos') {
      ctx.strokeStyle = INK;
      ctx.fillStyle = '#E8F5E9';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#C8E6C9';
      ctx.fillRect(0, 830, W, 490);
      ctx.fillStyle = '#388E3C';
      ctx.lineWidth = 4;
      ctx.fillRect(-5, 820, W + 10, 18);
      ctx.strokeRect(-5, 820, W + 10, 18);

      ctx.fillStyle = '#FFFDE7';
      ctx.lineWidth = 5;
      roundRectPath(ctx, 415, 225, 250, 195, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#D32F2F';
      ctx.font = '900 22px "Arial Black", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('ATURAN KOS', 540, 262);
      ctx.strokeStyle = '#455A64';
      ctx.lineWidth = 4;
      [302, 338, 374].forEach((ly) => {
        ctx.beginPath();
        ctx.moveTo(445, ly);
        ctx.lineTo(635, ly);
        ctx.stroke();
      });

      [{ dx: 75, num: '01' }, { dx: 705, num: '02' }].forEach((door) => {
        ctx.strokeStyle = INK;
        ctx.lineWidth = 5;
        ctx.fillStyle = '#8D6E63';
        roundRectPath(ctx, door.dx, 475, 300, 845, 12);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#B3E5FC';
        roundRectPath(ctx, door.dx + 36, 515, 228, 125, 8);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#FFD54F';
        roundRectPath(ctx, door.dx + 105, 675, 90, 48, 8);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = INK;
        ctx.font = '900 28px "Arial Black", sans-serif';
        ctx.fillText(door.num, door.dx + 150, 700);

        ctx.fillStyle = '#CFD8DC';
        ctx.beginPath();
        ctx.arc(door.dx + 258, 915, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });

      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, 145);
      ctx.quadraticCurveTo(540, 195, W, 145);
      ctx.stroke();

      const clothes = [
        { cx: 185, col: '#42A5F5' },
        { cx: 315, col: '#FFCA28' },
        { cx: 765, col: '#EF5350' },
        { cx: 895, col: '#66BB6A' },
      ];
      clothes.forEach((cl, idx) => {
        ctx.save();
        ctx.translate(cl.cx, 165);
        ctx.rotate(Math.sin(t * 2.5 + idx) * 0.06);
        ctx.fillStyle = cl.col;
        roundRectPath(ctx, -38, 0, 76, 86, 10);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      });

      ctx.fillStyle = '#A1887F';
      roundRectPath(ctx, 415, 1145, 250, 175, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0288D1';
      roundRectPath(ctx, 445, 1105, 82, 38, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#E53935';
      roundRectPath(ctx, 550, 1105, 82, 38, 12);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#B0BEC5';
      ctx.fillRect(-5, 1320, W + 10, H - 1320 + 10);
      ctx.strokeRect(-5, 1320, W + 10, 26);
      ctx.restore();
      return;
    }

    if (theme === 'bengkel_motor') {
      ctx.strokeStyle = INK;
      ctx.fillStyle = '#ECEFF1';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#CFD8DC';
      ctx.fillRect(0, 825, W, 495);
      ctx.fillStyle = '#FF6F00';
      ctx.lineWidth = 4;
      ctx.fillRect(-5, 815, W + 10, 22);
      ctx.strokeRect(-5, 815, W + 10, 22);

      ctx.fillStyle = '#455A64';
      ctx.lineWidth = 5;
      roundRectPath(ctx, 85, 210, 390, 320, 14);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#CFD8DC';
      for (let tl = 0; tl < 5; tl++) {
        const tx = 135 + tl * 72;
        roundRectPath(ctx, tx, 265, 22, 185, 8);
        ctx.fill();
        ctx.stroke();
      }

      ctx.fillStyle = '#37474F';
      roundRectPath(ctx, 555, 200, 445, 360, 14);
      ctx.fill();
      ctx.stroke();
      const oilCols = ['#FFD54F', '#E53935', '#1E88E5', '#43A047', '#FF6F00'];
      for (let r = 0; r < 2; r++) {
        const ry = 245 + r * 165;
        ctx.fillStyle = '#78909C';
        ctx.fillRect(570, ry + 115, 415, 16);
        for (let c = 0; c < 5; c++) {
          ctx.fillStyle = oilCols[(r + c) % oilCols.length];
          roundRectPath(ctx, 588 + c * 78, ry + 35, 54, 80, 10);
          ctx.fill();
          ctx.stroke();
        }
      }

      [1265, 1195, 1125].forEach((by) => {
        ctx.fillStyle = '#263238';
        roundRectPath(ctx, 75, by, 195, 65, 24);
        ctx.fill();
        ctx.stroke();
      });

      ctx.fillStyle = '#D32F2F';
      roundRectPath(ctx, 775, 1145, 220, 135, 45);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#263238';
      ctx.beginPath();
      ctx.arc(825, 1295, 26, 0, Math.PI * 2);
      ctx.arc(945, 1295, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      drawParkedScooter(ctx, 525, 1320, '#0288D1');

      ctx.fillStyle = '#78909C';
      ctx.fillRect(-5, 1320, W + 10, H - 1320 + 10);
      ctx.strokeRect(-5, 1320, W + 10, 26);
      ctx.restore();
      return;
    }

    if (theme === 'warung_kelontong') {
      ctx.strokeStyle = INK;
      ctx.fillStyle = '#FFF8E1';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#FFECB3';
      ctx.fillRect(0, 825, W, 495);

      ctx.fillStyle = '#2E7D32';
      ctx.lineWidth = 5;
      roundRectPath(ctx, 180, 135, 720, 96, 14);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFF59D';
      ctx.font = '900 38px "Arial Black", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('WARUNG KELONTONG', 540, 184);

      const sachetCols = ['#E53935', '#FFCA28', '#1E88E5', '#43A047', '#8E24AA', '#FF6F00'];
      for (let col = 0; col < 6; col++) {
        const sx = 120 + col * 155;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(sx, 240);
        ctx.lineTo(sx, 620);
        ctx.stroke();
        for (let row = 0; row < 4; row++) {
          ctx.fillStyle = sachetCols[(col + row) % sachetCols.length];
          roundRectPath(ctx, sx - 36, 275 + row * 82, 72, 66, 8);
          ctx.fill();
          ctx.stroke();
        }
      }

      ctx.fillStyle = '#E1F5FE';
      roundRectPath(ctx, 210, 985, 660, 335, 14);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#B0BEC5';
      roundRectPath(ctx, 195, 968, 690, 26, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FF8A65';
      roundRectPath(ctx, 275, 1035, 135, 110, 14);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFD54F';
      roundRectPath(ctx, 475, 1035, 135, 110, 14);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#81C784';
      roundRectPath(ctx, 675, 1035, 135, 110, 14);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#F5F5F5';
      roundRectPath(ctx, 55, 1110, 130, 210, 28);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#8D6E63';
      ctx.fillRect(-5, 1320, W + 10, H - 1320 + 10);
      ctx.strokeRect(-5, 1320, W + 10, 26);
      ctx.restore();
      return;
    }

    if (theme === 'barbershop') {
      ctx.strokeStyle = INK;
      ctx.fillStyle = '#F5F5F5';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#E0E0E0';
      ctx.fillRect(0, 825, W, 495);

      ctx.lineWidth = 5;
      ctx.fillStyle = '#FFFFFF';
      roundRectPath(ctx, 88, 295, 64, 240, 28);
      ctx.fill();
      ctx.stroke();
      const stripeOffset = (t * 45) % 60;
      for (let sy = 315; sy < 510; sy += 60) {
        ctx.fillStyle = '#E53935';
        ctx.fillRect(92, sy + (stripeOffset % 30), 56, 16);
        ctx.fillStyle = '#1E88E5';
        ctx.fillRect(92, sy + 28 + (stripeOffset % 30), 56, 16);
      }
      ctx.fillStyle = '#B0BEC5';
      roundRectPath(ctx, 82, 275, 76, 26, 10);
      ctx.fill();
      ctx.stroke();
      roundRectPath(ctx, 82, 525, 76, 26, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#E1F5FE';
      ctx.strokeStyle = '#5D4037';
      ctx.lineWidth = 12;
      roundRectPath(ctx, 235, 195, 610, 460, 20);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(295, 265);
      ctx.lineTo(395, 365);
      ctx.moveTo(335, 255);
      ctx.lineTo(415, 335);
      ctx.stroke();

      ctx.strokeStyle = INK;
      ctx.lineWidth = 5;
      ctx.fillStyle = '#4E342E';
      roundRectPath(ctx, 215, 1055, 650, 265, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#8D6E63';
      roundRectPath(ctx, 195, 1038, 690, 26, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#29B6F6';
      roundRectPath(ctx, 315, 975, 42, 63, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFD54F';
      roundRectPath(ctx, 705, 985, 42, 53, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#37474F';
      ctx.fillRect(-5, 1320, W + 10, H - 1320 + 10);
      ctx.strokeRect(-5, 1320, W + 10, 26);
      ctx.restore();
      return;
    }

    if (theme === 'classroom') {
      ctx.strokeStyle = INK;
      ctx.fillStyle = '#FFFDE7';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#D7CCC8';
      ctx.fillRect(0, 825, W, 495);
      ctx.fillStyle = '#8D6E63';
      ctx.lineWidth = 4;
      ctx.fillRect(-5, 815, W + 10, 18);
      ctx.strokeRect(-5, 815, W + 10, 18);

      ctx.fillStyle = '#1B5E20';
      ctx.strokeStyle = '#6D4C41';
      ctx.lineWidth = 12;
      roundRectPath(ctx, 165, 205, 750, 395, 16);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 34px "Arial Black", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('MATERI HARI INI', 215, 275);
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 4;
      [325, 375, 425].forEach((ly, i) => {
        ctx.beginPath();
        ctx.moveTo(215, ly);
        ctx.lineTo(540 - i * 40, ly);
        ctx.stroke();
      });

      drawAnimatedWallClock(ctx, 815, 310, t);

      ctx.strokeStyle = INK;
      ctx.lineWidth = 5;
      ctx.fillStyle = '#A1887F';
      roundRectPath(ctx, 235, 1065, 610, 255, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#D7CCC8';
      roundRectPath(ctx, 215, 1045, 650, 26, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#42A5F5';
      ctx.fillRect(320, 1018, 125, 27);
      ctx.strokeRect(320, 1018, 125, 27);
      ctx.fillStyle = '#FFCA28';
      ctx.fillRect(330, 994, 115, 24);
      ctx.strokeRect(330, 994, 115, 24);

      ctx.fillStyle = '#8D6E63';
      ctx.fillRect(-5, 1320, W + 10, H - 1320 + 10);
      ctx.strokeRect(-5, 1320, W + 10, 26);
      ctx.restore();
      return;
    }

    if (theme === 'gym_room') {
      ctx.strokeStyle = INK;
      ctx.fillStyle = '#ECEFF1';
      ctx.fillRect(0, 0, W, H);

      ctx.fillStyle = '#CFD8DC';
      ctx.strokeStyle = '#37474F';
      ctx.lineWidth = 10;
      roundRectPath(ctx, 110, 185, 860, 520, 16);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(190, 265);
      ctx.lineTo(310, 385);
      ctx.moveTo(740, 285);
      ctx.lineTo(840, 385);
      ctx.stroke();

      ctx.strokeStyle = INK;
      ctx.lineWidth = 5;
      ctx.fillStyle = '#37474F';
      roundRectPath(ctx, 75, 1045, 280, 275, 12);
      ctx.fill();
      ctx.stroke();
      [1095, 1195].forEach((ry) => {
        ctx.fillStyle = '#212121';
        roundRectPath(ctx, 105, ry - 18, 220, 36, 10);
        ctx.fill();
        ctx.stroke();
      });

      ctx.fillStyle = '#263238';
      roundRectPath(ctx, 645, 1235, 360, 85, 14);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#455A64';
      ctx.fillRect(915, 925, 32, 315);
      ctx.strokeRect(915, 925, 32, 315);
      ctx.fillStyle = '#1E88E5';
      roundRectPath(ctx, 845, 885, 135, 68, 12);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#263238';
      ctx.fillRect(-5, 1320, W + 10, H - 1320 + 10);
      ctx.strokeRect(-5, 1320, W + 10, 26);
      ctx.restore();
      return;
    }

    if (theme === 'bedroom') {
      ctx.strokeStyle = INK;
      ctx.fillStyle = '#DCE8F2';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#C5D7E8';
      ctx.fillRect(0, 840, W, 480);
      ctx.fillStyle = '#78909C';
      ctx.lineWidth = 4;
      ctx.fillRect(-5, 830, W + 10, 18);
      ctx.strokeRect(-5, 830, W + 10, 18);

      ctx.fillStyle = '#81D4FA';
      ctx.lineWidth = 5;
      roundRectPath(ctx, 95, 210, 340, 380, 14);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(265, 210);
      ctx.lineTo(265, 590);
      ctx.moveTo(95, 400);
      ctx.lineTo(435, 400);
      ctx.stroke();

      ctx.fillStyle = '#00838F';
      roundRectPath(ctx, 72, 198, 56, 415, 12);
      ctx.fill();
      ctx.stroke();
      roundRectPath(ctx, 402, 198, 56, 415, 12);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#8D6E63';
      roundRectPath(ctx, 535, 275, 435, 20, 6);
      ctx.fill();
      ctx.stroke();
      const bookCols = ['#EF5350', '#FFCA28', '#66BB6A', '#42A5F5', '#AB47BC', '#FF7043'];
      bookCols.forEach((bc, bi) => {
        ctx.fillStyle = bc;
        roundRectPath(ctx, 560 + bi * 42, 195 + (bi % 2) * 10, 34, 80 - (bi % 2) * 10, 5);
        ctx.fill();
        ctx.stroke();
      });

      ctx.fillStyle = '#FFF8E1';
      roundRectPath(ctx, 575, 340, 350, 250, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFB74D';
      ctx.beginPath();
      ctx.arc(835, 405, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#4DB6AC';
      ctx.beginPath();
      ctx.moveTo(595, 570);
      ctx.lineTo(710, 430);
      ctx.lineTo(815, 570);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#6D4C41';
      roundRectPath(ctx, 65, 955, 470, 365, 16);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      roundRectPath(ctx, 95, 1005, 160, 75, 18);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#42A5F5';
      roundRectPath(ctx, 80, 1065, 440, 235, 14);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#8D6E63';
      roundRectPath(ctx, 635, 1050, 365, 270, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#B0BEC5';
      roundRectPath(ctx, 710, 965, 145, 85, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#A1887F';
      ctx.fillRect(-5, 1320, W + 10, H - 1320 + 10);
      ctx.strokeRect(-5, 1320, W + 10, 26);
      ctx.restore();
      return;
    }

    if (theme === 'office_room') {
      ctx.strokeStyle = INK;
      ctx.fillStyle = '#E5C99B';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#D4B483';
      ctx.fillRect(0, 825, W, 500);
      ctx.fillStyle = '#8D6E63';
      ctx.lineWidth = 4;
      ctx.fillRect(-5, 815, W + 10, 18);
      ctx.strokeRect(-5, 815, W + 10, 18);

      ctx.fillStyle = '#81D4FA';
      ctx.lineWidth = 6;
      roundRectPath(ctx, 68, 168, 285, 440, 22);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#4FC3F7';
      ctx.fillRect(92, 430, 68, 172);
      ctx.fillRect(172, 385, 76, 217);
      ctx.fillRect(260, 455, 68, 147);

      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(115, 250);
      ctx.lineTo(175, 310);
      ctx.moveTo(235, 270);
      ctx.lineTo(285, 320);
      ctx.stroke();

      ctx.strokeStyle = INK;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(210, 168);
      ctx.lineTo(210, 608);
      ctx.moveTo(68, 388);
      ctx.lineTo(353, 388);
      ctx.stroke();

      ctx.fillStyle = '#546E7A';
      roundRectPath(ctx, 56, 156, 309, 44, 10);
      ctx.fill();
      ctx.stroke();

      drawAnimatedWallClock(ctx, 448, 278, t);

      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#455A64';
      ctx.lineWidth = 8;
      roundRectPath(ctx, 548, 215, 465, 255, 14);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#1E88E5';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(580, 255);
      ctx.lineTo(760, 255);
      ctx.stroke();

      const bars = [
        { bx: 590, bh: 65, col: '#EF5350' },
        { bx: 642, bh: 95, col: '#FFCA28' },
        { bx: 694, bh: 130, col: '#66BB6A' },
        { bx: 746, bh: 155, col: '#29B6F6' },
      ];
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.5;
      bars.forEach((b) => {
        ctx.fillStyle = b.col;
        ctx.fillRect(b.bx, 435 - b.bh, 38, b.bh);
        ctx.strokeRect(b.bx, 435 - b.bh, 38, b.bh);
      });

      ctx.fillStyle = '#FFF176';
      ctx.fillRect(835, 265, 62, 62);
      ctx.strokeRect(835, 265, 62, 62);
      ctx.fillStyle = '#FF8A80';
      ctx.fillRect(912, 285, 62, 62);
      ctx.strokeRect(912, 285, 62, 62);
      ctx.fillStyle = '#80DEEA';
      ctx.fillRect(865, 360, 66, 62);
      ctx.strokeRect(865, 360, 66, 62);

      ctx.fillStyle = '#37474F';
      roundRectPath(ctx, 538, 466, 485, 16, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#90A4AE';
      ctx.lineWidth = 5;
      roundRectPath(ctx, 42, 745, 175, 580, 12);
      ctx.fill();
      ctx.stroke();

      for (let d = 0; d < 3; d++) {
        const dy = 770 + d * 182;
        ctx.fillStyle = '#B0BEC5';
        roundRectPath(ctx, 58, dy, 143, 162, 8);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(102, dy + 26, 55, 22);
        ctx.strokeRect(102, dy + 26, 55, 22);
        ctx.fillStyle = '#37474F';
        roundRectPath(ctx, 106, dy + 68, 47, 14, 5);
        ctx.fill();
      }

      const folderStack = [
        { fy: 723, fc: '#EF5350', fw: 138 },
        { fy: 703, fc: '#FFCA28', fw: 130 },
        { fy: 683, fc: '#42A5F5', fw: 122 },
      ];
      folderStack.forEach((f) => {
        ctx.fillStyle = f.fc;
        roundRectPath(ctx, 60, f.fy, f.fw, 20, 5);
        ctx.fill();
        ctx.stroke();
      });

      ctx.fillStyle = '#8D5B34';
      ctx.lineWidth = 5;
      roundRectPath(ctx, 255, 1055, 570, 270, 12);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#B0794B';
      roundRectPath(ctx, 240, 1038, 600, 26, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#37474F';
      roundRectPath(ctx, 450, 885, 180, 122, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#E1F5FE';
      ctx.fillRect(464, 899, 152, 92);
      ctx.strokeRect(464, 899, 152, 92);
      ctx.fillStyle = '#546E7A';
      ctx.fillRect(524, 1007, 32, 31);
      ctx.strokeRect(524, 1007, 32, 31);

      ctx.fillStyle = '#FFFFFF';
      roundRectPath(ctx, 325, 996, 42, 42, 7);
      ctx.fill();
      ctx.stroke();
      drawSteamWisp(ctx, 346, 986, t);

      ctx.fillStyle = '#FFF9C4';
      ctx.fillRect(685, 1012, 92, 26);
      ctx.strokeRect(685, 1012, 92, 26);
      ctx.fillStyle = '#FFCCBC';
      ctx.fillRect(692, 992, 82, 20);
      ctx.strokeRect(692, 992, 82, 20);

      ctx.fillStyle = '#ECEFF1';
      roundRectPath(ctx, 845, 985, 95, 340, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#4FC3F7';
      roundRectPath(ctx, 855, 860, 75, 125, 18);
      ctx.fill();
      ctx.stroke();

      drawPottedPlant(ctx, 995, 1325, 1.05);

      ctx.fillStyle = '#9E6B43';
      ctx.fillRect(0, H * 0.69, W, H * 0.31);
      ctx.strokeRect(-5, H * 0.69, W + 10, 26);
      ctx.restore();
      return;
    }

    const skyGrad = ctx.createLinearGradient(0, 0, 0, H * 0.78);
    if (theme === 'sunset_city') {
      skyGrad.addColorStop(0, '#D96B27');
      skyGrad.addColorStop(0.55, '#F29F3D');
      skyGrad.addColorStop(1, '#FAD074');
    } else if (theme === 'night_city') {
      skyGrad.addColorStop(0, '#141B4D');
      skyGrad.addColorStop(0.6, '#283593');
      skyGrad.addColorStop(1, '#3F51B5');
    } else {
      skyGrad.addColorStop(0, '#5AA9F7');
      skyGrad.addColorStop(0.6, '#90CAF9');
      skyGrad.addColorStop(1, '#D7EEFF');
    }
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, W, H);

    const celestialColor = theme === 'night_city' ? '#E8EAF6' : '#FFF176';
    ctx.fillStyle = celestialColor;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(W * 0.82, 235, 58, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    drawSparkle(ctx, W * 0.74, 190, 14 + Math.sin(t * 4) * 2, '#FFFFFF');

    const drift = (t * 18) % (W + 300);
    drawCloud(ctx, ((180 + drift) % (W + 240)) - 120, 260, 1.15);
    drawCloud(ctx, ((620 + drift * 0.7) % (W + 240)) - 120, 195, 0.95);

    const buildingColors = theme === 'night_city'
      ? ['#283593', '#303F9F', '#3949AB']
      : ['#ECEFF1', '#CFD8DC', '#E0E7EC'];
    const winColor = theme === 'night_city' ? '#FFD54F' : '#455A64';

    const bSpecs = [
      { x: -10, y: 740, w: 230, h: 600 },
      { x: 205, y: 680, w: 260, h: 660 },
      { x: 450, y: 720, w: 250, h: 620 },
      { x: 685, y: 660, w: 240, h: 680 },
      { x: 910, y: 730, w: 200, h: 610 },
    ];

    bSpecs.forEach((b, i) => {
      ctx.fillStyle = buildingColors[i % buildingColors.length];
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4.5;
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.strokeRect(b.x, b.y, b.w, b.h);

      ctx.fillStyle = theme === 'night_city' ? '#1A237E' : '#90A4AE';
      ctx.beginPath();
      ctx.moveTo(b.x - 8, b.y);
      ctx.lineTo(b.x + 22, b.y - 42);
      ctx.lineTo(b.x + b.w - 22, b.y - 42);
      ctx.lineTo(b.x + b.w + 8, b.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = winColor;
      for (let wy = b.y + 34; wy < 1290; wy += 56) {
        for (let wx = b.x + 26; wx < b.x + b.w - 36; wx += 48) {
          roundRectPath(ctx, wx, wy, 24, 34, 6);
          ctx.fill();
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }
      }
    });

    if (theme === 'street_road') {
      drawStreetLamp(ctx, 130, 1300);
      drawParkBench(ctx, 360, 1300);
      drawParkedScooter(ctx, 875, 1300, '#E53935');

      ctx.fillStyle = '#B0BEC5';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      ctx.fillRect(-5, 1300, W + 10, 65);
      ctx.strokeRect(-5, 1300, W + 10, 65);

      ctx.fillStyle = '#37474F';
      ctx.fillRect(-5, 1365, W + 10, H - 1365 + 10);
      ctx.strokeRect(-5, 1365, W + 10, 22);
      ctx.fillStyle = '#FFD54F';
      for (let rx = 40; rx < W; rx += 180) {
        ctx.fillRect(rx, 1555, 100, 18);
      }
      ctx.restore();
      return;
    }

    drawTree(ctx, 105, 1335, 1.2);
    drawStreetLamp(ctx, 210, 1335);
    drawParkBench(ctx, 540, 1335);
    drawTree(ctx, 975, 1335, 1.25);

    ctx.fillStyle = '#C2B29B';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.5;
    ctx.fillRect(-5, 1335, W + 10, H - 1335 + 10);
    ctx.strokeRect(-5, 1335, W + 10, 24);

    ctx.restore();
  }

  function drawHeldItem(ctx, itemType) {
    if (!itemType || itemType === 'none') return;
    ctx.save();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.5;

    if (itemType === 'shopping_bag') {
      ctx.beginPath();
      ctx.arc(0, 12, 16, Math.PI, 0);
      ctx.stroke();
      ctx.fillStyle = '#E53935';
      roundRectPath(ctx, -28, 12, 56, 68, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFCDD2';
      ctx.fillRect(-16, 28, 32, 14);
    } else if (itemType === 'money') {
      ctx.fillStyle = '#66BB6A';
      roundRectPath(ctx, -10, -22, 54, 30, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFD54F';
      ctx.beginPath();
      ctx.arc(28, 10, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (itemType === 'phone') {
      ctx.fillStyle = '#263238';
      roundRectPath(ctx, -14, -36, 30, 52, 7);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#80DEEA';
      ctx.fillRect(-9, -29, 20, 36);
    } else if (itemType === 'ticket') {
      ctx.fillStyle = '#FFF9C4';
      roundRectPath(ctx, -12, -26, 42, 34, 5);
      ctx.fill();
      ctx.stroke();
    } else if (itemType === 'files' || itemType === 'document') {
      ctx.fillStyle = '#FFCA28';
      roundRectPath(ctx, -18, -32, 52, 38, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      roundRectPath(ctx, -12, -24, 48, 34, 5);
      ctx.fill();
      ctx.stroke();
    } else if (itemType === 'coffee_cup') {
      ctx.fillStyle = '#FFFFFF';
      roundRectPath(ctx, -14, -32, 32, 46, 7);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#8D6E63';
      ctx.fillRect(-14, -18, 32, 16);
      ctx.strokeRect(-14, -18, 32, 16);
    } else if (itemType === 'food_box') {
      ctx.fillStyle = '#FF8A65';
      roundRectPath(ctx, -20, -26, 56, 36, 7);
      ctx.fill();
      ctx.stroke();
    } else if (itemType === 'clipboard') {
      ctx.fillStyle = '#8D6E63';
      roundRectPath(ctx, -16, -38, 44, 54, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(-10, -28, 32, 38);
    } else if (itemType === 'card') {
      ctx.fillStyle = '#1E88E5';
      roundRectPath(ctx, -12, -22, 46, 30, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFD54F';
      ctx.fillRect(-4, -14, 14, 10);
    } else if (itemType === 'key') {
      ctx.fillStyle = '#FFD54F';
      ctx.beginPath();
      ctx.arc(0, -14, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillRect(12, -18, 28, 8);
      ctx.strokeRect(12, -18, 28, 8);
    } else if (itemType === 'gift_box') {
      ctx.fillStyle = '#E53935';
      roundRectPath(ctx, -20, -30, 48, 44, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFD54F';
      ctx.fillRect(0, -30, 10, 44);
      ctx.fillRect(-20, -12, 48, 10);
    } else if (itemType === 'helmet') {
      ctx.fillStyle = '#E53935';
      ctx.beginPath();
      ctx.arc(10, -6, 26, Math.PI * 0.9, Math.PI * 0.15);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#80DEEA';
      roundRectPath(ctx, 10, -16, 24, 16, 6);
      ctx.fill();
      ctx.stroke();
    } else if (itemType === 'laptop') {
      ctx.fillStyle = '#455A64';
      roundRectPath(ctx, -16, -34, 48, 34, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#80DEEA';
      ctx.fillRect(-10, -28, 36, 22);
      ctx.fillStyle = '#B0BEC5';
      roundRectPath(ctx, -20, 0, 56, 10, 4);
      ctx.fill();
      ctx.stroke();
    } else if (itemType === 'es_teh') {
      ctx.strokeStyle = '#E53935';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(4, -28);
      ctx.lineTo(14, 8);
      ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      ctx.fillStyle = '#D97B29';
      roundRectPath(ctx, -16, 6, 40, 46, 12);
      ctx.fill();
      ctx.stroke();
    } else if (itemType === 'buku') {
      ctx.fillStyle = '#1565C0';
      roundRectPath(ctx, -16, -32, 46, 42, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(-10, -26, 34, 8);
    } else if (itemType === 'payung') {
      ctx.fillStyle = '#FFB300';
      roundRectPath(ctx, -8, -42, 18, 66, 8);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(6, 24, 9, 0, Math.PI);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawVisualEffect(ctx, effect = 'none', cx = 540, cy = 990, t = 0) {
    if (!effect || effect === 'none') return;
    ctx.save();

    if (effect === 'shock_lines') {
      ctx.strokeStyle = 'rgba(27, 20, 38, 0.34)';
      ctx.lineWidth = 5;
      const count = 24;
      for (let i = 0; i < count; i++) {
        const a = (i * Math.PI * 2) / count + Math.sin(t * 16) * 0.03;
        const innerR = 390 + ((i * 37) % 90);
        const outerR = 1150;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * innerR, cy + Math.sin(a) * innerR);
        ctx.lineTo(cx + Math.cos(a) * outerR, cy + Math.sin(a) * outerR);
        ctx.stroke();
      }
    } else if (effect === 'sweat_drop') {
      const dropY = cy - 125 + Math.sin(t * 7) * 6;
      ctx.fillStyle = '#4FC3F7';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(cx + 112, dropY - 22);
      ctx.quadraticCurveTo(cx + 132, dropY + 6, cx + 112, dropY + 18);
      ctx.quadraticCurveTo(cx + 92, dropY + 6, cx + 112, dropY - 22);
      ctx.fill();
      ctx.stroke();
    } else if (effect === 'anger_vein') {
      const pulse = 1 + Math.sin(t * 14) * 0.14;
      ctx.translate(cx + 58, cy - 110);
      ctx.scale(pulse, pulse);
      ctx.lineCap = 'round';
      for (let pass = 0; pass < 2; pass++) {
        ctx.strokeStyle = pass === 0 ? '#FFFFFF' : '#D32F2F';
        ctx.lineWidth = pass === 0 ? 11 : 6;
        for (let q = 0; q < 4; q++) {
          ctx.save();
          ctx.rotate((q * Math.PI) / 2);
          ctx.beginPath();
          ctx.moveTo(5, 16);
          ctx.quadraticCurveTo(5, 5, 16, 5);
          ctx.stroke();
          ctx.restore();
        }
      }
    } else if (effect === 'sparkle') {
      const s1 = 18 + Math.sin(t * 9) * 5;
      const s2 = 14 + Math.cos(t * 9) * 4;
      drawSparkle(ctx, cx - 145, cy - 150, s1, '#FFF59D');
      drawSparkle(ctx, cx + 150, cy - 120, s2, '#80DEEA');
      drawSparkle(ctx, cx - 120, cy - 45, s2 * 0.85, '#FFF59D');
    } else if (effect === 'smoke_puff') {
      for (let i = 0; i < 3; i++) {
        const phase = (t * 1.4 + i * 0.33) % 1;
        const py = cy - 220 - phase * 75;
        const px = cx + (i - 1) * 48 + Math.sin(t * 4 + i) * 8;
        const r = 18 + (1 - phase) * 14;
        ctx.globalAlpha = Math.max(0, 1 - phase);
        ctx.fillStyle = '#ECEFF1';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  function drawSingleActor(ctx, opts = {}) {
    const {
      x = 540,
      y = 1090,
      scale = 1.18,
      rot = 0,
      visualEffect = 'none',
      expression = 'happy',
      pose = 'idle',
      heldItem = 'none',
      lookDir = 0,
      hat = 'fedora',
      hatColor = '#454352',
      glasses = false,
      mustache = true,
      suitColor = '#282538',
      shirtColor = '#FFFFFF',
      tieColor = '#C62828',
      vestStripe = false,
      skinColor = '#FAD2B8',
      speakingNow = false,
      blinkPhase = 0,
      t = 0,
      facing = 1,
    } = opts;

    const bob = Math.sin(t * 6) * 4.5;
    const talkNod = speakingNow ? Math.sin(t * 18) * 3.5 : Math.sin(t * 3 + blinkPhase) * 1.2;
    const bodyLean = expression === 'panic' || expression === 'shock'
      ? Math.sin(t * 16) * 0.03
      : pose === 'pray'
        ? 0.04 * facing
        : 0;

    // Kedip mata otomatis deterministik setiap ~3.2 detik
    const blinkCycle = (t + blinkPhase) % 3.2;
    const isBlinking = blinkCycle > 3.06;

    if (visualEffect === 'shock_lines') {
      drawVisualEffect(ctx, 'shock_lines', x, y - 95 * scale, t);
    }

    ctx.save();
    ctx.translate(x, y + bob);
    if (rot + bodyLean !== 0) ctx.rotate(rot + bodyLean);
    ctx.scale(scale * facing, scale);
    ctx.strokeStyle = INK;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.fillStyle = '#211D2B';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(-34, 156, 32, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(34, 156, 32, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = suitColor;
    ctx.lineWidth = 5.5;
    roundRectPath(ctx, -68, -10, 136, 155, 36);
    ctx.fill();
    ctx.stroke();

    if (vestStripe) {
      ctx.fillStyle = tieColor;
      ctx.fillRect(-64, 52, 128, 16);
      ctx.fillRect(-64, 88, 128, 16);
      ctx.strokeRect(-64, 52, 128, 16);
      ctx.strokeRect(-64, 88, 128, 16);
    }

    ctx.fillStyle = shirtColor;
    ctx.beginPath();
    ctx.moveTo(-26, -6);
    ctx.lineTo(26, -6);
    ctx.lineTo(14, 132);
    ctx.lineTo(-14, 132);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (!vestStripe) {
      ctx.fillStyle = tieColor;
      ctx.beginPath();
      ctx.moveTo(-10, -4);
      ctx.lineTo(10, -4);
      ctx.lineTo(14, 68);
      ctx.lineTo(0, 84);
      ctx.lineTo(-14, 68);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-18, -6);
      ctx.lineTo(0, 46);
      ctx.lineTo(18, -6);
      ctx.stroke();
      ctx.fillStyle = '#CFD8DC';
      ctx.beginPath();
      ctx.arc(0, 52, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    const drawArm = (side, angleRad, bendAngle = 0, itemInHand = 'none') => {
      ctx.save();
      ctx.translate(side * 66, 22);
      ctx.rotate(angleRad);
      ctx.fillStyle = suitColor;
      ctx.lineWidth = 5;
      roundRectPath(ctx, -14, -10, 28, 76, 14);
      ctx.fill();
      ctx.stroke();

      ctx.translate(0, 66);
      ctx.rotate(bendAngle);
      if (itemInHand && itemInHand !== 'none') {
        ctx.save();
        ctx.scale(facing, 1);
        drawHeldItem(ctx, itemInHand);
        ctx.restore();
      }
      ctx.fillStyle = skinColor;
      ctx.beginPath();
      ctx.arc(0, 8, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };

    const effectivePose = heldItem !== 'none' && pose === 'idle' ? 'offer' : pose;

    if (effectivePose === 'pray') {
      drawArm(-1, -0.75, -1.15);
      drawArm(1, 0.75, 1.15);
    } else if (effectivePose === 'offer') {
      drawArm(-1, 0.28, 0.12);
      drawArm(1, -1.18, -0.25, heldItem);
    } else if (effectivePose === 'wave' || effectivePose === 'celebrate') {
      drawArm(-1, 0.35, 0.2);
      drawArm(1, -2.45 + Math.sin(t * 10) * 0.22, -0.3, heldItem);
    } else if (effectivePose === 'point') {
      drawArm(-1, 0.3, 0.1);
      drawArm(1, -1.45, 0, heldItem);
    } else if (effectivePose === 'panic' || effectivePose === 'hands_up') {
      drawArm(-1, 2.55 + Math.sin(t * 14) * 0.18, 0.35);
      drawArm(1, -2.55 - Math.sin(t * 14) * 0.18, -0.35);
    } else if (effectivePose === 'crossed') {
      drawArm(-1, -0.85, -0.9);
      drawArm(1, 0.85, 0.9);
    } else {
      drawArm(-1, 0.32 + Math.sin(t * 3) * 0.05, 0.15);
      drawArm(1, -0.32 - Math.sin(t * 3) * 0.05, -0.15, heldItem);
    }

    ctx.save();
    ctx.translate(0, -108 + talkNod);

    if (hat === 'hijab') {
      ctx.fillStyle = hatColor || '#6A1B9A';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 6, 108, Math.PI * 0.85, Math.PI * 0.15);
      ctx.quadraticCurveTo(95, 125, 0, 128);
      ctx.quadraticCurveTo(-95, 125, -108, 6);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = skinColor;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(-96, 6, 20, 0, Math.PI * 2);
      ctx.arc(96, 6, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.fillStyle = skinColor;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, 96, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(239, 83, 80, 0.38)';
    ctx.beginPath();
    ctx.ellipse(-56, 24, 18, 11, 0, 0, Math.PI * 2);
    ctx.ellipse(56, 24, 18, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    const localGaze = lookDir * facing * 7;
    const drawEye = (ex) => {
      ctx.save();
      ctx.translate(ex, -8);
      if (expression === 'eyes_closed' || isBlinking) {
        ctx.strokeStyle = INK;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(0, 4, 22, Math.PI * 0.12, Math.PI * 0.88);
        ctx.stroke();
      } else if (expression === 'dollar') {
        ctx.fillStyle = '#2E7D32';
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.arc(0, 0, 27, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#A5D6A7';
        ctx.font = '900 34px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('$', 0, 2);
      } else {
        const eyeR = expression === 'shock' ? 28 : 24;
        ctx.fillStyle = '#FFFFFF';
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.arc(0, 0, eyeR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        const pupilR = expression === 'shock' ? 8 : 11;
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(localGaze, expression === 'scheming' ? 3 : 0, pupilR, 0, Math.PI * 2);
        ctx.fill();

        if (expression === 'scheming' || expression === 'sweat_smile') {
          ctx.fillStyle = skinColor;
          ctx.beginPath();
          ctx.arc(0, 0, eyeR, Math.PI, 0);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }
      ctx.restore();
    };

    drawEye(-38);
    drawEye(38);

    if (glasses && expression !== 'eyes_closed') {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.arc(-38, -8, 30, 0, Math.PI * 2);
      ctx.moveTo(-8, -8);
      ctx.lineTo(8, -8);
      ctx.arc(38, -8, 30, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.strokeStyle = INK;
    ctx.lineWidth = 5;
    if (expression === 'angry') {
      ctx.beginPath();
      ctx.moveTo(-60, -44);
      ctx.lineTo(-20, -32);
      ctx.moveTo(60, -44);
      ctx.lineTo(20, -32);
      ctx.stroke();
    } else if (expression === 'sad' || expression === 'panic' || expression === 'sweat_smile' || expression === 'eyes_closed') {
      ctx.beginPath();
      ctx.moveTo(-60, -32);
      ctx.lineTo(-22, -45);
      ctx.moveTo(60, -32);
      ctx.lineTo(22, -45);
      ctx.stroke();
    } else if (expression === 'shock') {
      ctx.beginPath();
      ctx.arc(-38, -36, 24, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(38, -36, 24, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }

    ctx.fillStyle = skinColor;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 12, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (mustache) {
      ctx.fillStyle = '#2B211E';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, 22);
      ctx.quadraticCurveTo(-34, 14, -52, 28);
      ctx.quadraticCurveTo(-30, 42, 0, 30);
      ctx.quadraticCurveTo(30, 42, 52, 28);
      ctx.quadraticCurveTo(34, 14, 0, 22);
      ctx.fill();
      ctx.stroke();
    }

    const speakOpen = speakingNow ? Math.abs(Math.sin(t * 20)) : 0;
    ctx.lineWidth = 4.5;
    if (expression === 'shock' || expression === 'panic') {
      ctx.fillStyle = '#8E2430';
      ctx.beginPath();
      ctx.ellipse(0, 52, 17, 18 + speakOpen * 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (expression === 'sad' || expression === 'angry') {
      if (speakOpen > 0.3) {
        ctx.fillStyle = '#8E2430';
        ctx.beginPath();
        ctx.ellipse(0, 54, 18, 10 + speakOpen * 6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(0, 62, 22, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
      }
    } else if (expression === 'eyes_closed') {
      ctx.fillStyle = '#8E2430';
      ctx.beginPath();
      ctx.ellipse(0, 50, 12 + speakOpen * 5, 6 + speakOpen * 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (speakOpen > 0.25) {
      ctx.fillStyle = '#B71C1C';
      ctx.beginPath();
      ctx.arc(0, 44, 24, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(0, 42, 26, 0.1 * Math.PI, 0.9 * Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    if (expression === 'panic' || expression === 'shock' || expression === 'sweat_smile') {
      ctx.fillStyle = '#4FC3F7';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(82, -55);
      ctx.quadraticCurveTo(96, -34, 82, -26);
      ctx.quadraticCurveTo(68, -34, 82, -55);
      ctx.fill();
      ctx.stroke();
    }

    if (hat === 'fedora') {
      ctx.fillStyle = '#454352';
      ctx.lineWidth = 5;
      roundRectPath(ctx, -66, -124, 132, 64, 26);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#2B2936';
      ctx.fillRect(-66, -78, 132, 14);
      ctx.strokeRect(-66, -78, 132, 14);

      ctx.fillStyle = '#525061';
      ctx.beginPath();
      ctx.ellipse(0, -64, 114, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (hat === 'cap') {
      ctx.fillStyle = hatColor || '#2E7D32';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, -56, 86, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      roundRectPath(ctx, -10, -64, 115, 18, 9);
      ctx.fill();
      ctx.stroke();
    } else if (hat === 'visor') {
      ctx.fillStyle = hatColor || '#01579B';
      ctx.lineWidth = 5;
      roundRectPath(ctx, -78, -82, 156, 26, 10);
      ctx.fill();
      ctx.stroke();
      roundRectPath(ctx, -12, -66, 115, 16, 8);
      ctx.fill();
      ctx.stroke();
    } else if (hat === 'hijab') {
      ctx.fillStyle = hatColor || '#6A1B9A';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, -14, 98, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = '#26212E';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, -34, 92, Math.PI * 1.05, Math.PI * 1.95);
      ctx.quadraticCurveTo(40, -76, 0, -64);
      ctx.quadraticCurveTo(-40, -76, -90, -34);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
    ctx.restore();

    if (visualEffect && visualEffect !== 'none' && visualEffect !== 'shock_lines') {
      drawVisualEffect(ctx, visualEffect, x, y - 105 * scale, t);
    }
  }

  function drawChibiCharacter(ctx, opts = {}) {
    const {
      x = 540,
      y = 1090,
      scale = 1.18,
      sceneIndex = 0,
      sceneStart = 0,
      cameraAngle = 'medium_shot',
      visualEffect = 'none',
      expression = 'happy',
      pose = 'idle',
      actorRole = 'main',
      activeSpeaker = 'main',
      npcCostume = 'warga',
      npcExpression = 'happy',
      npcPose = 'idle',
      heldItem = 'none',
      words = [],
      isSpeaking = false,
      focusActor = 'auto',
      enterFrom = 'none',
      cameraMove = 'none',
      sceneEnd = null,
      prevCameraAngle = null,
      punchAt = -1,
      shakeAt = -1,
      t = 0,
    } = opts;

    const elapsed = Math.max(0, t - Number(sceneStart || 0));
    const cam0 = getSmoothedCamera(sceneIndex, sceneStart, t, cameraAngle, scale, y, prevCameraAngle);
    const durScene = Math.max(0.5, Number(sceneEnd != null ? sceneEnd : sceneStart + 4) - Number(sceneStart || 0));
    const mv = getCameraMove(cameraMove, elapsed / durScene);
    const pn = getPunch(t, punchAt);
    const cam = { scale: cam0.scale * mv.scaleMul * pn, y: cam0.y, rot: cam0.rot };
    const camDx = mv.dx;
    const speakingNow = isCurrentlySpeaking(words, t, isSpeaking);
    const npcStyle = NPC_PRESETS[npcCostume] || NPC_PRESETS.warga;

    // Screen shake saat shock_lines / panic di 0.28 detik pertama
    const hasShake = (visualEffect === 'shock_lines' || expression === 'panic' || npcExpression === 'panic') && elapsed < 0.28;
    const kShake = shakeAt >= 0 && t >= shakeAt && t - shakeAt < 0.28 ? (t - shakeAt) : -1;
    const shakeX = hasShake ? Math.sin(elapsed * 95) * 11 * (1 - elapsed / 0.28) + camDx
      : kShake >= 0 ? Math.sin(kShake * 95) * 11 * (1 - kShake / 0.28) + camDx : camDx;
    const shakeY = hasShake ? Math.cos(elapsed * 85) * 7 * (1 - elapsed / 0.28)
      : kShake >= 0 ? Math.cos(kShake * 85) * 7 * (1 - kShake / 0.28) : 0;

    // Animasi masuk (walk-in) opsional dari kiri/kanan
    const enterEase = 1 - Math.pow(1 - Math.min(1, elapsed / 0.38), 3);
    const slideOffset = enterFrom === 'left'
      ? -320 * (1 - enterEase)
      : enterFrom === 'right'
        ? 320 * (1 - enterEase)
        : 0;

    if (actorRole === 'npc') {
      drawSingleActor(ctx, {
        x: x + shakeX + slideOffset,
        y: cam.y + shakeY,
        scale: cam.scale,
        rot: cam.rot,
        visualEffect,
        expression: npcExpression || expression,
        pose: npcPose || pose,
        heldItem,
        lookDir: 0,
        hat: npcStyle.hat,
        hatColor: npcStyle.hatColor,
        glasses: npcStyle.glasses,
        mustache: npcStyle.mustache,
        suitColor: npcStyle.suitColor,
        shirtColor: npcStyle.shirtColor,
        tieColor: npcStyle.tieColor,
        vestStripe: npcStyle.vestStripe,
        speakingNow,
        blinkPhase: 0.7,
        t,
        facing: -1,
      });
      return;
    }

    if (actorRole === 'both') {
      const mainSpeaks = speakingNow && (activeSpeaker === 'main' || activeSpeaker === 'both');
      const npcSpeaks = speakingNow && (activeSpeaker === 'npc' || activeSpeaker === 'both');
      const fxOnNpc = activeSpeaker === 'npc';

      // Zoom fokus dinamis saat close_up pada mode 2 aktor
      const isClose = cameraAngle === 'close_up';
      const targetFocus = focusActor === 'auto' ? activeSpeaker : focusActor;
      const focusShiftX = isClose
        ? (targetFocus === 'main' ? 165 : targetFocus === 'npc' ? -165 : 0)
        : 0;

      const mainBoost = isClose && targetFocus === 'main' ? 1.08 : 1.0;
      const npcBoost = isClose && targetFocus === 'npc' ? 1.08 : 1.0;

      drawSingleActor(ctx, {
        x: 335 + focusShiftX + shakeX + (enterFrom === 'left' ? slideOffset : 0),
        y: cam.y + 10 + shakeY,
        scale: cam.scale * 0.92 * mainBoost,
        rot: cam.rot * 0.7,
        visualEffect: fxOnNpc ? 'none' : visualEffect,
        expression,
        pose,
        heldItem: activeSpeaker === 'npc' ? 'none' : heldItem,
        lookDir: 1,
        hat: 'fedora',
        glasses: false,
        mustache: true,
        suitColor: '#282538',
        shirtColor: '#FFFFFF',
        tieColor: '#C62828',
        vestStripe: false,
        speakingNow: mainSpeaks,
        blinkPhase: 0.2,
        t,
        facing: 1,
      });

      drawSingleActor(ctx, {
        x: 745 + focusShiftX + shakeX + (enterFrom === 'right' ? slideOffset : 0),
        y: cam.y + 10 + shakeY,
        scale: cam.scale * 0.92 * npcBoost,
        rot: cam.rot * 0.7,
        visualEffect: fxOnNpc ? visualEffect : 'none',
        expression: npcExpression || 'shock',
        pose: npcPose || 'idle',
        heldItem: activeSpeaker === 'npc' ? heldItem : 'none',
        lookDir: -1,
        hat: npcStyle.hat,
        hatColor: npcStyle.hatColor,
        glasses: npcStyle.glasses,
        mustache: npcStyle.mustache,
        suitColor: npcStyle.suitColor,
        shirtColor: npcStyle.shirtColor,
        tieColor: npcStyle.tieColor,
        vestStripe: npcStyle.vestStripe,
        speakingNow: npcSpeaks,
        blinkPhase: 1.5,
        t,
        facing: -1,
      });
      return;
    }

    drawSingleActor(ctx, {
      x: x + shakeX + slideOffset,
      y: cam.y + shakeY,
      scale: cam.scale,
      rot: cam.rot,
      visualEffect,
      expression,
      pose,
      heldItem,
      lookDir: 0,
      hat: 'fedora',
      glasses: false,
      mustache: true,
      suitColor: '#282538',
      shirtColor: '#FFFFFF',
      tieColor: '#C62828',
      vestStripe: false,
      speakingNow,
      blinkPhase: 0.3,
      t,
      facing: 1,
    });
  }

  function drawRubberStamp(ctx, text = 'TERBUKTI', x = 580, y = 440, angleDeg = -9, progress = 1, color = '#C62828') {
    const p = Math.max(0, Math.min(1, progress));
    const slam = p < 0.25 ? 2.3 - (p / 0.25) * 1.3 : 1.0;
    const shakeX = p >= 0.25 && p < 0.42 ? Math.sin(p * 120) * 10 : 0;

    // Kunci posisi agar tidak pernah terpotong tepi atas/samping layar
    const safeX = Math.max(280, Math.min(800, x));
    const safeY = Math.max(300, Math.min(820, y));

    ctx.save();
    ctx.translate(safeX + shakeX, safeY);
    ctx.rotate((angleDeg * Math.PI) / 180);
    ctx.scale(slam, slam);
    ctx.globalAlpha = Math.min(1, p * 5);

    const label = String(text || 'TERBUKTI').toUpperCase();
    ctx.font = '900 94px "Arial Black", Impact, sans-serif';
    const tw = Math.max(320, Math.min(840, ctx.measureText(label).width + 86));
    const th = 148;

    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.strokeStyle = color;
    ctx.lineWidth = 12;
    roundRectPath(ctx, -tw / 2, -th / 2, tw, th, 20);
    ctx.fill();
    ctx.stroke();

    ctx.lineWidth = 4;
    roundRectPath(ctx, -tw / 2 + 16, -th / 2 + 16, tw - 32, th - 32, 12);
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, 6);
    ctx.restore();
  }

  function drawNameplate(ctx, text, x = 540, y = 460, progress = 1) {
    const p = Math.max(0, Math.min(1, progress));
    const sc = p < 0.2 ? (p / 0.2) * 1.08 : 1.0;
    const safeY = Math.max(260, Math.min(820, y));

    ctx.save();
    ctx.translate(x, safeY);
    ctx.scale(sc, sc);

    const label = String(text || '').toUpperCase();
    if (!label) {
      ctx.restore();
      return;
    }
    ctx.font = '900 54px "Arial Black", sans-serif';
    const tw = Math.max(360, Math.min(900, ctx.measureText(label).width + 90));
    const th = 104;

    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6;
    roundRectPath(ctx, -tw / 2, -th / 2, tw, th, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = INK;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, 4);
    ctx.restore();
  }

  function drawIdeaBulb(ctx, x = 420, y = 580, t = 0, progress = 1) {
    const p = Math.max(0, Math.min(1, progress));
    const sc = p < 0.25 ? (p / 0.25) * 1.15 : 1 + Math.sin(t * 8) * 0.04;

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sc, sc);

    ctx.strokeStyle = '#FFD54F';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI * 0.85 + (i * Math.PI * 0.7) / 6;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 78, Math.sin(a) * 78);
      ctx.lineTo(Math.cos(a) * 108, Math.sin(a) * 108);
      ctx.stroke();
    }

    ctx.fillStyle = '#FFF176';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, -10, 56, Math.PI * 0.75, Math.PI * 0.25);
    ctx.lineTo(26, 52);
    ctx.lineTo(-26, 52);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#90A4AE';
    roundRectPath(ctx, -24, 52, 48, 28, 8);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawQuestionMarks(ctx, x = 540, y = 560, t = 0) {
    const offsets = [
      { dx: -200, dy: 20, size: 84, phase: 0 },
      { dx: 0, dy: -35, size: 102, phase: 1.5 },
      { dx: 200, dy: 15, size: 84, phase: 3.0 },
    ];
    ctx.save();
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    offsets.forEach((o) => {
      const bob = Math.sin(t * 5 + o.phase) * 12;
      ctx.font = `900 ${o.size}px "Arial Black", sans-serif`;
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 14;
      ctx.strokeText('?', x + o.dx, y + o.dy + bob);
      ctx.fillStyle = INK;
      ctx.fillText('?', x + o.dx, y + o.dy + bob);
    });
    ctx.restore();
  }

  function drawSpotlightStat(ctx, bigValue = '100%', subLabel = '', progress = 1) {
    const p = Math.max(0, Math.min(1, progress));
    const sc = p < 0.25 ? 0.5 + (p / 0.25) * 0.55 : 1.0;

    ctx.save();
    ctx.translate(540, 500);
    ctx.scale(sc, sc);

    ctx.font = '900 144px "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 16;
    ctx.strokeStyle = INK;
    ctx.strokeText(String(bigValue), 0, 0);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(String(bigValue), 0, 0);

    if (subLabel) {
      ctx.font = '900 52px "Arial Black", sans-serif';
      ctx.lineWidth = 10;
      ctx.strokeText(String(subLabel).toUpperCase(), 0, 82);
      ctx.fillStyle = '#FFD54F';
      ctx.fillText(String(subLabel).toUpperCase(), 0, 82);
    }
    ctx.restore();
  }

  function drawPadlock(ctx, label = 'TERKUNCI', x = 540, y = 520, progress = 1) {
    const p = Math.max(0, Math.min(1, progress));
    const dropY = p < 0.25 ? -300 + (p / 0.25) * (y + 300) : y;

    ctx.save();
    ctx.translate(x, dropY);
    ctx.strokeStyle = '#B0BEC5';
    ctx.lineWidth = 34;
    ctx.beginPath();
    ctx.arc(0, -85, 86, Math.PI, 0);
    ctx.stroke();

    ctx.strokeStyle = INK;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(0, -85, 103, Math.PI, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -85, 69, Math.PI, 0);
    ctx.stroke();

    ctx.fillStyle = '#FBC02D';
    roundRectPath(ctx, -145, -85, 290, 240, 34);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(0, 12, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-12, 22);
    ctx.lineTo(12, 22);
    ctx.lineTo(18, 76);
    ctx.lineTo(-18, 76);
    ctx.closePath();
    ctx.fill();

    if (label) {
      ctx.font = '900 44px "Arial Black", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(label).toUpperCase(), 0, 130);
    }

    drawSparkle(ctx, 135, -35, 18);
    drawSparkle(ctx, -140, 85, 16);
    ctx.restore();
  }

  // =========================================================================
  // 4 BLOK VISUAL PARAMETRIK PERMANEN (ALA VICTOR LUSTIG INFOGRAFIS)
  // =========================================================================

  // 1. Dinding Grid Kartu Beruntun (contoh: 12 kartu DITOLAK / UTANG / BUKTI)
  function drawGridWall(ctx, label = 'TERBUKTI', count = 12, progress = 1, accentColor = '#D32F2F') {
    const total = Math.max(4, Math.min(16, Number(count || 12)));
    const cols = 4;
    const rows = Math.ceil(total / cols);
    const cardW = 215;
    const cardH = 148;
    const gapX = 24;
    const gapY = 22;
    const gridW = cols * cardW + (cols - 1) * gapX;
    const startX = (1080 - gridW) / 2;
    const startY = 235;

    ctx.save();
    for (let i = 0; i < total; i++) {
      const threshold = (i / total) * 0.72;
      if (progress < threshold) continue;
      const itemP = Math.min(1, (progress - threshold) / 0.16);
      const popScale = itemP < 0.6 ? (itemP / 0.6) * 1.12 : 1.12 - ((itemP - 0.6) / 0.4) * 0.12;

      const r = Math.floor(i / cols);
      const c = i % cols;
      const cx = startX + c * (cardW + gapX) + cardW / 2;
      const cy = startY + r * (cardH + gapY) + cardH / 2;
      const tilt = ((i % 3) - 1) * 0.04;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(tilt);
      ctx.scale(popScale, popScale);

      ctx.fillStyle = '#FFFDF7';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4.5;
      roundRectPath(ctx, -cardW / 2, -cardH / 2, cardW, cardH, 12);
      ctx.fill();
      ctx.stroke();

      // Garis teks mini di kartu
      ctx.fillStyle = '#CFD8DC';
      ctx.fillRect(-cardW / 2 + 18, -cardH / 2 + 18, cardW - 36, 12);
      ctx.fillRect(-cardW / 2 + 18, -cardH / 2 + 38, (cardW - 36) * 0.7, 10);

      // Stempel label di tengah kartu
      ctx.strokeStyle = accentColor;
      ctx.lineWidth = 3.5;
      roundRectPath(ctx, -cardW / 2 + 14, 2, cardW - 28, 48, 8);
      ctx.stroke();

      ctx.fillStyle = accentColor;
      ctx.font = '900 24px "Arial Black", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(label).toUpperCase().slice(0, 12), 0, 27);
      ctx.restore();
    }
    ctx.restore();
  }

  // 2. Penghitung Angka Animasi + Tumpukan Objek (contoh: 15.000 -> 150.000 RUPIAH)
  function drawAnimatedCounter(ctx, startVal = 0, endVal = 100, unit = 'RUPIAH', stackType = 'money', progress = 1) {
    const p = Math.max(0, Math.min(1, progress));
    const ease = 1 - Math.pow(1 - p, 2.5);
    const currentVal = Math.round(Number(startVal) + (Number(endVal) - Number(startVal)) * ease);
    const formatted = currentVal.toLocaleString('id-ID');

    ctx.save();
    // Panel Kartu Infografis Atas
    ctx.fillStyle = '#1B1426';
    roundRectPath(ctx, 110, 220, 860, 430, 24);
    ctx.fill();
    ctx.strokeStyle = '#FFD54F';
    ctx.lineWidth = 7;
    ctx.stroke();

    // Tumpukan objek di sisi kiri kartu
    const stackCount = Math.max(1, Math.min(8, Math.ceil(ease * 8)));
    for (let s = 0; s < stackCount; s++) {
      const sy = 565 - s * 36;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      if (stackType === 'coin') {
        ctx.fillStyle = '#FFD54F';
        ctx.beginPath();
        ctx.ellipse(245, sy, 68, 22, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (stackType === 'cup') {
        ctx.fillStyle = '#FF8A65';
        roundRectPath(ctx, 195, sy - 16, 95, 32, 8);
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillStyle = '#66BB6A';
        roundRectPath(ctx, 175, sy - 14, 140, 28, 7);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#E8F5E9';
        ctx.fillRect(225, sy - 8, 40, 16);
      }
    }

    // Angka besar di sisi kanan kartu
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = formatted.length > 7 ? '900 84px "Arial Black", sans-serif' : '900 104px "Arial Black", sans-serif';
    ctx.fillText(formatted, 635, 405);

    ctx.fillStyle = '#FFD54F';
    ctx.font = '900 42px "Arial Black", sans-serif';
    ctx.fillText(String(unit || '').toUpperCase(), 635, 505);

    drawSparkle(ctx, 895, 285, 22, '#FFF59D');
    ctx.restore();
  }

  // 3. Split Screen Perbandingan 2 Situasi (Atas vs Bawah)
  function drawSplitScreen(ctx, topLabel = 'EKSPEKTASI', bottomLabel = 'REALITA', topColor = '#1E88E5', bottomColor = '#D32F2F', progress = 1) {
    const p = Math.max(0, Math.min(1, progress));
    const slide = 1 - Math.pow(1 - Math.min(1, p / 0.35), 3);

    ctx.save();
    // Panel Atas
    ctx.save();
    ctx.translate(-1080 * (1 - slide), 0);
    ctx.fillStyle = topColor;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6;
    roundRectPath(ctx, 90, 210, 900, 195, 20);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 46px "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(topLabel).toUpperCase(), 540, 308);
    ctx.restore();

    // Lencana VS di tengah
    ctx.fillStyle = '#FFD54F';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(540, 425, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.font = '900 32px "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('VS', 540, 427);

    // Panel Bawah
    ctx.save();
    ctx.translate(1080 * (1 - slide), 0);
    ctx.fillStyle = bottomColor;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6;
    roundRectPath(ctx, 90, 445, 900, 195, 20);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 46px "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(bottomLabel).toUpperCase(), 540, 543);
    ctx.restore();

    ctx.restore();
  }

  // 4. Balon Pikiran / Rencana di Atas Kepala Karakter
  function drawThoughtCloud(ctx, label = 'RENCANA JITU', iconType = 'bulb', x = 540, y = 450, t = 0, progress = 1) {
    const p = Math.max(0, Math.min(1, progress));
    const sc = p < 0.25 ? (p / 0.25) * 1.08 : 1 + Math.sin(t * 4) * 0.02;

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sc, sc);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5;

    // Gelembung penghubung kecil menuju kepala karakter
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(-45, 165, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-25, 125, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Awan pikiran utama
    roundRectPath(ctx, -230, -90, 460, 180, 75);
    ctx.fill();
    ctx.stroke();

    if (iconType === 'dollar') {
      ctx.fillStyle = '#2E7D32';
      ctx.font = '900 56px "Arial Black", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('$$$', 0, -28);
    } else if (iconType === 'alert') {
      ctx.fillStyle = '#D32F2F';
      ctx.font = '900 56px "Arial Black", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!!!', 0, -28);
    } else {
      drawSparkle(ctx, 0, -32, 24, '#FFD54F');
    }

    ctx.fillStyle = INK;
    ctx.font = '900 34px "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(label || '').toUpperCase().slice(0, 18), 0, 32);
    ctx.restore();
  }

  // Garis progres tipis di tepi bawah video untuk mendorong tonton sampai habis
  function drawProgressBar(ctx, currentTime = 0, totalDuration = 30, W = 1080, H = 1920) {
    const dur = Math.max(0.5, Number(totalDuration || 30));
    const ratio = Math.max(0, Math.min(1, Number(currentTime || 0) / dur));
    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.fillRect(0, H - 10, W, 10);
    ctx.fillStyle = '#FFD54F';
    ctx.fillRect(0, H - 10, W * ratio, 10);
    ctx.restore();
  }

  function drawTornPaperSubtitle(ctx, words = [], currentTime = 0, W = 1080, y = 1480) {
    let wordList = words;
    if (typeof wordList === 'string' && wordList.trim().length > 0) {
      wordList = wordList.trim().split(/\s+/).map((w) => ({ word: w, start: -1, end: -1 }));
    }
    if (!Array.isArray(wordList) || wordList.length === 0) return;

    // Kelompokkan per 4 kata, tapi gabungkan sisa 1 kata yatim ke halaman sebelumnya
    const CHUNK_SIZE = 4;
    const chunks = [];
    for (let i = 0; i < wordList.length; i += CHUNK_SIZE) {
      chunks.push(wordList.slice(i, i + CHUNK_SIZE));
    }
    if (chunks.length > 1 && chunks[chunks.length - 1].length === 1) {
      const orphan = chunks.pop()[0];
      chunks[chunks.length - 1].push(orphan);
    }

    let activePage = 0;
    for (let p = 0; p < chunks.length; p++) {
      const firstStart = Number(chunks[p][0]?.start ?? -1);
      if (firstStart >= 0 && currentTime >= firstStart - 0.04) {
        activePage = p;
      }
    }
    const visibleWords = chunks[activePage] || chunks[0];

    ctx.save();
    let fontSize = 50;
    const gap = 16;
    ctx.font = `900 ${fontSize}px "Arial Black", Georgia, sans-serif`;
    ctx.textBaseline = 'middle';

    const measureAll = () =>
      visibleWords
        .map((item) => {
          const txt = String(item.word || '').trim().toUpperCase();
          return {
            txt,
            start: Number(item.start ?? -1),
            end: Number(item.end ?? -1),
            w: ctx.measureText(txt).width,
          };
        })
        .filter((m) => m.txt.length > 0);

    let measured = measureAll();
    if (measured.length === 0) {
      ctx.restore();
      return;
    }

    let totalTextW = measured.reduce((acc, m) => acc + m.w, 0) + gap * (measured.length - 1);
    const maxAllowedW = W - 180;
    if (totalTextW > maxAllowedW) {
      fontSize = Math.max(28, Math.floor(fontSize * (maxAllowedW / totalTextW)));
      ctx.font = `900 ${fontSize}px "Arial Black", Georgia, sans-serif`;
      measured = measureAll();
      totalTextW = measured.reduce((acc, m) => acc + m.w, 0) + gap * (measured.length - 1);
    }

    const stripW = Math.min(W - 84, Math.max(340, totalTextW + 84));
    const stripH = 104;
    const left = (W - stripW) / 2;
    const top = y - stripH / 2;

    ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 6;
    ctx.fillStyle = '#FAF7F0';

    ctx.beginPath();
    ctx.moveTo(left + 8, top);
    ctx.lineTo(left + stripW - 8, top + 2);
    const teeth = 12;
    for (let i = 1; i <= teeth; i++) {
      const ty = top + (stripH / teeth) * i;
      const jag = i % 2 === 0 ? 7 : -5;
      ctx.lineTo(left + stripW + jag, ty);
    }
    ctx.lineTo(left + 8, top + stripH - 2);
    for (let i = teeth - 1; i >= 0; i--) {
      const ty = top + (stripH / teeth) * i;
      const jag = i % 2 === 0 ? -7 : 5;
      ctx.lineTo(left + jag, ty);
    }
    ctx.closePath();
    ctx.fill();

    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = 'rgba(27, 20, 38, 0.25)';
    ctx.lineWidth = 2;
    ctx.stroke();

    let cursorX = (W - totalTextW) / 2;
    measured.forEach((m) => {
      const isActive = m.start >= 0 && currentTime >= m.start - 0.03 && currentTime <= m.end + 0.08;
      ctx.fillStyle = isActive ? '#D62828' : '#1B1426';
      ctx.fillText(m.txt, cursorX, y + 2);
      cursorX += m.w + gap;
    });

    ctx.restore();
  }

  const exportsMap = {
    drawSparkle,
    drawCartoonBackdrop,
    drawVisualEffect,
    drawChibiCharacter,
    drawRubberStamp,
    drawNameplate,
    drawIdeaBulb,
    drawQuestionMarks,
    drawSpotlightStat,
    drawPadlock,
    drawGridWall,
    drawAnimatedCounter,
    drawSplitScreen,
    drawThoughtCloud,
    drawProgressBar,
    resolveBeat,
    getCameraMove,
    getPunch,
    drawSceneTransition,
    getWordTriggerProgress,
    drawTornPaperSubtitle,
  };

  if (typeof window !== 'undefined') Object.assign(window, exportsMap);
  if (typeof globalThis !== 'undefined') Object.assign(globalThis, exportsMap);
})();
