// scripts/cartoon_kit.js
// 2D Chibi Flat-Vector Cartoon Engine v4.3 (beats, camera_move, punch, transisi, 74 ikon kontekstual via scene.visuals)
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
    ibu_hijab: { suitColor: '#EC407A', shirtColor: '#FCE4EC', tieColor: '#F8BBD0', hat: 'hijab', hatColor: '#AD1457', mustache: false, glasses: false, vestStripe: false },
    bapak_peci: { suitColor: '#6D4C41', shirtColor: '#FFF8E1', tieColor: '#BF360C', hat: 'peci', hatColor: '#1B1B1B', mustache: true, glasses: false, vestStripe: false },
    anak_kacamata: { suitColor: '#42A5F5', shirtColor: '#E3F2FD', tieColor: '#1565C0', hat: 'none', hatColor: '#263238', mustache: false, glasses: true, vestStripe: false },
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

    // ---- Latar baru v5: parkiran, angkot, kampus, mall, kamar mandi ----
    if (theme === 'parking_lot') {
      ctx.strokeStyle = INK; ctx.lineWidth = 5;
      ctx.fillStyle = '#B0BEC5'; ctx.fillRect(0, 0, W, 830);
      ctx.fillStyle = '#90A4AE'; ctx.fillRect(0, 0, W, 140);
      for (let i = 0; i < 4; i++) { ctx.fillStyle = '#FFF59D'; roundRectPath(ctx, 90 + i * 280, 40, 150, 26, 10); ctx.fill(); ctx.stroke(); }
      [[150, 'P1'], [900, 'P2']].forEach(([x, label]) => {
        ctx.fillStyle = '#78909C'; ctx.fillRect(x - 60, 140, 120, 690); ctx.strokeRect(x - 60, 140, 120, 690);
        for (let k = 0; k < 6; k++) { ctx.fillStyle = k % 2 ? '#212121' : '#FDD835'; ctx.fillRect(x - 60, 610 + k * 36, 120, 36); }
        ctx.fillStyle = '#FFFFFF'; ctx.font = '900 56px "Arial Black", sans-serif'; ctx.textAlign = 'center'; ctx.fillText(label, x, 290);
      });
      ctx.fillStyle = '#1565C0'; roundRectPath(ctx, 380, 190, 320, 120, 16); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#FFFFFF'; ctx.font = '900 64px "Arial Black", sans-serif'; ctx.textAlign = 'center'; ctx.fillText('PARKIR', 540, 272);
      const carBody = (x, y, c) => {
        ctx.fillStyle = c; roundRectPath(ctx, x, y + 60, 250, 90, 22); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x + 40, y + 62); ctx.lineTo(x + 75, y + 8); ctx.lineTo(x + 175, y + 8); ctx.lineTo(x + 215, y + 62); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#BBDEFB'; ctx.fillRect(x + 82, y + 18, 40, 40); ctx.fillRect(x + 130, y + 18, 40, 40);
        ctx.fillStyle = '#263238'; ctx.beginPath(); ctx.arc(x + 62, y + 150, 24, 0, Math.PI * 2); ctx.arc(x + 188, y + 150, 24, 0, Math.PI * 2); ctx.fill();
      };
      carBody(250, 500, '#E53935'); carBody(600, 500, '#43A047');
      ctx.fillStyle = '#78909C'; ctx.fillRect(-5, 830, W + 10, 490); ctx.strokeRect(-5, 830, W + 10, 14);
      ctx.fillStyle = '#FFFFFF';
      for (let i = 0; i < 7; i++) { ctx.fillRect(40 + i * 160, 960, 90, 12); ctx.fillRect(40 + i * 160, 1130, 90, 12); }
      ctx.fillStyle = '#607D8B'; ctx.fillRect(-5, 1320, W + 10, H - 1320 + 10); ctx.strokeRect(-5, 1320, W + 10, 26);
      ctx.restore(); return;
    }

    if (theme === 'angkot_inside') {
      ctx.strokeStyle = INK; ctx.lineWidth = 5;
      ctx.fillStyle = '#FFB74D'; ctx.fillRect(0, 0, W, 840);
      ctx.fillStyle = '#E65100'; ctx.fillRect(0, 0, W, 90); ctx.strokeRect(-5, 0, W + 10, 90);
      const off = (t * 140) % 360;
      ctx.save(); ctx.beginPath(); ctx.rect(110, 190, 860, 400); ctx.clip();
      ctx.fillStyle = '#81D4FA'; ctx.fillRect(110, 190, 860, 400);
      for (let i = -1; i < 4; i++) { const bx = 110 + i * 360 - off + 360; ctx.fillStyle = i % 2 ? '#B0BEC5' : '#CFD8DC'; ctx.fillRect(bx, 300 - (i % 2) * 40, 250, 290); ctx.strokeRect(bx, 300 - (i % 2) * 40, 250, 290); }
      ctx.restore();
      ctx.lineWidth = 9; roundRectPath(ctx, 110, 190, 860, 400, 16); ctx.stroke(); ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(540, 190); ctx.lineTo(540, 590); ctx.stroke();
      ctx.fillStyle = '#FFFFFF'; roundRectPath(ctx, 380, 108, 320, 56, 14); ctx.fill(); ctx.stroke();
      ctx.fillStyle = INK; ctx.font = '900 34px "Arial Black", sans-serif'; ctx.textAlign = 'center'; ctx.fillText('KIRI BANG!', 540, 148);
      ctx.fillStyle = '#B0BEC5'; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(60, 100); ctx.lineTo(1020, 100); ctx.stroke(); ctx.lineWidth = 5;
      [150, 450, 750].forEach((x) => { ctx.beginPath(); ctx.moveTo(x, 100); ctx.lineTo(x, 190); ctx.stroke(); ctx.strokeStyle = INK; ctx.beginPath(); ctx.arc(x, 214, 22, 0, Math.PI * 2); ctx.stroke(); });
      ctx.fillStyle = '#1976D2'; roundRectPath(ctx, -20, 760, 330, 200, 24); ctx.fill(); ctx.stroke(); roundRectPath(ctx, 770, 760, 330, 200, 24); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#546E7A'; ctx.fillRect(-5, 840, W + 10, 480); ctx.strokeRect(-5, 840, W + 10, 14);
      ctx.fillStyle = '#455A64'; for (let i = 0; i < 12; i++) ctx.fillRect(i * 100, 900, 12, 420);
      ctx.fillStyle = '#6D4C41'; ctx.fillRect(-5, 1320, W + 10, H - 1320 + 10); ctx.strokeRect(-5, 1320, W + 10, 26);
      ctx.restore(); return;
    }

    if (theme === 'campus') {
      ctx.strokeStyle = INK; ctx.lineWidth = 5;
      ctx.fillStyle = '#81D4FA'; ctx.fillRect(0, 0, W, 840);
      ctx.fillStyle = '#FFF176'; ctx.beginPath(); ctx.arc(900, 140, 52, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#FFFFFF'; [[170, 130], [560, 90]].forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x, y, 34, 0, Math.PI * 2); ctx.arc(x + 40, y + 6, 28, 0, Math.PI * 2); ctx.arc(x - 38, y + 8, 26, 0, Math.PI * 2); ctx.fill(); });
      ctx.fillStyle = '#EFEBE9'; roundRectPath(ctx, 140, 260, 800, 570, 10); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#6D4C41'; ctx.beginPath(); ctx.moveTo(110, 270); ctx.lineTo(540, 160); ctx.lineTo(970, 270); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#FFFFFF'; ctx.font = '900 48px "Arial Black", sans-serif'; ctx.textAlign = 'center'; ctx.fillText('KAMPUS', 540, 262);
      [190, 340, 640, 790].forEach((x) => { ctx.fillStyle = '#B3E5FC'; roundRectPath(ctx, x, 340, 100, 150, 8); ctx.fill(); ctx.stroke(); roundRectPath(ctx, x, 560, 100, 150, 8); ctx.fill(); ctx.stroke(); });
      ctx.fillStyle = '#8D6E63'; roundRectPath(ctx, 440, 560, 200, 270, 10); ctx.fill(); ctx.stroke();
      [[70, 640], [1010, 660]].forEach(([x, y]) => { ctx.fillStyle = '#6D4C41'; ctx.fillRect(x - 16, y, 32, 190); ctx.strokeRect(x - 16, y, 32, 190); ctx.fillStyle = '#2E7D32'; ctx.beginPath(); ctx.arc(x, y - 20, 90, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); });
      ctx.fillStyle = '#66BB6A'; ctx.fillRect(-5, 830, W + 10, 490); ctx.strokeRect(-5, 830, W + 10, 14);
      ctx.fillStyle = '#D7CCC8'; ctx.beginPath(); ctx.moveTo(430, 830); ctx.lineTo(650, 830); ctx.lineTo(900, 1320); ctx.lineTo(180, 1320); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#4CAF50'; ctx.fillRect(-5, 1320, W + 10, H - 1320 + 10); ctx.strokeRect(-5, 1320, W + 10, 26);
      ctx.restore(); return;
    }

    if (theme === 'mall') {
      ctx.strokeStyle = INK; ctx.lineWidth = 5;
      ctx.fillStyle = '#F3E5F5'; ctx.fillRect(0, 0, W, 840);
      ctx.fillStyle = '#CE93D8'; ctx.fillRect(0, 0, W, 110); ctx.strokeRect(-5, 0, W + 10, 110);
      for (let i = 0; i < 5; i++) { ctx.fillStyle = '#FFF59D'; ctx.beginPath(); ctx.arc(110 + i * 215, 60, 22, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
      const shops = [[40, '#EF5350', 'SALE'], [400, '#42A5F5', 'CAFE'], [760, '#FFA726', 'FASHION']];
      shops.forEach(([x, c, label]) => {
        ctx.fillStyle = c; roundRectPath(ctx, x, 180, 300, 80, 12); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#FFFFFF'; ctx.font = '900 44px "Arial Black", sans-serif'; ctx.textAlign = 'center'; ctx.fillText(label, x + 150, 238);
        ctx.fillStyle = '#E1F5FE'; roundRectPath(ctx, x, 280, 300, 540, 10); ctx.fill(); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.moveTo(x + 30, 280); ctx.lineTo(x + 90, 280); ctx.lineTo(x + 20, 820); ctx.lineTo(x - 10, 820); ctx.closePath(); ctx.fill();
        ctx.fillStyle = c; ctx.fillRect(x + 90, 560, 120, 260); ctx.strokeRect(x + 90, 560, 120, 260);
      });
      ctx.fillStyle = '#E1BEE7'; ctx.fillRect(-5, 840, W + 10, 480); ctx.strokeRect(-5, 840, W + 10, 14);
      ctx.strokeStyle = 'rgba(27,20,38,0.22)'; ctx.lineWidth = 3;
      for (let i = 0; i < 9; i++) { ctx.beginPath(); ctx.moveTo(i * 150, 850); ctx.lineTo(i * 150 - 220 + 110, 1320); ctx.stroke(); }
      for (let j = 0; j < 4; j++) { ctx.beginPath(); ctx.moveTo(0, 940 + j * 100); ctx.lineTo(W, 940 + j * 100); ctx.stroke(); }
      ctx.strokeStyle = INK; ctx.lineWidth = 5;
      ctx.fillStyle = '#CE93D8'; ctx.fillRect(-5, 1320, W + 10, H - 1320 + 10); ctx.strokeRect(-5, 1320, W + 10, 26);
      ctx.restore(); return;
    }

    if (theme === 'bathroom') {
      ctx.strokeStyle = INK; ctx.lineWidth = 5;
      ctx.fillStyle = '#E1F5FE'; ctx.fillRect(0, 0, W, 840);
      ctx.strokeStyle = 'rgba(27,20,38,0.14)'; ctx.lineWidth = 3;
      for (let i = 1; i < 9; i++) { ctx.beginPath(); ctx.moveTo(i * 120, 0); ctx.lineTo(i * 120, 840); ctx.stroke(); }
      for (let j = 1; j < 8; j++) { ctx.beginPath(); ctx.moveTo(0, j * 105); ctx.lineTo(W, j * 105); ctx.stroke(); }
      ctx.strokeStyle = INK; ctx.lineWidth = 5;
      // cermin persegi berbingkai
      ctx.fillStyle = '#FFFFFF'; roundRectPath(ctx, 120, 200, 300, 380, 26); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#B3E5FC'; roundRectPath(ctx, 142, 222, 256, 336, 16); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ctx.moveTo(180, 250); ctx.lineTo(230, 250); ctx.lineTo(170, 400); ctx.lineTo(150, 400); ctx.closePath(); ctx.fill();
      // shower head + air jatuh
      ctx.fillStyle = '#B0BEC5'; ctx.beginPath(); ctx.arc(760, 220, 60, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(760, 200); ctx.lineTo(760, 120); ctx.stroke();
      ctx.fillStyle = '#4FC3F7'; for (let k = 0; k < 6; k++) { const dy = ((t * 1.2 + k * 0.17) % 1) * 400; ctx.fillRect(722 + k * 12, 240 + dy, 5, 22); }
      // wastafel
      ctx.fillStyle = '#FFFFFF'; roundRectPath(ctx, 640, 640, 260, 120, 22); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#B0BEC5'; ctx.fillRect(748, 600, 24, 40); ctx.strokeRect(748, 600, 24, 40);
      // handuk digantung di kait
      ctx.fillStyle = '#B0BEC5'; ctx.beginPath(); ctx.arc(90, 600, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#EC407A'; roundRectPath(ctx, 58, 608, 64, 150, 8); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#CFD8DC'; ctx.fillRect(-5, 840, W + 10, 480); ctx.strokeRect(-5, 840, W + 10, 14);
      ctx.fillStyle = 'rgba(27,20,38,0.06)';
      for (let r = 0; r < 6; r++) for (let c = 0; c < 10; c++) if ((r + c) % 2 === 0) ctx.fillRect(c * 110, 860 + r * 80, 110, 80);
      ctx.fillStyle = '#90A4AE'; ctx.fillRect(-5, 1320, W + 10, H - 1320 + 10); ctx.strokeStyle = INK; ctx.strokeRect(-5, 1320, W + 10, 26);
      ctx.restore(); return;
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
      sway = 0,
    } = opts;

    const bob = Math.sin(t * 6) * 1.4; // goyang badan kecil saja; kaki harus terasa menapak
    const talkNod = speakingNow ? Math.sin(t * 18) * 3.5 : Math.sin(t * 3 + blinkPhase) * 1.2;
    const bodyLean = expression === 'panic' || expression === 'shock'
      ? Math.sin(t * 16) * 0.03
      : (expression === 'laugh' || pose === 'laugh_hold')
        ? Math.sin(t * 22) * 0.035
        : expression === 'cry'
          ? Math.sin(t * 14) * 0.02
          : pose === 'slump'
            ? 0.09 * facing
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
    } else if (effectivePose === 'facepalm') {
      drawArm(-1, 0.32, 0.15);
      // lengan kanan digambar di overlay kepala agar tangan benar-benar menyambung ke wajah
    } else if (effectivePose === 'cover_face') {
      drawArm(-1, 2.2, 0.5);
      drawArm(1, -2.2, -0.5);
    } else if (effectivePose === 'shrug') {
      drawArm(-1, 1.25, 0.8);
      drawArm(1, -1.25 + Math.sin(t * 5) * 0.05, -0.8);
    } else if (effectivePose === 'slump') {
      drawArm(-1, 0.06, 0);
      drawArm(1, -0.06, 0);
    } else if (effectivePose === 'laugh_hold') {
      drawArm(-1, -0.55, -0.85);
      drawArm(1, 0.55, 0.85);
    } else if (effectivePose === 'typing') {
      drawArm(-1, -0.62 + Math.sin(t * 12) * 0.03, -1.0);
      drawArm(1, 0.62 - Math.sin(t * 12 + 1) * 0.03, 1.0);
      ctx.save(); ctx.translate(0, 88); ctx.rotate(-0.08);
      ctx.fillStyle = '#263238'; ctx.lineWidth = 5; roundRectPath(ctx, -30, -46, 60, 92, 10); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#4FC3F7'; roundRectPath(ctx, -23, -36, 46, 68, 6); ctx.fill();
      ctx.fillStyle = '#FFFFFF'; ctx.fillRect(-16, -26 + (t * 20) % 8, 32, 5); ctx.fillRect(-16, -10 + (t * 20) % 8, 24, 5);
      ctx.restore();
    } else {
      drawArm(-1, 0.32 + Math.sin(t * 3) * 0.05, 0.15);
      drawArm(1, -0.32 - Math.sin(t * 3) * 0.05, -0.15, heldItem);
    }

    ctx.save();
    ctx.translate(0, -108 + talkNod);
    if (sway) { ctx.translate(0, 112); ctx.rotate(sway * 0.05); ctx.translate(0, -112); }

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
      if (expression === 'eyes_closed' || expression === 'relieved' || isBlinking) {
        ctx.strokeStyle = INK;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(0, 4, 22, Math.PI * 0.12, Math.PI * 0.88);
        ctx.stroke();
      } else if (expression === 'laugh') {
        ctx.strokeStyle = INK;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(0, 8, 22, Math.PI * 1.12, Math.PI * 1.88);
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
        ctx.arc(expression === 'shy' ? -facing * 9 : expression === 'confused' ? facing * 8 : localGaze, (expression === 'scheming' || expression === 'smug' || expression === 'sleepy') ? 3 : expression === 'confused' ? -6 : 0, pupilR, 0, Math.PI * 2);
        ctx.fill();

        if (expression === 'scheming' || expression === 'sweat_smile' || expression === 'smug' || expression === 'sleepy') {
          ctx.fillStyle = skinColor;
          ctx.beginPath();
          ctx.arc(0, expression === 'sleepy' ? 12 : 0, eyeR, Math.PI, 0);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }
      ctx.restore();
    };

    drawEye(-38);
    drawEye(38);

    if (glasses && expression !== 'eyes_closed' && expression !== 'relieved' && expression !== 'laugh') {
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
    } else if (expression === 'confused') {
      ctx.beginPath();
      ctx.moveTo(-60, -52); ctx.lineTo(-20, -44);
      ctx.moveTo(60, -34); ctx.lineTo(20, -46);
      ctx.stroke();
    } else if (expression === 'smug') {
      ctx.beginPath();
      ctx.moveTo(-58, -34); ctx.lineTo(-20, -36);
      ctx.moveTo(22, -54); ctx.lineTo(60, -62);
      ctx.stroke();
    } else if (expression === 'sleepy') {
      ctx.beginPath();
      ctx.moveTo(-58, -30); ctx.lineTo(-20, -32);
      ctx.moveTo(58, -30); ctx.lineTo(20, -32);
      ctx.stroke();
    } else if (expression === 'sad' || expression === 'cry' || expression === 'shy' || expression === 'panic' || expression === 'sweat_smile' || expression === 'eyes_closed') {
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
    if (expression === 'laugh') {
      ctx.fillStyle = '#B71C1C';
      ctx.beginPath();
      ctx.ellipse(0, 50, 30, 20 + Math.abs(Math.sin(t * 22)) * 10, 0, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#FF8A80';
      ctx.beginPath(); ctx.ellipse(0, 62, 15, 8, 0, 0, Math.PI * 2); ctx.fill();
    } else if (expression === 'cry') {
      ctx.fillStyle = '#8E2430';
      ctx.beginPath();
      ctx.ellipse(0, 56, 20, 12 + Math.abs(Math.sin(t * 9)) * 6, 0, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
    } else if (expression === 'confused') {
      ctx.beginPath();
      ctx.moveTo(-22, 56);
      ctx.bezierCurveTo(-10, 46, 2, 66, 14, 54);
      ctx.bezierCurveTo(20, 50, 24, 56, 26, 58);
      ctx.stroke();
    } else if (expression === 'smug') {
      ctx.beginPath();
      ctx.moveTo(-14, 54);
      ctx.quadraticCurveTo(10, 62, 30, 44);
      ctx.stroke();
    } else if (expression === 'shy') {
      ctx.beginPath();
      ctx.arc(0, 50, 13, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
    } else if (expression === 'sleepy') {
      ctx.fillStyle = '#8E2430';
      ctx.beginPath();
      ctx.ellipse(0, 54, 11 + Math.abs(Math.sin(t * 2)) * 5, 8 + Math.abs(Math.sin(t * 2)) * 9, 0, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
    } else if (expression === 'shock' || expression === 'panic') {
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

    if (expression === 'panic' || expression === 'shock' || expression === 'sweat_smile' || expression === 'relieved') {
      ctx.fillStyle = '#4FC3F7';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(82, -55);
      ctx.quadraticCurveTo(96, -34, 82, -26);
      ctx.quadraticCurveTo(68, -34, 82, -55);
      ctx.fill();
      ctx.stroke();
    }

    // ---- ekspresi/pose tambahan (v5): air mata, tanda tanya, zzz, blush, tangan di wajah ----
    if (expression === 'cry') {
      ctx.fillStyle = '#4FC3F7'; ctx.lineWidth = 3.5;
      [-38, 38].forEach((ex, i) => {
        const k = ((t * 1.6 + i * 0.4) % 1), ty = 10 + k * 70;
        ctx.globalAlpha = 1 - k * 0.6;
        ctx.beginPath(); ctx.moveTo(ex, ty); ctx.quadraticCurveTo(ex + 11, ty + 16, ex, ty + 22); ctx.quadraticCurveTo(ex - 11, ty + 16, ex, ty); ctx.fill(); ctx.stroke();
        ctx.fillRect(ex - 3, 14, 6, Math.max(0, k * 70 - 2));
        ctx.globalAlpha = 1;
      });
    }
    if (expression === 'shy') {
      ctx.fillStyle = 'rgba(239, 83, 80, 0.45)';
      ctx.beginPath(); ctx.ellipse(-56, 24, 28, 17, 0, 0, Math.PI * 2); ctx.ellipse(56, 24, 28, 17, 0, 0, Math.PI * 2); ctx.fill();
    }
    if (expression === 'confused') {
      ctx.save(); ctx.translate(82, -100 + Math.sin(t * 4) * 5); ctx.rotate(0.2);
      ctx.fillStyle = INK; ctx.font = '900 70px Arial Black, Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 8; ctx.strokeStyle = '#FFFFFF'; ctx.strokeText('?', 0, 0); ctx.fillText('?', 0, 0);
      ctx.restore(); ctx.strokeStyle = INK;
    }
    if (expression === 'sleepy') {
      ctx.fillStyle = INK; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.strokeStyle = '#FFFFFF';
      [0, 1, 2].forEach((i) => {
        const k = ((t * 0.7 + i / 3) % 1);
        ctx.globalAlpha = 1 - k; ctx.font = `900 ${26 + i * 10}px Arial Black, Arial, sans-serif`;
        ctx.lineWidth = 6; ctx.strokeText('Z', 80 + k * 30, -70 - k * 70); ctx.fillText('Z', 80 + k * 30, -70 - k * 70);
      });
      ctx.globalAlpha = 1; ctx.strokeStyle = INK;
    }
    if (effectivePose === 'facepalm' || effectivePose === 'cover_face') {
      // warna tangan sedikit lebih gelap dari wajah supaya terbaca sebagai tangan, bukan wajah kosong
      const darken = (hex, k) => {
        const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
        if (!m) return '#E8A98B';
        const n = parseInt(m[1], 16);
        const c = (v) => Math.max(0, Math.round(v * (1 - k)));
        return `rgb(${c((n >> 16) & 255)}, ${c((n >> 8) & 255)}, ${c(n & 255)})`;
      };
      const hand = (hx, hy, r) => {
        ctx.fillStyle = darken(skinColor, 0.14); ctx.lineWidth = 6; ctx.strokeStyle = INK;
        ctx.beginPath(); ctx.ellipse(hx, hy, r, r * 1.2, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.lineWidth = 3.5; ctx.beginPath();
        for (let f = -1; f <= 1; f++) { ctx.moveTo(hx + f * r * 0.45, hy - r * 0.2); ctx.lineTo(hx + f * r * 0.45, hy - r * 0.95); }
        ctx.stroke();
      };
      if (effectivePose === 'facepalm') {
        // lengan dari bahu (66,130 di koordinat kepala) lewat siku ke tangan di wajah
        const sx = 66, sy = 130, ex = 112, ey = 40, hx = 14, hy = -18;
        ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.strokeStyle = INK; ctx.lineWidth = 38; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.lineTo(hx + 22, hy + 30); ctx.stroke();
        ctx.strokeStyle = suitColor; ctx.lineWidth = 28; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.lineTo(hx + 22, hy + 30); ctx.stroke();
        ctx.restore();
        hand(hx, hy, 40);
      } else { hand(-46, -4, 36); hand(46, -4, 36); }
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
    } else if (hat === 'peci') {
      ctx.fillStyle = hatColor || '#1B1B1B';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-76, -56); ctx.lineTo(-68, -122); ctx.quadraticCurveTo(0, -132, 68, -122); ctx.lineTo(76, -56);
      ctx.quadraticCurveTo(0, -46, -76, -56); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#FFC83D'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(-74, -64); ctx.quadraticCurveTo(0, -54, 74, -64); ctx.stroke();
      ctx.strokeStyle = INK;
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
      rot: actRot = 0,
      t = 0,
    } = opts;

    const elapsed = Math.max(0, t - Number(sceneStart || 0));
    const cam0 = getSmoothedCamera(sceneIndex, sceneStart, t, cameraAngle, scale, y, prevCameraAngle);
    const durScene = Math.max(0.5, Number(sceneEnd != null ? sceneEnd : sceneStart + 4) - Number(sceneStart || 0));
    const mv = getCameraMove(cameraMove, elapsed / durScene);
    const pn = getPunch(t, punchAt);
    const cam = { scale: cam0.scale * mv.scaleMul * pn, y: cam0.y, rot: cam0.rot + actRot };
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
        sway: opts.sway || 0,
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
      sway: opts.sway || 0,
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
    let stampSize = 94;
    ctx.font = `900 ${stampSize}px "Arial Black", Impact, sans-serif`;
    while (stampSize > 40 && ctx.measureText(label).width > 740) {
      stampSize -= 4;
      ctx.font = `900 ${stampSize}px "Arial Black", Impact, sans-serif`;
    }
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
      let padSize = 44;
      const padText = String(label).toUpperCase().slice(0, 16);
      ctx.font = `900 ${padSize}px "Arial Black", sans-serif`;
      while (padSize > 20 && ctx.measureText(padText).width > 250) {
        padSize -= 2;
        ctx.font = `900 ${padSize}px "Arial Black", sans-serif`;
      }
      ctx.textAlign = 'center';
      ctx.fillText(padText, 0, 130);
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
    // buang sisa penanda markdown (*kata*, _kata_, `kata`) agar tidak tampil di layar
    wordList = wordList
      .map((w) => ({ ...w, word: String(w.word || '').replace(/[*_`#]/g, '') }))
      .filter((w) => w.word.length > 0);
    if (wordList.length === 0) return;

    // Bagi kata secara merata ke beberapa halaman (maks 4 kata / 26 huruf per halaman), tanpa halaman yatim
    const CHUNK_SIZE = 3, MAX_CHARS = 20;
    const nW = wordList.length;
    const totalChars = wordList.reduce((a, w) => a + String(w.word).length, 0) + (nW - 1);
    let pages = Math.max(Math.ceil(nW / CHUNK_SIZE), Math.ceil(totalChars / MAX_CHARS));
    pages = Math.max(1, Math.min(pages, Math.max(1, Math.floor(nW / 2))));
    const chunks = [];
    for (let k = 0; k < pages; k++) {
      const from = Math.round((k * nW) / pages), to = Math.round(((k + 1) * nW) / pages);
      if (to > from) chunks.push(wordList.slice(from, to));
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

// ===== ICON KIT (digabung supaya cukup satu <script>) =====
// scripts/icon_kit.js
// Pustaka ikon vektor flat-chibi untuk "Cerita Si Chibi" (gaya sama dengan cartoon_kit.js)
// Semua ikon digambar di kotak -100..100, lalu diskalakan lewat drawIcon().
// API:
//   drawIcon(ctx, name, x, y, size, opts)            -> gambar statis
//   drawIconAnim(ctx, name, x, y, size, anim, t, p)  -> p = progres 0..1 (pop-in), t = waktu detik
//   ICON_NAMES                                       -> daftar nama ikon valid
//   ICON_ANIMS                                       -> daftar animasi valid

(function () {
  const INK = '#1B1426';
  const C = {
    red: '#E53935', blue: '#1E88E5', yellow: '#FFC83D', green: '#43A047', white: '#FFFFFF',
    grey: '#B0BEC5', dark: '#37474F', skin: '#FAD2B8', pink: '#F48FB1', purple: '#8E24AA',
    orange: '#FB8C00', cyan: '#4DD0E1', brown: '#8D6E63', cream: '#FFF3D6', lblue: '#BBDEFB',
  };

  function fs(ctx, color, lw = 6) {
    if (color) { ctx.fillStyle = color; ctx.fill(); }
    ctx.lineWidth = lw; ctx.strokeStyle = INK; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke();
  }
  function line(ctx, pts, lw = 8, color = INK) {
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.lineWidth = lw; ctx.strokeStyle = color; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke();
  }
  function rr(ctx, x, y, w, h, r) {
    const q = Math.min(r, w / 2, h / 2);
    ctx.beginPath(); ctx.moveTo(x + q, y); ctx.lineTo(x + w - q, y); ctx.quadraticCurveTo(x + w, y, x + w, y + q);
    ctx.lineTo(x + w, y + h - q); ctx.quadraticCurveTo(x + w, y + h, x + w - q, y + h); ctx.lineTo(x + q, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - q); ctx.lineTo(x, y + q); ctx.quadraticCurveTo(x, y, x + q, y); ctx.closePath();
  }
  function circ(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); }
  function poly(ctx, pts) { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.closePath(); }
  function starPath(ctx, cx, cy, ro, ri, n = 5, rot = -Math.PI / 2) {
    ctx.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const r = i % 2 === 0 ? ro : ri; const a = rot + (i * Math.PI) / n;
      const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }
  function heartPath(ctx, cx, cy, s) {
    ctx.beginPath();
    ctx.moveTo(cx, cy + 0.9 * s);
    ctx.bezierCurveTo(cx - 1.35 * s, cy - 0.1 * s, cx - 0.95 * s, cy - 1.1 * s, cx, cy - 0.45 * s);
    ctx.bezierCurveTo(cx + 0.95 * s, cy - 1.1 * s, cx + 1.35 * s, cy - 0.1 * s, cx, cy + 0.9 * s);
    ctx.closePath();
  }
  function dot(ctx, x, y, r, color = INK) { circ(ctx, x, y, r); ctx.fillStyle = color; ctx.fill(); }
  function face(ctx, mood, cy = 0) {
    dot(ctx, -22, cy - 10, 7); dot(ctx, 22, cy - 10, 7);
    ctx.lineWidth = 7; ctx.strokeStyle = INK; ctx.lineCap = 'round'; ctx.beginPath();
    if (mood === 'sad') ctx.arc(0, cy + 48, 24, Math.PI * 1.15, Math.PI * 1.85);
    else if (mood === 'shock') { ctx.arc(0, cy + 36, 12, 0, Math.PI * 2); }
    else ctx.arc(0, cy + 22, 26, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  }

  const ICONS = {
    // ---------- PERANGKAT & KOMUNIKASI ----------
    phone(ctx) {
      rr(ctx, -42, -80, 84, 160, 16); fs(ctx, C.dark);
      rr(ctx, -34, -64, 68, 120, 6); fs(ctx, C.lblue, 4);
      circ(ctx, 0, 67, 6); fs(ctx, C.grey, 3);
      rr(ctx, -16, -48, 32, 10, 5); fs(ctx, C.white, 3);
      rr(ctx, -22, -28, 44, 10, 5); fs(ctx, C.white, 3);
    },
    chat(ctx) {
      rr(ctx, -80, -62, 160, 104, 26); fs(ctx, C.white);
      ctx.beginPath(); ctx.moveTo(-34, 40); ctx.lineTo(-58, 82); ctx.lineTo(0, 40); ctx.closePath(); fs(ctx, C.white);
      rr(ctx, -34, 30, 40, 16, 0); ctx.fillStyle = C.white; ctx.fill();
      dot(ctx, -36, -10, 9); dot(ctx, 0, -10, 9); dot(ctx, 36, -10, 9);
    },
    thought(ctx) {
      ctx.beginPath(); ctx.ellipse(0, -18, 84, 56, 0, 0, Math.PI * 2); fs(ctx, C.white);
      circ(ctx, -40, 54, 14); fs(ctx, C.white); circ(ctx, -62, 80, 8); fs(ctx, C.white);
      dot(ctx, -30, -18, 7); dot(ctx, 0, -18, 7); dot(ctx, 30, -18, 7);
    },
    megaphone(ctx) {
      poly(ctx, [[-70, -24], [-10, -24], [60, -66], [60, 66], [-10, 24], [-70, 24]]); fs(ctx, C.orange);
      rr(ctx, -84, -28, 28, 56, 10); fs(ctx, C.red);
      rr(ctx, -50, 24, 24, 48, 8); fs(ctx, C.dark);
      line(ctx, [[76, -40], [96, -52]], 7); line(ctx, [[78, 0], [100, 0]], 7); line(ctx, [[76, 40], [96, 52]], 7);
    },
    mail(ctx) {
      rr(ctx, -84, -56, 168, 112, 12); fs(ctx, C.white);
      line(ctx, [[-80, -50], [0, 14], [80, -50]], 7);
    },
    bell(ctx) {
      ctx.beginPath(); ctx.moveTo(-62, 44); ctx.quadraticCurveTo(-52, 30, -52, -10); ctx.bezierCurveTo(-52, -70, 52, -70, 52, -10);
      ctx.quadraticCurveTo(52, 30, 62, 44); ctx.closePath(); fs(ctx, C.yellow);
      circ(ctx, 0, 62, 13); fs(ctx, C.orange); circ(ctx, 0, -72, 8); fs(ctx, C.yellow);
    },
    notif(ctx) {
      rr(ctx, -66, -66, 132, 132, 30); fs(ctx, C.white);
      circ(ctx, 38, -42, 32); fs(ctx, C.red);
      ctx.fillStyle = C.white; ctx.font = 'bold 40px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('9+', 38, -41);
      rr(ctx, -42, -14, 60, 12, 6); fs(ctx, C.grey, 3); rr(ctx, -42, 12, 84, 12, 6); fs(ctx, C.grey, 3); rr(ctx, -42, 38, 40, 12, 6); fs(ctx, C.grey, 3);
    },
    wifi(ctx) {
      for (let i = 3; i >= 1; i--) {
        ctx.beginPath(); ctx.arc(0, 56, 30 * i, Math.PI * 1.22, Math.PI * 1.78); ctx.lineWidth = 15; ctx.strokeStyle = INK; ctx.lineCap = 'round'; ctx.stroke();
        ctx.beginPath(); ctx.arc(0, 56, 30 * i, Math.PI * 1.22, Math.PI * 1.78); ctx.lineWidth = 7; ctx.strokeStyle = C.blue; ctx.stroke();
      }
      circ(ctx, 0, 56, 11); fs(ctx, C.blue);
    },
    battery(ctx) {
      rr(ctx, -84, -42, 156, 84, 14); fs(ctx, C.white);
      rr(ctx, 72, -16, 16, 32, 5); fs(ctx, C.dark);
      rr(ctx, -74, -32, 30, 64, 6); fs(ctx, C.red, 4);
    },
    laptop(ctx) {
      rr(ctx, -66, -62, 132, 90, 10); fs(ctx, C.dark);
      rr(ctx, -56, -52, 112, 70, 4); fs(ctx, C.lblue, 4);
      poly(ctx, [[-86, 30], [86, 30], [96, 56], [-96, 56]]); fs(ctx, C.grey);
      line(ctx, [[-36, -30], [10, -30]], 6, C.white); line(ctx, [[-36, -12], [30, -12]], 6, C.white);
    },
    camera(ctx) {
      rr(ctx, -84, -44, 168, 112, 18); fs(ctx, C.dark);
      rr(ctx, -38, -64, 56, 28, 8); fs(ctx, C.dark);
      circ(ctx, 0, 12, 42); fs(ctx, C.grey); circ(ctx, 0, 12, 26); fs(ctx, C.blue, 4); circ(ctx, -8, 4, 7); ctx.fillStyle = C.white; ctx.fill();
      circ(ctx, 60, -22, 7); ctx.fillStyle = C.red; ctx.fill();
    },

    // ---------- WAKTU, TARGET, KONSEP ----------
    clock(ctx) {
      circ(ctx, 0, 0, 78); fs(ctx, C.white, 8);
      for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6; line(ctx, [[Math.sin(a) * 62, -Math.cos(a) * 62], [Math.sin(a) * 70, -Math.cos(a) * 70]], 5); }
      line(ctx, [[0, 0], [0, -48]], 8); line(ctx, [[0, 0], [34, 14]], 8); dot(ctx, 0, 0, 7, C.red);
    },
    hourglass(ctx) {
      rr(ctx, -62, -84, 124, 16, 6); fs(ctx, C.brown); rr(ctx, -62, 68, 124, 16, 6); fs(ctx, C.brown);
      poly(ctx, [[-50, -68], [50, -68], [8, 0], [50, 68], [-50, 68], [-8, 0]]); fs(ctx, C.lblue);
      poly(ctx, [[-30, 58], [30, 58], [8, 30], [-8, 30]]); ctx.fillStyle = C.yellow; ctx.fill();
      poly(ctx, [[-34, -64], [34, -64], [8, -26], [-8, -26]]); ctx.fillStyle = C.yellow; ctx.fill();
    },
    calendar(ctx) {
      rr(ctx, -72, -62, 144, 130, 14); fs(ctx, C.white);
      rr(ctx, -72, -62, 144, 40, 14); fs(ctx, C.red);
      line(ctx, [[-36, -78], [-36, -48]], 9); line(ctx, [[36, -78], [36, -48]], 9);
      for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) { rr(ctx, -52 + c * 33, -8 + r * 36, 22, 22, 5); fs(ctx, r === 1 && c === 2 ? C.red : C.grey, 3); }
    },
    target(ctx) {
      circ(ctx, 0, 0, 80); fs(ctx, C.white); circ(ctx, 0, 0, 56); fs(ctx, C.red); circ(ctx, 0, 0, 32); fs(ctx, C.white); circ(ctx, 0, 0, 12); fs(ctx, C.red);
      line(ctx, [[0, 0], [66, -66]], 8); poly(ctx, [[60, -84], [88, -88], [84, -60], [66, -66]]); fs(ctx, C.yellow, 4);
    },
    bulb(ctx) {
      ctx.beginPath(); ctx.arc(0, -18, 54, 0, Math.PI * 2); fs(ctx, C.yellow);
      rr(ctx, -26, 30, 52, 30, 8); fs(ctx, C.grey); rr(ctx, -20, 60, 40, 18, 8); fs(ctx, C.dark);
      line(ctx, [[-14, -4], [0, 22], [14, -4]], 6, C.orange);
      line(ctx, [[-86, -30], [-100, -34]], 6); line(ctx, [[86, -30], [100, -34]], 6); line(ctx, [[0, -88], [0, -100]], 6);
    },
    question(ctx) {
      ctx.fillStyle = C.blue; ctx.strokeStyle = INK; ctx.lineWidth = 10; ctx.font = 'bold 190px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.strokeText('?', 0, 6); ctx.fillText('?', 0, 6);
    },
    exclaim(ctx) {
      ctx.fillStyle = C.red; ctx.strokeStyle = INK; ctx.lineWidth = 10; ctx.font = 'bold 190px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.strokeText('!', 0, 6); ctx.fillText('!', 0, 6);
    },
    check(ctx) { circ(ctx, 0, 0, 78); fs(ctx, C.green); line(ctx, [[-36, 2], [-10, 30], [40, -26]], 16, C.white); },
    cross(ctx) { circ(ctx, 0, 0, 78); fs(ctx, C.red); line(ctx, [[-32, -32], [32, 32]], 16, C.white); line(ctx, [[32, -32], [-32, 32]], 16, C.white); },
    star(ctx) { starPath(ctx, 0, 6, 84, 38); fs(ctx, C.yellow); },
    fire(ctx) {
      ctx.beginPath(); ctx.moveTo(0, -86); ctx.bezierCurveTo(26, -50, 66, -26, 60, 24); ctx.bezierCurveTo(56, 66, 22, 84, 0, 84);
      ctx.bezierCurveTo(-30, 84, -62, 62, -60, 22); ctx.bezierCurveTo(-58, -6, -36, -20, -30, -46); ctx.bezierCurveTo(-14, -34, -8, -52, 0, -86); ctx.closePath(); fs(ctx, C.orange);
      ctx.beginPath(); ctx.moveTo(0, -10); ctx.bezierCurveTo(24, 14, 34, 30, 26, 52); ctx.bezierCurveTo(18, 70, -18, 70, -26, 50); ctx.bezierCurveTo(-32, 30, -10, 14, 0, -10); ctx.closePath(); ctx.fillStyle = C.yellow; ctx.fill();
    },
    bolt(ctx) { poly(ctx, [[18, -92], [-52, 8], [-8, 8], [-24, 92], [54, -18], [8, -18]]); fs(ctx, C.yellow); },
    scale(ctx) {
      line(ctx, [[0, -76], [0, 70]], 10); rr(ctx, -40, 64, 80, 16, 6); fs(ctx, C.brown);
      line(ctx, [[-70, -50], [70, -50]], 9);
      for (const sx of [-70, 70]) { line(ctx, [[sx, -50], [sx - 24, 10]], 4); line(ctx, [[sx, -50], [sx + 24, 10]], 4); ctx.beginPath(); ctx.arc(sx, 10, 28, 0, Math.PI); ctx.closePath(); fs(ctx, C.yellow, 5); }
    },
    magnifier(ctx) {
      line(ctx, [[30, 30], [78, 78]], 22); line(ctx, [[30, 30], [78, 78]], 10, C.brown);
      circ(ctx, -14, -14, 54); fs(ctx, C.lblue, 9); ctx.beginPath(); ctx.arc(-14, -14, 36, Math.PI * 1.1, Math.PI * 1.5); ctx.lineWidth = 7; ctx.strokeStyle = C.white; ctx.stroke();
    },
    brain(ctx) {
      ctx.beginPath(); ctx.moveTo(0, -66);
      ctx.bezierCurveTo(-44, -96, -96, -56, -72, -14); ctx.bezierCurveTo(-100, 10, -84, 60, -44, 54); ctx.bezierCurveTo(-34, 82, 0, 84, 0, 58);
      ctx.bezierCurveTo(0, 84, 34, 82, 44, 54); ctx.bezierCurveTo(84, 60, 100, 10, 72, -14); ctx.bezierCurveTo(96, -56, 44, -96, 0, -66); ctx.closePath(); fs(ctx, C.pink);
      line(ctx, [[0, -64], [0, 56]], 5); line(ctx, [[-60, -20], [-28, -10], [-24, 20]], 5); line(ctx, [[60, -20], [28, -10], [24, 20]], 5);
    },
    eye(ctx) {
      ctx.beginPath(); ctx.moveTo(-92, 0); ctx.quadraticCurveTo(0, -84, 92, 0); ctx.quadraticCurveTo(0, 84, -92, 0); ctx.closePath(); fs(ctx, C.white);
      circ(ctx, 0, 0, 38); fs(ctx, C.blue, 5); circ(ctx, 0, 0, 18); ctx.fillStyle = INK; ctx.fill(); circ(ctx, -9, -10, 7); ctx.fillStyle = C.white; ctx.fill();
    },
    spotlight(ctx) {
      poly(ctx, [[-20, -70], [20, -70], [92, 86], [-92, 86]]); ctx.fillStyle = 'rgba(255,245,157,0.55)'; ctx.fill();
      ctx.save(); ctx.translate(0, -76); ctx.rotate(0); rr(ctx, -34, -22, 68, 46, 12); fs(ctx, C.dark); ctx.restore();
      ctx.beginPath(); ctx.ellipse(0, -52, 22, 8, 0, 0, Math.PI * 2); fs(ctx, C.yellow, 4);
    },
    mirror(ctx) {
      ctx.beginPath(); ctx.ellipse(0, -12, 56, 70, 0, 0, Math.PI * 2); fs(ctx, C.yellow, 8);
      ctx.beginPath(); ctx.ellipse(0, -12, 42, 56, 0, 0, Math.PI * 2); fs(ctx, C.lblue, 4);
      line(ctx, [[-22, -34], [-4, -52]], 7, C.white); rr(ctx, -10, 56, 20, 34, 6); fs(ctx, C.brown);
    },
    mask(ctx) {
      ctx.beginPath(); ctx.moveTo(-76, -46); ctx.quadraticCurveTo(0, -78, 76, -46); ctx.quadraticCurveTo(80, 40, 0, 80); ctx.quadraticCurveTo(-80, 40, -76, -46); ctx.closePath(); fs(ctx, C.white);
      ctx.beginPath(); ctx.ellipse(-30, -10, 18, 10, 0.2, 0, Math.PI * 2); ctx.fillStyle = INK; ctx.fill();
      ctx.beginPath(); ctx.ellipse(30, -10, 18, 10, -0.2, 0, Math.PI * 2); ctx.fillStyle = INK; ctx.fill();
      ctx.beginPath(); ctx.arc(0, 30, 28, 0.15 * Math.PI, 0.85 * Math.PI); ctx.lineWidth = 7; ctx.strokeStyle = INK; ctx.lineCap = 'round'; ctx.stroke();
    },

    // ---------- UANG & BELANJA ----------
    money(ctx) {
      rr(ctx, -90, -50, 180, 100, 12); fs(ctx, C.green); circ(ctx, 0, 0, 30); fs(ctx, C.yellow, 5);
      ctx.fillStyle = INK; ctx.font = 'bold 34px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('Rp', 0, 2);
      dot(ctx, -66, -28, 6, C.white); dot(ctx, 66, 28, 6, C.white);
    },
    coin(ctx) {
      circ(ctx, 0, 0, 76); fs(ctx, C.yellow, 8); circ(ctx, 0, 0, 56); ctx.lineWidth = 5; ctx.strokeStyle = C.orange; ctx.stroke();
      ctx.fillStyle = C.orange; ctx.font = 'bold 70px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('$', 0, 4);
    },
    wallet(ctx) {
      rr(ctx, -84, -52, 168, 112, 18); fs(ctx, C.brown); rr(ctx, 20, -12, 76, 44, 14); fs(ctx, C.orange); circ(ctx, 46, 10, 9); ctx.fillStyle = INK; ctx.fill();
      rr(ctx, -66, -70, 100, 30, 6); fs(ctx, C.green, 5);
    },
    cart(ctx) {
      line(ctx, [[-92, -66], [-62, -66], [-34, 30], [56, 30]], 10);
      poly(ctx, [[-58, -46], [86, -46], [64, 18], [-38, 18]]); fs(ctx, C.red);
      circ(ctx, -20, 64, 13); fs(ctx, C.dark); circ(ctx, 46, 64, 13); fs(ctx, C.dark);
    },
    gift(ctx) {
      rr(ctx, -70, -20, 140, 100, 8); fs(ctx, C.red); rr(ctx, -80, -50, 160, 38, 8); fs(ctx, C.pink);
      rr(ctx, -12, -50, 24, 130, 0); ctx.fillStyle = C.yellow; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.stroke();
      ctx.beginPath(); ctx.ellipse(-26, -64, 26, 16, -0.4, 0, Math.PI * 2); fs(ctx, C.yellow, 5); ctx.beginPath(); ctx.ellipse(26, -64, 26, 16, 0.4, 0, Math.PI * 2); fs(ctx, C.yellow, 5);
    },
    receipt(ctx) {
      ctx.beginPath(); ctx.moveTo(-56, -84); ctx.lineTo(56, -84); ctx.lineTo(56, 84);
      for (let i = 0; i < 6; i++) { ctx.lineTo(56 - (i + 0.5) * 18.7, 70); ctx.lineTo(56 - (i + 1) * 18.7, 84); }
      ctx.lineTo(-56, -84); ctx.closePath(); fs(ctx, C.white);
      for (let i = 0; i < 5; i++) line(ctx, [[-36, -56 + i * 26], [i % 2 ? 20 : 36, -56 + i * 26]], 7, C.grey);
    },
    chart_up(ctx) {
      line(ctx, [[-84, -80], [-84, 80], [88, 80]], 9);
      rr(ctx, -62, 20, 28, 56, 4); fs(ctx, C.blue, 5); rr(ctx, -20, -8, 28, 84, 4); fs(ctx, C.blue, 5); rr(ctx, 22, -44, 28, 120, 4); fs(ctx, C.green, 5);
      line(ctx, [[-60, -10], [-8, -40], [30, -70], [70, -78]], 8, C.red);
    },
    chart_down(ctx) {
      line(ctx, [[-84, -80], [-84, 80], [88, 80]], 9);
      rr(ctx, -62, -44, 28, 120, 4); fs(ctx, C.blue, 5); rr(ctx, -20, -8, 28, 84, 4); fs(ctx, C.blue, 5); rr(ctx, 22, 28, 28, 48, 4); fs(ctx, C.red, 5);
      line(ctx, [[-60, -60], [-8, -30], [30, 0], [74, 34]], 8, C.red);
    },
    trophy(ctx) {
      ctx.beginPath(); ctx.moveTo(-50, -72); ctx.lineTo(50, -72); ctx.quadraticCurveTo(50, 20, 0, 34); ctx.quadraticCurveTo(-50, 20, -50, -72); ctx.closePath(); fs(ctx, C.yellow);
      ctx.beginPath(); ctx.arc(-58, -40, 20, Math.PI * 0.5, Math.PI * 1.5); ctx.lineWidth = 9; ctx.strokeStyle = INK; ctx.stroke();
      ctx.beginPath(); ctx.arc(58, -40, 20, Math.PI * 1.5, Math.PI * 0.5); ctx.stroke();
      rr(ctx, -10, 32, 20, 26, 2); fs(ctx, C.orange); rr(ctx, -36, 58, 72, 22, 6); fs(ctx, C.brown);
    },
    crown(ctx) {
      poly(ctx, [[-80, 50], [-88, -44], [-42, 0], [0, -64], [42, 0], [88, -44], [80, 50]]); fs(ctx, C.yellow);
      rr(ctx, -80, 50, 160, 22, 6); fs(ctx, C.orange); circ(ctx, 0, 20, 9); ctx.fillStyle = C.red; ctx.fill();
    },
    // ---- ikon sejarah/penjelasan v8 ----
    ship(ctx) {
      poly(ctx, [[-84, 28], [84, 28], [58, 76], [-58, 76]]); fs(ctx, C.brown);
      line(ctx, [[-40, 52], [40, 52]], 5, C.cream);
      line(ctx, [[0, 28], [0, -90]], 10);
      poly(ctx, [[6, -84], [70, -12], [6, -12]]); fs(ctx, C.white);
      poly(ctx, [[-6, -64], [-56, -12], [-6, -12]]); fs(ctx, C.white);
      poly(ctx, [[0, -90], [34, -78], [0, -66]]); fs(ctx, C.red, 5);
      ctx.beginPath(); ctx.moveTo(-96, 84); ctx.quadraticCurveTo(-64, 66, -32, 84); ctx.quadraticCurveTo(0, 102, 32, 84); ctx.quadraticCurveTo(64, 66, 96, 84); ctx.lineWidth = 8; ctx.strokeStyle = C.blue; ctx.lineCap = 'round'; ctx.stroke();
    },
    globe(ctx) {
      circ(ctx, 0, 0, 82); fs(ctx, C.blue, 8);
      ctx.save(); circ(ctx, 0, 0, 80); ctx.clip();
      ctx.fillStyle = C.green;
      ctx.beginPath(); ctx.moveTo(-60, -40); ctx.quadraticCurveTo(-30, -70, -6, -42); ctx.quadraticCurveTo(-18, -8, -42, 6); ctx.quadraticCurveTo(-70, -2, -60, -40); ctx.fill();
      ctx.beginPath(); ctx.moveTo(10, -30); ctx.quadraticCurveTo(52, -56, 66, -14); ctx.quadraticCurveTo(54, 20, 30, 8); ctx.quadraticCurveTo(6, 0, 10, -30); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-8, 30); ctx.quadraticCurveTo(26, 28, 36, 58); ctx.quadraticCurveTo(10, 86, -12, 62); ctx.quadraticCurveTo(-24, 44, -8, 30); ctx.fill();
      ctx.restore();
      ctx.beginPath(); ctx.ellipse(0, 0, 36, 82, 0, 0, Math.PI * 2); ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.stroke();
      circ(ctx, 0, 0, 82); ctx.lineWidth = 8; ctx.strokeStyle = INK; ctx.stroke();
    },
    island(ctx) {
      ctx.beginPath(); ctx.ellipse(0, 58, 90, 32, 0, 0, Math.PI * 2); fs(ctx, '#F2D07E', 7);
      ctx.beginPath(); ctx.moveTo(8, 50); ctx.quadraticCurveTo(24, 0, 6, -48); ctx.lineWidth = 16; ctx.strokeStyle = INK; ctx.lineCap = 'round'; ctx.stroke(); ctx.lineWidth = 8; ctx.strokeStyle = C.brown; ctx.stroke();
      [[-70, -20], [70, -20], [-52, -66], [54, -64], [4, -86]].forEach(([dx, dy]) => { ctx.beginPath(); ctx.moveTo(6, -48); ctx.quadraticCurveTo(6 + dx * 0.5, -48 + dy - 14, 6 + dx, -48 + dy + 22); ctx.quadraticCurveTo(6 + dx * 0.4, -48 + dy + 10, 6, -48); ctx.closePath(); fs(ctx, C.green, 5); });
    },
    scroll(ctx) {
      rr(ctx, -58, -66, 116, 132, 10); fs(ctx, C.cream);
      circ(ctx, -58, -66, 14); fs(ctx, '#E8C98B', 6); circ(ctx, 58, -66, 14); fs(ctx, '#E8C98B', 6); circ(ctx, -58, 66, 14); fs(ctx, '#E8C98B', 6); circ(ctx, 58, 66, 14); fs(ctx, '#E8C98B', 6);
      [-34, -14, 6].forEach((y) => line(ctx, [[-36, y], [36, y]], 6, C.grey));
      circ(ctx, 26, 42, 16); fs(ctx, C.red, 5);
    },
    cannon(ctx) {
      ctx.save(); ctx.rotate(-0.22); rr(ctx, -80, -26, 150, 54, 24); fs(ctx, C.dark); rr(ctx, 56, -32, 26, 66, 8); fs(ctx, C.dark); ctx.restore();
      circ(ctx, -20, 48, 34); fs(ctx, C.brown, 7); circ(ctx, -20, 48, 9); ctx.fillStyle = INK; ctx.fill();
      circ(ctx, 92, -52, 14); fs(ctx, C.orange, 5);
    },
    clove(ctx) {
      ctx.save(); ctx.rotate(0.5);
      poly(ctx, [[-10, -10], [10, -10], [6, 90], [-6, 90]]); fs(ctx, C.brown, 6);
      circ(ctx, 0, -42, 34); fs(ctx, '#6D4C41', 6);
      [[-34, -64], [34, -64], [-30, -22], [30, -22]].forEach(([x, y]) => { circ(ctx, x, y, 16); fs(ctx, C.brown, 5); });
      ctx.restore();
    },
    building(ctx) {
      poly(ctx, [[-96, -26], [0, -88], [96, -26]]); fs(ctx, C.white);
      rr(ctx, -84, -26, 168, 16, 3); fs(ctx, C.white, 5);
      [-62, -22, 22, 62].forEach((x) => { rr(ctx, x - 9, -10, 18, 70, 3); fs(ctx, C.white, 5); });
      rr(ctx, -96, 60, 192, 22, 3); fs(ctx, C.grey, 6); rr(ctx, -84, 82, 168, 14, 3); fs(ctx, C.grey, 6);
      circ(ctx, 0, -46, 11); fs(ctx, C.lblue, 4);
    },
    skyline(ctx) {
      const bs = [[-90, 20, 50, '#5E6AD2'], [-60, -40, 44, '#7E57C2'], [-20, -80, 48, '#3F8EFC'], [24, -30, 46, '#26A69A'], [64, 10, 40, '#EF6C00']];
      bs.forEach(([x, y, w, c]) => { rr(ctx, x, y, w, 90 - y, 4); fs(ctx, c, 6); for (let yy = y + 14; yy < 80; yy += 22) { ctx.fillStyle = '#FFF59D'; ctx.fillRect(x + 8, yy, 9, 9); ctx.fillRect(x + w - 17, yy, 9, 9); } });
      rr(ctx, -100, 86, 200, 12, 4); fs(ctx, C.dark, 5);
    },
    // ---- ikon literal v10 ----
    banana(ctx) {
      ctx.beginPath(); ctx.moveTo(-58, -62); ctx.quadraticCurveTo(-100, 40, 22, 80); ctx.quadraticCurveTo(80, 88, 98, 28); ctx.quadraticCurveTo(54, 58, 8, 54); ctx.quadraticCurveTo(-50, 40, -30, -54); ctx.closePath(); fs(ctx, C.yellow, 7);
      ctx.beginPath(); ctx.moveTo(-56, -50); ctx.quadraticCurveTo(-78, 40, 20, 66); ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(160,110,0,0.55)'; ctx.lineCap = 'round'; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-44, -44); ctx.quadraticCurveTo(-56, 30, 14, 52); ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.stroke();
      poly(ctx, [[-58, -62], [-30, -54], [-34, -88], [-52, -86]]); fs(ctx, C.brown, 6);
      circ(ctx, 96, 29, 7); fs(ctx, C.brown, 4);
    },
    mushroom(ctx) {
      rr(ctx, -26, 8, 52, 76, 18); fs(ctx, C.cream, 7);
      ctx.beginPath(); ctx.ellipse(0, 12, 88, 72, 0, Math.PI, 0); ctx.closePath(); fs(ctx, C.red, 8);
      circ(ctx, -42, -14, 13); fs(ctx, C.white, 4); circ(ctx, 4, -44, 15); fs(ctx, C.white, 4); circ(ctx, 48, -8, 11); fs(ctx, C.white, 4);
    },
    sprout(ctx) {
      ctx.beginPath(); ctx.ellipse(0, 72, 74, 22, 0, 0, Math.PI * 2); fs(ctx, C.brown, 7);
      line(ctx, [[0, 72], [0, -8]], 20); line(ctx, [[0, 72], [0, -8]], 10, C.green);
      ctx.beginPath(); ctx.moveTo(0, 14); ctx.quadraticCurveTo(-70, -2, -78, -58); ctx.quadraticCurveTo(-16, -50, 0, 14); ctx.closePath(); fs(ctx, '#66BB6A', 7);
      ctx.beginPath(); ctx.moveTo(0, -8); ctx.quadraticCurveTo(70, -26, 82, -88); ctx.quadraticCurveTo(10, -80, 0, -8); ctx.closePath(); fs(ctx, C.green, 7);
    },
    tree(ctx) {
      rr(ctx, -16, 14, 32, 72, 8); fs(ctx, C.brown, 7);
      circ(ctx, -46, 6, 38); fs(ctx, '#66BB6A', 7); circ(ctx, 46, 6, 38); fs(ctx, '#66BB6A', 7); circ(ctx, 0, -26, 54); fs(ctx, C.green, 7);
      circ(ctx, -14, -30, 8); fs(ctx, C.red, 4); circ(ctx, 22, -10, 8); fs(ctx, C.red, 4); circ(ctx, -50, 10, 8); fs(ctx, C.red, 4);
    },
    germ(ctx) {
      for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5; const x1 = Math.cos(a) * 48, y1 = Math.sin(a) * 48, x2 = Math.cos(a) * 82, y2 = Math.sin(a) * 82; line(ctx, [[x1, y1], [x2, y2]], 10); circ(ctx, x2, y2, 10); fs(ctx, '#AED581', 5); }
      circ(ctx, 0, 0, 56); fs(ctx, '#7CB342', 8);
      circ(ctx, -18, -10, 13); fs(ctx, C.white, 4); circ(ctx, 18, -10, 13); fs(ctx, C.white, 4);
      circ(ctx, -16, -8, 5); ctx.fillStyle = INK; ctx.fill(); circ(ctx, 20, -8, 5); ctx.fillStyle = INK; ctx.fill();
      line(ctx, [[-20, 24], [-8, 16], [8, 16], [20, 24]], 6);
    },
    factory(ctx) {
      rr(ctx, -64, -72, 26, 76, 5); fs(ctx, C.brown, 6); rr(ctx, 16, -60, 26, 64, 5); fs(ctx, C.brown, 6);
      circ(ctx, -51, -86, 14); fs(ctx, 'rgba(255,255,255,0.85)', 4); circ(ctx, 29, -76, 12); fs(ctx, 'rgba(255,255,255,0.85)', 4);
      poly(ctx, [[-86, 84], [-86, -24], [-44, 4], [-44, -24], [0, 4], [0, -24], [44, 4], [44, -24], [86, 4], [86, 84]]); fs(ctx, C.grey, 7);
      rr(ctx, -66, 24, 26, 24, 4); fs(ctx, C.yellow, 4); rr(ctx, -22, 24, 26, 24, 4); fs(ctx, C.yellow, 4); rr(ctx, 22, 24, 26, 24, 4); fs(ctx, C.yellow, 4);
      rr(ctx, 56, 44, 20, 40, 4); fs(ctx, C.dark, 4);
    },
    flag(ctx) { line(ctx, [[-60, 88], [-60, -84]], 10); poly(ctx, [[-60, -80], [70, -60], [-60, -24]]); fs(ctx, C.red); },
    shield(ctx) {
      ctx.beginPath(); ctx.moveTo(0, -84); ctx.lineTo(70, -56); ctx.quadraticCurveTo(70, 40, 0, 86); ctx.quadraticCurveTo(-70, 40, -70, -56); ctx.closePath(); fs(ctx, C.blue);
      line(ctx, [[-28, 0], [-6, 24], [32, -22]], 12, C.white);
    },
    lock(ctx) {
      ctx.beginPath(); ctx.arc(0, -26, 38, Math.PI, 0); ctx.lineWidth = 16; ctx.strokeStyle = INK; ctx.stroke(); ctx.lineWidth = 7; ctx.strokeStyle = C.grey; ctx.stroke();
      rr(ctx, -62, -26, 124, 100, 16); fs(ctx, C.yellow); circ(ctx, 0, 16, 13); ctx.fillStyle = INK; ctx.fill(); rr(ctx, -5, 18, 10, 28, 4); ctx.fill();
    },
    key(ctx) {
      circ(ctx, -46, 0, 38); fs(ctx, C.yellow); circ(ctx, -46, 0, 14); ctx.fillStyle = C.cream; ctx.fill();
      rr(ctx, -10, -9, 100, 18, 6); fs(ctx, C.yellow, 5); rr(ctx, 50, 8, 14, 30, 3); fs(ctx, C.yellow, 5); rr(ctx, 72, 8, 14, 22, 3); fs(ctx, C.yellow, 5);
    },

    // ---------- ORANG & EMOSI ----------
    heart(ctx) { heartPath(ctx, 0, 0, 80); fs(ctx, C.red, 7); },
    broken_heart(ctx) {
      heartPath(ctx, 0, 0, 80); fs(ctx, C.red, 7);
      line(ctx, [[6, -36], [-14, -12], [8, 8], [-12, 36], [0, 54]], 8, C.cream);
    },
    smile(ctx) { circ(ctx, 0, 0, 80); fs(ctx, C.yellow, 7); face(ctx, 'happy'); },
    sad(ctx) { circ(ctx, 0, 0, 80); fs(ctx, C.yellow, 7); face(ctx, 'sad'); ctx.beginPath(); ctx.moveTo(-34, 6); ctx.quadraticCurveTo(-40, 30, -30, 34); ctx.quadraticCurveTo(-22, 28, -34, 6); ctx.fillStyle = C.cyan; ctx.fill(); },
    shock(ctx) { circ(ctx, 0, 0, 80); fs(ctx, C.yellow, 7); face(ctx, 'shock'); line(ctx, [[-38, -40], [-12, -34]], 6); line(ctx, [[38, -40], [12, -34]], 6); },
    thumbs_up(ctx) {
      rr(ctx, -80, -8, 36, 82, 8); fs(ctx, C.blue);
      ctx.beginPath(); ctx.moveTo(-40, -4); ctx.lineTo(-14, -76); ctx.quadraticCurveTo(14, -90, 22, -56); ctx.lineTo(16, -26); ctx.lineTo(70, -26); ctx.quadraticCurveTo(90, -22, 82, 8); ctx.lineTo(74, 56); ctx.quadraticCurveTo(70, 76, 50, 76); ctx.lineTo(-40, 76); ctx.closePath(); fs(ctx, C.skin);
    },
    thumbs_down(ctx) { ctx.save(); ctx.scale(1, -1); ICONS.thumbs_up(ctx); ctx.restore(); },
    crowd(ctx) {
      const people = [[-54, 18, 0.8, C.blue], [54, 18, 0.8, C.green], [0, 6, 1, C.red]];
      for (const [px, py, s, col] of people) {
        circ(ctx, px, py - 36 * s, 24 * s); fs(ctx, C.skin, 5);
        ctx.beginPath(); ctx.arc(px, py + 52 * s, 40 * s, Math.PI, 0); ctx.closePath(); fs(ctx, col, 5);
      }
    },
    person(ctx) {
      circ(ctx, 0, -44, 32); fs(ctx, C.skin); ctx.beginPath(); ctx.arc(0, 86, 60, Math.PI, 0); ctx.closePath(); fs(ctx, C.blue);
    },
    zzz(ctx) {
      ctx.fillStyle = C.blue; ctx.strokeStyle = INK; ctx.lineWidth = 6; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = 'bold 110px Arial'; ctx.strokeText('Z', -26, 28); ctx.fillText('Z', -26, 28);
      ctx.font = 'bold 76px Arial'; ctx.strokeText('Z', 28, -20); ctx.fillText('Z', 28, -20);
      ctx.font = 'bold 52px Arial'; ctx.strokeText('z', 66, -64); ctx.fillText('z', 66, -64);
    },
    sweat(ctx) { ctx.beginPath(); ctx.moveTo(0, -78); ctx.bezierCurveTo(46, -10, 58, 26, 28, 62); ctx.bezierCurveTo(8, 84, -30, 74, -34, 40); ctx.bezierCurveTo(-38, 10, -14, -26, 0, -78); ctx.closePath(); fs(ctx, C.cyan); },

    // ---------- BENDA SEHARI-HARI ----------
    coffee(ctx) {
      poly(ctx, [[-58, -34], [48, -34], [38, 56], [-48, 56]]); fs(ctx, C.white); rr(ctx, -64, -44, 118, 16, 6); fs(ctx, C.brown, 5);
      ctx.beginPath(); ctx.arc(52, 6, 24, -Math.PI / 2, Math.PI / 2); ctx.lineWidth = 11; ctx.strokeStyle = INK; ctx.stroke(); ctx.lineWidth = 5; ctx.strokeStyle = C.white; ctx.stroke();
      rr(ctx, -80, 58, 150, 12, 6); fs(ctx, C.grey, 4);
    },
    book(ctx) {
      poly(ctx, [[-86, -56], [0, -44], [0, 70], [-86, 58]]); fs(ctx, C.blue); poly(ctx, [[86, -56], [0, -44], [0, 70], [86, 58]]); fs(ctx, C.lblue);
      for (let i = 0; i < 3; i++) { line(ctx, [[-70, -26 + i * 24], [-16, -18 + i * 24]], 5, C.white); line(ctx, [[70, -26 + i * 24], [16, -18 + i * 24]], 5, C.grey); }
    },
    pencil(ctx) {
      ctx.save(); ctx.rotate(-Math.PI / 4);
      rr(ctx, -20, -90, 40, 130, 6); fs(ctx, C.yellow); rr(ctx, -20, -90, 40, 24, 6); fs(ctx, C.pink, 5);
      poly(ctx, [[-20, 40], [20, 40], [0, 84]]); fs(ctx, C.skin, 5); poly(ctx, [[-7, 70], [7, 70], [0, 84]]); ctx.fillStyle = INK; ctx.fill(); ctx.restore();
    },
    shirt(ctx) {
      poly(ctx, [[-30, -70], [-90, -30], [-66, 4], [-44, -10], [-44, 76], [44, 76], [44, -10], [66, 4], [90, -30], [30, -70], [14, -50], [-14, -50]]); fs(ctx, C.lblue);
    },
    stain(ctx) {
      ctx.beginPath(); ctx.moveTo(-60, 0); ctx.bezierCurveTo(-70, -50, -20, -70, 10, -56); ctx.bezierCurveTo(50, -76, 80, -30, 62, 8); ctx.bezierCurveTo(84, 44, 40, 76, 8, 58); ctx.bezierCurveTo(-24, 80, -76, 52, -60, 0); ctx.closePath(); fs(ctx, C.brown, 6);
      circ(ctx, 84, -64, 8); ctx.fillStyle = C.brown; ctx.fill();
    },
    es_teh(ctx) {
      poly(ctx, [[-44, -44], [44, -44], [34, 76], [-34, 76]]); fs(ctx, C.orange); poly(ctx, [[-42, -44], [42, -44], [40, -20], [-40, -20]]); ctx.fillStyle = C.lblue; ctx.fill();
      rr(ctx, -26, -12, 24, 24, 4); fs(ctx, C.white, 3); rr(ctx, 4, 10, 22, 22, 4); fs(ctx, C.white, 3);
      line(ctx, [[14, -44], [34, -90]], 9);
    },
    motor(ctx) {
      circ(ctx, -56, 52, 26); fs(ctx, C.dark); circ(ctx, 58, 52, 26); fs(ctx, C.dark);
      poly(ctx, [[-56, 52], [-14, 4], [34, 4], [58, 52]]); ctx.lineWidth = 10; ctx.strokeStyle = INK; ctx.stroke();
      rr(ctx, -40, -22, 64, 24, 12); fs(ctx, C.red); line(ctx, [[34, 4], [48, -40], [72, -40]], 9);
    },
    house(ctx) {
      poly(ctx, [[-80, -4], [0, -80], [80, -4]]); fs(ctx, C.red); rr(ctx, -62, -6, 124, 84, 4); fs(ctx, C.cream);
      rr(ctx, -16, 24, 32, 54, 4); fs(ctx, C.brown, 5); rr(ctx, -52, 8, 26, 26, 3); fs(ctx, C.lblue, 4);
    },
    cloud_rain(ctx) {
      ctx.beginPath(); ctx.arc(-34, 0, 34, Math.PI * 0.5, Math.PI * 1.5); ctx.arc(0, -26, 40, Math.PI, 0); ctx.arc(40, 6, 30, Math.PI * 1.5, Math.PI * 0.5); ctx.closePath(); fs(ctx, C.grey);
      line(ctx, [[-30, 48], [-38, 72]], 8, C.blue); line(ctx, [[2, 48], [-6, 72]], 8, C.blue); line(ctx, [[34, 48], [26, 72]], 8, C.blue);
    },
    sun(ctx) {
      for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; line(ctx, [[Math.cos(a) * 62, Math.sin(a) * 62], [Math.cos(a) * 88, Math.sin(a) * 88]], 10); }
      circ(ctx, 0, 0, 48); fs(ctx, C.yellow, 7);
    },
    moon(ctx) {
      ctx.beginPath(); ctx.arc(0, 0, 70, Math.PI * 0.3, Math.PI * 1.7); ctx.arc(26, 0, 56, Math.PI * 1.55, Math.PI * 0.45, true); ctx.closePath(); fs(ctx, C.yellow);
      starPath(ctx, 56, -48, 14, 6); fs(ctx, C.yellow, 4);
    },
    arrow_up(ctx) { poly(ctx, [[0, -86], [70, 0], [28, 0], [28, 80], [-28, 80], [-28, 0], [-70, 0]]); fs(ctx, C.green); },
    arrow_down(ctx) { poly(ctx, [[0, 86], [70, 0], [28, 0], [28, -80], [-28, -80], [-28, 0], [-70, 0]]); fs(ctx, C.red); },
    arrow_right(ctx) { poly(ctx, [[86, 0], [0, -70], [0, -28], [-80, -28], [-80, 28], [0, 28], [0, 70]]); fs(ctx, C.blue); },
    rocket(ctx) {
      ctx.save(); ctx.rotate(Math.PI / 4);
      ctx.beginPath(); ctx.moveTo(0, -90); ctx.quadraticCurveTo(46, -40, 34, 50); ctx.lineTo(-34, 50); ctx.quadraticCurveTo(-46, -40, 0, -90); ctx.closePath(); fs(ctx, C.white);
      circ(ctx, 0, -18, 16); fs(ctx, C.lblue, 5); poly(ctx, [[-34, 20], [-62, 60], [-34, 50]]); fs(ctx, C.red, 5); poly(ctx, [[34, 20], [62, 60], [34, 50]]); fs(ctx, C.red, 5);
      poly(ctx, [[-18, 50], [18, 50], [0, 92]]); fs(ctx, C.orange, 5); ctx.restore();
    },
    bomb(ctx) {
      circ(ctx, -10, 20, 56); fs(ctx, C.dark); circ(ctx, -28, 2, 10); ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fill();
      rr(ctx, 16, -48, 24, 20, 4); fs(ctx, C.grey, 5); line(ctx, [[30, -48], [50, -76]], 6); starPath(ctx, 56, -84, 16, 7, 6); fs(ctx, C.yellow, 4);
    },
    puzzle(ctx) {
      rr(ctx, -64, -64, 128, 128, 10); fs(ctx, C.purple); circ(ctx, 0, -64, 20); fs(ctx, C.purple); circ(ctx, 64, 0, 20); ctx.fillStyle = C.cream; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = INK; ctx.stroke();
      circ(ctx, 0, -64, 14); ctx.fillStyle = C.purple; ctx.fill();
    },
    pin(ctx) {
      ctx.beginPath(); ctx.moveTo(0, 88); ctx.bezierCurveTo(-70, 10, -66, -80, 0, -80); ctx.bezierCurveTo(66, -80, 70, 10, 0, 88); ctx.closePath(); fs(ctx, C.red); circ(ctx, 0, -28, 22); fs(ctx, C.white, 5);
    },
    helmet(ctx) {
      ctx.beginPath(); ctx.moveTo(-84, 20); ctx.bezierCurveTo(-90, -70, -20, -90, 30, -76); ctx.bezierCurveTo(84, -62, 96, -10, 90, 36); ctx.lineTo(-84, 36); ctx.closePath(); fs(ctx, C.red);
      rr(ctx, -2, -30, 86, 40, 14); fs(ctx, C.lblue, 5); rr(ctx, -92, 30, 184, 26, 12); fs(ctx, C.dark, 6);
      line(ctx, [[-50, -60], [-20, -66]], 8, '#FFFFFF');
    },
    map(ctx) {
      poly(ctx, [[-90, -50], [-30, -66], [30, -50], [90, -66], [90, 54], [30, 70], [-30, 54], [-90, 70]]); fs(ctx, C.cream);
      line(ctx, [[-30, -66], [-30, 54]], 5); line(ctx, [[30, -50], [30, 70]], 5);
      line(ctx, [[-70, 30], [-40, -10], [0, 10], [50, -30]], 7, C.blue);
      ctx.save(); ctx.translate(52, -30); ctx.scale(0.42, 0.42); ctx.beginPath(); ctx.moveTo(0, 88); ctx.bezierCurveTo(-70, 10, -66, -80, 0, -80); ctx.bezierCurveTo(66, -80, 70, 10, 0, 88); ctx.closePath(); fs(ctx, C.red, 10); circ(ctx, 0, -28, 22); fs(ctx, C.white, 8); ctx.restore();
    },
    spray(ctx) {
      rr(ctx, -34, -20, 68, 100, 14); fs(ctx, C.cyan); rr(ctx, -22, 8, 44, 40, 6); fs(ctx, C.white, 4);
      rr(ctx, -20, -52, 40, 34, 8); fs(ctx, C.dark); rr(ctx, -4, -76, 70, 26, 10); fs(ctx, C.dark);
      [[84, -70], [96, -54], [86, -40]].forEach(([x, y]) => { circ(ctx, x, y, 5); ctx.fillStyle = C.blue; ctx.fill(); });
    },
    bed(ctx) {
      rr(ctx, -90, 6, 180, 48, 8); fs(ctx, C.blue); rr(ctx, -90, -50, 26, 104, 8); fs(ctx, C.brown);
      rr(ctx, -58, -12, 52, 28, 12); fs(ctx, C.white, 5); rr(ctx, -2, -8, 88, 26, 10); fs(ctx, C.lblue, 5);
      rr(ctx, 78, 6, 12, 64, 4); fs(ctx, C.brown, 5);
    },
    shower(ctx) {
      ctx.beginPath(); ctx.arc(-10, -40, 48, Math.PI, 0); ctx.closePath(); fs(ctx, C.grey);
      line(ctx, [[-58, -40], [-58, -66], [-90, -66]], 9, INK);
      [[-40, 4], [-10, 14], [20, 4], [-25, 40], [5, 52], [-50, 42], [32, 38]].forEach(([x, y]) => { ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 8, y + 14, x, y + 20); ctx.quadraticCurveTo(x - 8, y + 14, x, y); ctx.fillStyle = C.blue; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = INK; ctx.stroke(); });
    },
    car(ctx) {
      rr(ctx, -90, -4, 180, 52, 16); fs(ctx, C.yellow); poly(ctx, [[-52, -4], [-34, -46], [34, -46], [58, -4]]); fs(ctx, C.yellow);
      poly(ctx, [[-40, -8], [-27, -38], [-2, -38], [-2, -8]]); fs(ctx, C.lblue, 5); poly(ctx, [[6, -8], [6, -38], [30, -38], [46, -8]]); fs(ctx, C.lblue, 5);
      circ(ctx, -50, 52, 20); fs(ctx, C.dark); circ(ctx, 50, 52, 20); fs(ctx, C.dark); circ(ctx, 88, 14, 7); ctx.fillStyle = C.white; ctx.fill();
    },
    bus(ctx) {
      rr(ctx, -92, -56, 184, 108, 18); fs(ctx, C.orange); rr(ctx, -78, -42, 40, 34, 6); fs(ctx, C.lblue, 5); rr(ctx, -30, -42, 40, 34, 6); fs(ctx, C.lblue, 5); rr(ctx, 18, -42, 56, 34, 6); fs(ctx, C.lblue, 5);
      rr(ctx, -92, 16, 184, 10, 0); ctx.fillStyle = C.yellow; ctx.fill();
      circ(ctx, -52, 56, 20); fs(ctx, C.dark); circ(ctx, 52, 56, 20); fs(ctx, C.dark);
    },
    traffic(ctx) {
      rr(ctx, -34, -86, 68, 172, 22); fs(ctx, C.dark);
      [[-50, C.red], [0, C.yellow], [50, C.green]].forEach(([y, c], i) => { circ(ctx, 0, y, 22); fs(ctx, i === 0 ? c : '#546E7A', 5); });
    },
    hand_point(ctx) {
      rr(ctx, -80, -18, 92, 40, 18); fs(ctx, C.skin); rr(ctx, 6, -24, 76, 22, 11); fs(ctx, C.skin);
      for (let i = 0; i < 3; i++) { rr(ctx, 6, -2 + i * 0, 0, 0, 0); }
      rr(ctx, -34, 10, 56, 28, 14); fs(ctx, C.skin, 5); rr(ctx, -30, 34, 52, 26, 13); fs(ctx, C.skin, 5);
      rr(ctx, -92, -24, 26, 76, 8); fs(ctx, C.blue);
    },
  };

  const ICON_NAMES = Object.keys(ICONS);
  const ICON_ANIMS = ['none', 'pop', 'wobble', 'pulse', 'shake', 'float', 'spin', 'drop', 'slide_in', 'slam', 'fly_away', 'heartbeat', 'orbit'];

  function drawIcon(ctx, name, x, y, size = 200, opts = {}) {
    const fn = ICONS[name];
    if (!fn) return false;
    const { rot = 0, alpha = 1, flip = false, shadow = true } = opts;
    ctx.save();
    ctx.translate(x, y); ctx.rotate(rot); ctx.scale((flip ? -1 : 1) * size / 200, size / 200);
    ctx.globalAlpha = alpha;
    if (shadow) { ctx.shadowColor = 'rgba(27,20,38,0.28)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 8; }
    fn(ctx);
    ctx.restore();
    return true;
  }

  function easeOutBack(p) { if (p <= 0) return 0; if (p >= 1) return 1; return 1 - Math.exp(-7 * p) * Math.cos(12 * p); } // pegas teredam: melampaui ~16% lalu mengendap

  // p = progres kemunculan 0..1 (mis. dari getWordTriggerProgress). Sebelum p>0 ikon tidak digambar.
  function drawIconAnim(ctx, name, x, y, size = 200, anim = 'pop', t = 0, p = 1, opts = {}) {
    if (p <= 0) return false;
    const pop = Math.max(0.001, easeOutBack(Math.min(1, p)));
    let s = size * pop, rot = opts.rot || 0, dx = 0, dy = 0;
    if (anim === 'wobble') rot += Math.sin(t * 7) * 0.12;
    else if (anim === 'pulse') s *= 1 + Math.sin(t * 6) * 0.07;
    else if (anim === 'shake') dx = Math.sin(t * 38) * 7;
    else if (anim === 'float') dy = Math.sin(t * 3) * 10;
    else if (anim === 'spin') rot += t * 2.4;
    return drawIcon(ctx, name, x + dx, y + dy, s, { ...opts, rot, alpha: Math.min(1, p * 4) });
  }


  // ---- Visual kontekstual per adegan (v4.2) ----
  // scene.visuals = [{ icon, slot, anim, word | at, caption }]  (maks 3)
  const SLOTS = {
    top_center: { x: 540, y: 430, size: 300 },
    top_left: { x: 200, y: 440, size: 250 },
    top_right: { x: 880, y: 440, size: 250 },
    mid_left: { x: 200, y: 760, size: 230 },
    mid_right: { x: 880, y: 760, size: 230 },
    high_center: { x: 540, y: 250, size: 250 },
    above_head: { x: 540, y: 760, size: 210 },
    near_left: { x: 270, y: 960, size: 200 },
    near_right: { x: 810, y: 960, size: 200 },
  };
  const SLOT_NAMES = Object.keys(SLOTS);

  function visualStartTime(v, scene) {
    const st = Number(scene.start || 0);
    const en = Number(scene.end != null ? scene.end : st + 4);
    if (v.word) {
      const kw = String(v.word).toLowerCase().replace(/[^a-z0-9]/g, '');
      const words = Array.isArray(scene.words) ? scene.words : [];
      const w = words.find((x) => kw && String(x.word || '').toLowerCase().replace(/[^a-z0-9]/g, '').includes(kw));
      if (w && Number(w.start) >= 0) return Number(w.start);
    }
    if (typeof v.at === 'number') return st + Math.max(0, Math.min(0.95, v.at)) * (en - st);
    return st + 0.15;
  }

  function drawCaptionPill(ctx, text, x, y, p) {
    const label = String(text || '').toUpperCase().slice(0, 18);
    if (!label) return;
    ctx.save();
    ctx.globalAlpha = Math.min(1, p * 3);
    let fsz = 40;
    ctx.font = `900 ${fsz}px "Arial Black", Arial, sans-serif`;
    while (fsz > 24 && ctx.measureText(label).width > 400) { fsz -= 2; ctx.font = `900 ${fsz}px "Arial Black", Arial, sans-serif`; }
    const w = ctx.measureText(label).width + 56, h = 66;
    const cx = Math.max(58 + w / 2 + 34, Math.min(1022 - w / 2 - 34, x));
    ctx.translate(cx, y + (1 - Math.min(1, p)) * 24);
    rr(ctx, -w / 2, -h / 2, w, h, 20); ctx.fillStyle = '#FFFFFF'; ctx.fill(); ctx.lineWidth = 6; ctx.strokeStyle = INK; ctx.stroke();
    ctx.fillStyle = INK; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label, 0, 3);
    ctx.restore();
  }

  function easeOutBounce(x) {
    const n1 = 7.5625, d1 = 2.75;
    if (x < 1 / d1) return n1 * x * x;
    if (x < 2 / d1) return n1 * (x -= 1.5 / d1) * x + 0.75;
    if (x < 2.5 / d1) return n1 * (x -= 2.25 / d1) * x + 0.9375;
    return n1 * (x -= 2.625 / d1) * x + 0.984375;
  }
  const easeOutCubic = (x) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);

  // gerak ikon: kembalikan offset, skala, rotasi, alpha, dan penanda pop
  function iconMotion(anim, tl, p, slotX) {
    const m = { dx: 0, dy: 0, s: 1, rot: 0, a: 1, alive: true };
    const pop = Math.max(0.001, easeOutBack(Math.min(1, p)));
    switch (anim) {
      case 'none': m.s = 1; break;
      case 'wobble': m.s = pop; m.rot = Math.sin(tl * 7) * 0.12; break;
      case 'pulse': m.s = pop * (1 + Math.sin(tl * 6) * 0.07); break;
      case 'shake': m.s = pop; m.dx = Math.sin(tl * 38) * 7; break;
      case 'float': m.s = pop; m.dy = Math.sin(tl * 3) * 10; break;
      case 'spin': m.s = pop; m.rot = tl * 2.4; break;
      case 'heartbeat': m.s = pop * (1 + 0.13 * Math.pow(Math.max(0, Math.sin(tl * 9)), 3)); break;
      case 'orbit': m.s = pop; m.dx = Math.cos(tl * 3) * 18; m.dy = Math.sin(tl * 3) * 18; break;
      case 'drop': {
        const k = Math.min(1, tl / 0.75);
        m.dy = -(1 - easeOutBounce(k)) * 760; m.s = 1; m.rot = (1 - k) * 0.35;
        if (k >= 1) m.dy += Math.sin((tl - 0.75) * 3) * 6;
        break;
      }
      case 'slide_in': {
        const k = easeOutCubic(tl / 0.45), dir = slotX > 540 ? 1 : -1;
        m.dx = dir * (1 - k) * 720; m.s = 1; m.rot = dir * (1 - k) * 0.4;
        if (tl > 0.45) m.rot = Math.sin((tl - 0.45) * 6) * 0.05;
        break;
      }
      case 'slam': {
        const k = Math.min(1, tl / 0.18);
        m.s = 1 + (1 - k) * 1.5;
        m.dx = tl > 0.18 ? Math.sin(tl * 55) * 16 * Math.exp(-(tl - 0.18) * 9) : 0;
        m.dy = tl > 0.18 ? Math.cos(tl * 47) * 8 * Math.exp(-(tl - 0.18) * 9) : 0;
        m.a = Math.min(1, tl / 0.06);
        break;
      }
      case 'fly_away': {
        m.s = pop;
        const t2 = tl - 1.5;
        if (t2 > 0) {
          const e = t2 * t2;
          m.dx = (slotX > 540 ? 1 : -1) * (t2 * 260 + e * 300); m.dy = -(t2 * 420 + e * 500);
          m.s = Math.max(0.05, 1 - t2 * 0.9); m.rot = t2 * 2.2; m.a = Math.max(0, 1 - t2 * 1.6);
          if (m.a <= 0) m.alive = false;
        }
        break;
      }
      default: m.s = pop;
    }
    return m;
  }

  // ledakan garis kecil saat ikon muncul
  function drawBurst(ctx, x, y, r, tl) {
    if (tl < 0 || tl > 0.45) return;
    const k = tl / 0.45;
    ctx.save();
    ctx.globalAlpha = 1 - k; ctx.strokeStyle = INK; ctx.lineWidth = 6; ctx.lineCap = 'round';
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2 + 0.2, r0 = r * (1.05 + k * 0.35), r1 = r0 + 26 * (1 - k) + 8;
      ctx.beginPath(); ctx.moveTo(x + Math.cos(ang) * r0, y + Math.sin(ang) * r0); ctx.lineTo(x + Math.cos(ang) * r1, y + Math.sin(ang) * r1); ctx.stroke();
    }
    ctx.restore();
  }

  // ---- Chat gaya WhatsApp: scene.chat = [{from:'me'|'other', name, text, at | word}] (maks 4 pesan) ----
  function wrapText(ctx, text, maxW) {
    const words = String(text).split(/\s+/), lines = []; let cur = '';
    words.forEach((w) => {
      const test = cur ? cur + ' ' + w : w;
      if (ctx.measureText(test).width > maxW && cur) { lines.push(cur); cur = w; } else cur = test;
    });
    if (cur) lines.push(cur);
    return lines.slice(0, 3);
  }

  function drawChat(ctx, scene, t) {
    const msgs = (Array.isArray(scene.chat) ? scene.chat : []).filter((m) => m && m.text).slice(0, 4);
    if (!msgs.length) return false;
    const timed = msgs.map((m, i) => ({ m, at: visualStartTime(m.word || typeof m.at === 'number' ? m : { at: i / Math.max(1, msgs.length) * 0.8 }, scene) }));
    const first = Math.min(...timed.map((x) => x.at));
    if (t < first - 0.5) return true;
    const PX = 80, PW = 920, top = 120;
    // hitung tinggi tiap pesan
    ctx.font = '700 38px Arial, sans-serif';
    const items = timed.map(({ m, at }) => {
      const lines = wrapText(ctx, String(m.text).replace(/[*_`#]/g, '').slice(0, 70), 560);
      const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + 56;
      const hasName = m.from !== 'me' && m.name;
      return { m, at, lines, w, h: lines.length * 48 + 30 + (hasName ? 34 : 0), hasName };
    });
    const total = items.reduce((a, it) => a + it.h + 22, 0) + 150;
    const panelH = Math.min(660, total);
    ctx.save();
    const pIn = Math.min(1, Math.max(0, (t - (first - 0.5)) / 0.3));
    ctx.globalAlpha = pIn; ctx.translate(0, (1 - pIn) * -40);
    // panel
    rr(ctx, PX, top, PW, panelH, 40); ctx.fillStyle = '#ECE5DD'; ctx.fill(); ctx.lineWidth = 8; ctx.strokeStyle = INK; ctx.stroke();
    ctx.save(); ctx.beginPath(); rr(ctx, PX, top, PW, panelH, 40); ctx.clip();
    ctx.fillStyle = '#075E54'; ctx.fillRect(PX, top, PW, 96);
    ctx.restore();
    ctx.fillStyle = '#FFFFFF'; ctx.font = '900 40px Arial, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(String(scene.chat_title || 'Grup Chat').slice(0, 24), PX + 40, top + 50);
    // pesan
    let y = top + 120;
    items.forEach((it) => {
      const age = t - it.at;
      const typingStart = it.at - 0.55;
      if (t >= typingStart && age < 0 && it.m.from !== 'me') {
        // indikator mengetik "..."
        rr(ctx, PX + 30, y, 120, 64, 30); ctx.fillStyle = '#FFFFFF'; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.stroke();
        for (let d = 0; d < 3; d++) { circ(ctx, PX + 70 + d * 28, y + 32 + Math.sin(t * 9 + d) * 5, 7); ctx.fillStyle = INK; ctx.fill(); }
        return;
      }
      if (age < 0) return;
      const k = Math.min(1, age / 0.28), sc2 = easeOutBack(k);
      const mine = it.m.from === 'me';
      const bx = mine ? PX + PW - 30 - it.w : PX + 30;
      ctx.save();
      ctx.translate(bx + (mine ? it.w : 0), y + it.h); ctx.scale(Math.max(0.01, sc2), Math.max(0.01, sc2)); ctx.translate(-(bx + (mine ? it.w : 0)), -(y + it.h));
      rr(ctx, bx, y, it.w, it.h, 26); ctx.fillStyle = mine ? '#DCF8C6' : '#FFFFFF'; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = INK; ctx.stroke();
      let ty = y + 15;
      if (it.hasName) { ctx.font = '900 28px Arial, sans-serif'; ctx.fillStyle = '#C2185B'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(String(it.m.name).slice(0, 14), bx + 28, ty + 15); ty += 34; }
      ctx.font = '700 38px Arial, sans-serif'; ctx.fillStyle = INK; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      it.lines.forEach((l, li) => ctx.fillText(l, bx + 28, ty + 24 + li * 48));
      ctx.restore();
      y += it.h + 22;
    });
    ctx.restore();
    return true;
  }

  function drawSceneVisuals(ctx, scene, t) {
    if (drawChat(ctx, scene, t)) return;
    const list = Array.isArray(scene.visuals) ? scene.visuals.slice(0, 3) : [];
    list.forEach((v, i) => {
      if (!v || !ICONS[v.icon]) return;
      // saat close_up karakter membesar, jadi slot dekat karakter dipindah ke atas agar tidak menutupi wajah
      const closeUp = scene.camera_angle === 'close_up';
      const remap = { above_head: 'top_center', near_left: 'top_left', near_right: 'top_right' };
      const slotName = closeUp && remap[v.slot] ? remap[v.slot] : v.slot;
      const slot = SLOTS[slotName] || SLOTS[['top_center', 'top_left', 'top_right'][i]];
      const at = visualStartTime(v, scene);
      if (t < at) return;
      const tl = t - at;
      const p = Math.min(1, tl / 0.35);
      const anim = ICON_ANIMS.includes(v.anim) ? v.anim : 'pop';
      const m = iconMotion(anim, tl, p, slot.x);
      if (!m.alive) return;
      const size = slot.size * (Number(v.scale) > 0 ? Math.min(1.4, Number(v.scale)) : 1);
      const cx = slot.x + m.dx, cy = slot.y + m.dy;
      const discR = size * 0.5 * (anim === 'pop' || anim === 'wobble' || anim === 'pulse' ? Math.max(0.2, Math.min(1.1, p)) : m.s);
      drawBurst(ctx, slot.x, slot.y, size * 0.5, tl);
      if (anim === 'slam' && tl > 0.16 && tl < 0.6) {
        ctx.save(); ctx.globalAlpha = 1 - (tl - 0.16) / 0.44; ctx.strokeStyle = INK; ctx.lineWidth = 8;
        ctx.beginPath(); ctx.arc(slot.x, slot.y, size * 0.5 + (tl - 0.16) * 520, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
      }
      ctx.save();
      ctx.globalAlpha = Math.min(1, p * 3) * 0.94 * m.a;
      circ(ctx, cx, cy, discR);
      ctx.fillStyle = '#FFFFFF'; ctx.fill(); ctx.lineWidth = 7; ctx.strokeStyle = INK; ctx.stroke();
      ctx.restore();
      ctx.save(); ctx.globalAlpha = m.a;
      drawIcon(ctx, v.icon, cx, cy, size * 0.74 * (anim === 'pop' || anim === 'wobble' || anim === 'pulse' ? Math.max(0.001, easeOutBack(Math.min(1, p))) : m.s) * (anim === 'pop' || anim === 'wobble' || anim === 'pulse' ? 1 : 1), { rot: m.rot, alpha: Math.min(1, p * 4) });
      ctx.restore();
      // caption baru muncul setelah ikon mendarat (cegah pill melayang saat ikon masih di luar layar)
      const landed = Math.abs(m.dx) < 30 && m.dy > -30;
      if (v.caption && m.a > 0.5 && landed) drawCaptionPill(ctx, v.caption, cx, cy + size * 0.62, p);
    });
  }

  const api = { drawIcon, drawIconAnim, drawSceneVisuals, drawChat, ICON_NAMES, ICON_ANIMS, SLOT_NAMES };
  if (typeof window !== 'undefined') Object.assign(window, api);
  if (typeof globalThis !== 'undefined') Object.assign(globalThis, api);
})();

/* ===== ZOO v1: 50 hewan kartun flat yang bergerak (digambar langsung di canvas) ===== */
;(function(){try{
(function(){
const INK='#1B1426', LW=2;
const oc=(c)=>(typeof c==='string'&&c[0]==='#'&&c.length===7)?mix(c,'#1B1426',.55):'rgba(27,20,38,.45)';
function h2r(h){h=h.replace('#','');return [parseInt(h.slice(0,2),16),parseInt(h.slice(2,4),16),parseInt(h.slice(4,6),16)];}
function mix(a,b,t){const A=h2r(a),B=h2r(b);return '#'+A.map((v,i)=>Math.round(v+(B[i]-v)*t).toString(16).padStart(2,'0')).join('');}
const dark=(c,t=.3)=>mix(c,'#2a1240',t), light=(c,t=.4)=>mix(c,'#ffffff',t);
function path(ctx,pts,closed=true){
  const n=pts.length; ctx.beginPath();
  if(closed){
    const P=i=>pts[(i+n)%n];
    ctx.moveTo(P(0)[0],P(0)[1]);
    for(let i=0;i<n;i++){const p0=P(i-1),p1=P(i),p2=P(i+1),p3=P(i+2);
      ctx.bezierCurveTo(p1[0]+(p2[0]-p0[0])/6,p1[1]+(p2[1]-p0[1])/6,p2[0]-(p3[0]-p1[0])/6,p2[1]-(p3[1]-p1[1])/6,p2[0],p2[1]);}
    ctx.closePath();
  } else {
    const P=i=>pts[Math.max(0,Math.min(n-1,i))];
    ctx.moveTo(P(0)[0],P(0)[1]);
    for(let i=0;i<n-1;i++){const p0=P(i-1),p1=P(i),p2=P(i+1),p3=P(i+2);
      ctx.bezierCurveTo(p1[0]+(p2[0]-p0[0])/6,p1[1]+(p2[1]-p0[1])/6,p2[0]-(p3[0]-p1[0])/6,p2[1]-(p3[1]-p1[1])/6,p2[0],p2[1]);}
  }
}
function shape(ctx,pts,col,o={}){
  const sh=o.shade===undefined?1:o.shade;
  path(ctx,pts); ctx.fillStyle=sh?dark(col):col; ctx.fill();
  if(sh){ctx.save();path(ctx,pts);ctx.clip();ctx.translate(-5,-7);path(ctx,pts);ctx.fillStyle=col;ctx.fill();ctx.restore();}
  if(o.fx){ctx.save();path(ctx,pts);ctx.clip();o.fx();ctx.restore();}
  path(ctx,pts);ctx.lineWidth=o.lw||LW;ctx.strokeStyle=oc(col);ctx.lineJoin='round';ctx.stroke();
}
function limb(ctx,pts,w,col,o={}){
  ctx.lineCap='round';ctx.lineJoin='round';
  path(ctx,pts,false);ctx.strokeStyle=oc(col);ctx.lineWidth=w+LW*1.6;ctx.stroke();
  path(ctx,pts,false);ctx.strokeStyle=col;ctx.lineWidth=w;ctx.stroke();
}
function ell(ctx,x,y,rx,ry,col,o={}){
  const rot=o.rot||0;ctx.beginPath();ctx.ellipse(x,y,rx,ry,rot,0,Math.PI*2);
  ctx.fillStyle=col;ctx.fill();
  if(o.lw!==0){ctx.lineWidth=o.lw||LW*.8;ctx.strokeStyle=oc(col);ctx.stroke();}
}
function blink(t,seed=0){const k=((t*0.8+seed*1.7)%2.6);return k<0.13?Math.max(.08,Math.abs(k-.065)/.065):1;}
function eye(ctx,x,y,r,t,o={}){
  const b=blink(t,o.seed||0), lx=o.lx===undefined?.22:o.lx, ly=o.ly||0;
  ctx.save();ctx.translate(x,y);ctx.scale(1,b);
  ctx.beginPath();ctx.ellipse(0,0,r,r*1.12,0,0,7);ctx.fillStyle=o.white||'#fff';ctx.fill();
  ctx.lineWidth=1.2;ctx.strokeStyle='rgba(27,20,38,.6)';ctx.stroke();
  ctx.beginPath();ctx.ellipse(r*lx,r*ly,r*.58,r*.7,0,0,7);ctx.fillStyle=o.pupil||INK;ctx.fill();
  ctx.beginPath();ctx.arc(r*lx+r*.2,r*ly-r*.25,r*.22,0,7);ctx.fillStyle='#fff';ctx.fill();
  ctx.restore();
}
function poly(ctx,pts,col,lw){ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));ctx.closePath();ctx.fillStyle=col;ctx.fill();ctx.lineWidth=lw||LW*.8;ctx.lineJoin='round';ctx.strokeStyle=oc(col);ctx.stroke();}
function stroke(ctx,pts,w,col,closed){path(ctx,pts,!!closed);ctx.lineCap='round';ctx.lineWidth=w;ctx.strokeStyle=col;ctx.stroke();}
window.ZOO={INK,LW,mix,dark,light,path,shape,limb,ell,eye,blink,poly,stroke,reg:{}};
})();

(function(){
const {INK,LW,mix,dark,light,path,shape,limb,ell,eye,poly,stroke}=ZOO;
const TAU=Math.PI*2;
function ear(ctx,P,type,hs,col,inner,t,far){
  const e=P.earL||hs*.8, w=Math.sin(t*5)*.04;
  ctx.save(); if(far){ctx.translate(-hs*.25,-hs*.05);}
  if(type==='pointy'){ctx.rotate(w); shape(ctx,[[-.3*hs,.15*hs],[-.25*hs,-.55*e],[.02*hs,-e],[.34*hs,-.05*e]],col); path(ctx,[[-.12*hs,0],[-.1*hs,-.4*e],[.02*hs,-.7*e],[.2*hs,0]]);ctx.fillStyle=inner;ctx.fill();}
  else if(type==='round'){ctx.rotate(w);shape(ctx,[[-.4*hs,.2*hs],[-.42*hs,-.4*hs],[0,-.6*hs],[.4*hs,-.35*hs],[.4*hs,.2*hs]],col);ell(ctx,0,-.15*hs,.17*hs,.2*hs,inner,{lw:0});}
  else if(type==='long'){ctx.rotate(-.25+w*2);shape(ctx,[[-.22*hs,.1*hs],[-.3*hs,-.5*e],[-.05*hs,-e*1.0],[.22*hs,-.5*e],[.22*hs,.1*hs]],col);path(ctx,[[-.08*hs,0],[-.1*hs,-.5*e],[-.02*hs,-.8*e],[.1*hs,-.4*e],[.1*hs,0]]);ctx.fillStyle=inner;ctx.fill();}
  else if(type==='floppy'){ctx.rotate(w*2);shape(ctx,[[-.3*hs,-.1*hs],[.25*hs,-.15*hs],[.42*hs,.55*hs],[.05*hs,.95*hs],[-.25*hs,.5*hs]],col);}
  else if(type==='side'){ctx.rotate(.5+w*2);shape(ctx,[[-.2*hs,0],[-.9*hs,-.1*hs],[-1.1*hs,.2*hs],[-.4*hs,.35*hs]],col);}
  ctx.restore();
}
function spots(ctx,list,col){ctx.fillStyle=col;list.forEach(s=>{ctx.beginPath();ctx.ellipse(s[0],s[1],s[2],s[3]||s[2],s[4]||0,0,7);ctx.fill();});}
function quad(ctx,P,t){
  const c=P.col, L=P.L,H=P.H,lh=P.legH,lw=P.legW,hs=P.head, sn=P.snout||10;
  const ph=t*TAU*(P.hz||1.4);
  const bob=P.hop?-Math.abs(Math.sin(ph*.5))*P.hop:Math.sin(ph*2)*2.2;
  const cy=-lh-H*.5+bob;
  const belly=P.belly===undefined?light(c,.5):P.belly;
  const hipY=cy+H*.28, legLen=lh+H*.22;
  const leg=(x,off,far)=>{
    const a=Math.sin(ph+off)*(P.hop?.15:.5);
    const lift=Math.max(0,Math.cos(ph+off))*(P.hop?lh*.5:lh*.2);
    const hx=x,hy=hipY;
    const fx=hx+Math.sin(a)*legLen*.9, fy=Math.min(0,hy+Math.cos(a)*legLen*.95-lift)-(P.hop&&Math.abs(Math.sin(ph*.5))>.3?bob*-.0:0);
    const kx=(hx+fx)/2+(x>0?-5:5)*(P.legBend||1), ky=(hy+fy)/2;
    const lc=far?dark(P.legCol||c,.35):(P.legCol||c);
    limb(ctx,[[hx,hy],[kx,ky],[fx,fy-3]],lw,lc);
    const pc=P.hoof||(far?dark(P.pawCol||c,.4):(P.pawCol||light(c,.0)));
    if(P.hoof) ell(ctx,fx+3,fy-3,lw*.62,lw*.42,P.hoof,{lw:LW*.7}); else ell(ctx,fx+4,fy-3,lw*.8,lw*.46,far?dark(P.pawCol||c,.3):(P.pawCol||c),{lw:LW*.75});
  };
  const fxp=L*.3, rxp=-L*.32;
  if(!P.hop){leg(fxp+8,Math.PI,true);leg(rxp+8,0,true);} else {leg(fxp+8,.4,true);leg(rxp+8,.4,true);}
  // tail
  const rx=-L/2+6, ry=cy-H*.08, tt=P.tail||'wag';
  const sw=Math.sin(t*TAU*1.2);
  const tc=P.tailCol||c;
  if(tt==='wag'||tt==='long'){const n=tt==='long'?1.6:.9;limb(ctx,[[rx,ry],[rx-14*n,ry-6+sw*3],[rx-26*n,ry-20+sw*5],[rx-30*n,ry-38*n+sw*8]],P.tailW||9,tc);}
  else if(tt==='tuft'){limb(ctx,[[rx,ry],[rx-8,ry+14],[rx-10,ry+34+sw*2]],6,tc);shape(ctx,[[rx-16,ry+30],[rx-10,ry+26],[rx-4,ry+32],[rx-8,ry+52],[rx-15,ry+48]],P.tuft||'#333');}
  else if(tt==='bushy'){ctx.save();ctx.translate(rx,ry);ctx.rotate(-.5+sw*.12+(P.tailUp||0));shape(ctx,[[0,-8],[-26,-16],[-52,-6],[-60,8],[-34,16],[0,10]],tc);if(P.tailTip){ctx.save();path(ctx,[[0,-8],[-26,-16],[-52,-6],[-60,8],[-34,16],[0,10]]);ctx.clip();ctx.fillStyle=P.tailTip;ctx.fillRect(-70,-30,28,60);ctx.restore();path(ctx,[[0,-8],[-26,-16],[-52,-6],[-60,8],[-34,16],[0,10]]);ctx.lineWidth=LW;ctx.strokeStyle=INK;ctx.stroke();}ctx.restore();}
  else if(tt==='squirrel'){ctx.save();ctx.translate(rx+4,ry);ctx.rotate(-.2+sw*.06);shape(ctx,[[0,0],[-10,-40],[-4,-78],[18,-92],[34,-70],[26,-34],[14,-2]],tc);ctx.restore();}
  else if(tt==='curly'){limb(ctx,[[rx,ry],[rx-10,ry-8],[rx-14,ry-18],[rx-6,ry-24],[rx-2,ry-16],[rx-8,ry-12]],5,tc);}
  else if(tt==='nub'){ell(ctx,rx-3,ry,8,7,tc);}
  else if(tt==='flow'){ctx.save();ctx.translate(rx,ry);ctx.rotate(sw*.07);shape(ctx,[[0,-6],[-18,2],[-30,30],[-26,64],[-12,56],[-6,30],[2,10]],P.mane||dark(c,.3));ctx.restore();}
  else if(tt==='thin'){limb(ctx,[[rx,ry],[rx-18,ry+6],[rx-34,ry-6+sw*5],[rx-56,ry+4+sw*8],[rx-74,ry-8+sw*8]],4,tc);}
  // body
  const bp=[[-L*.5,cy-H*.12],[-L*.34,cy-H*.5],[0,cy-H*.52-(P.back||0)],[L*.34,cy-H*.5],[L*.52,cy-H*.22],[L*.54,cy+H*.1],[L*.3,cy+H*.5],[0,cy+H*.52],[-L*.32,cy+H*.5],[-L*.52,cy+H*.15]];
  const neckLen=P.neck||0;
  const hx=L/2+(P.nx===undefined?12:P.nx), hy=cy-H*.28-neckLen+(P.hy||0)+Math.sin(ph*2+1)*1.5;
  if(neckLen>10){limb(ctx,[[L*.3,cy-H*.15],[L*.38+neckLen*.2,cy-H*.3-neckLen*.5],[hx-6,hy+hs*.3]],P.neckW||hs*1.0,c);}
  shape(ctx,bp,c,{fx:()=>{
    if(belly)ell(ctx,L*.05,cy+H*.66,L*.46,H*.3,belly,{lw:0});
    if(P.stripes){ctx.fillStyle=P.stripes;for(let i=-3;i<=3;i++){const x=i*L*.12;ctx.beginPath();ctx.moveTo(x-5,cy-H*.6);ctx.quadraticCurveTo(x+9,cy-H*.1,x+(P.stripeV?-2:4),cy+H*.4);ctx.quadraticCurveTo(x+11,cy-H*.1,x+7,cy-H*.6);ctx.fill();}}
    if(P.spots)spots(ctx,P.spots.map(s=>[s[0]*L,cy+s[1]*H,s[2]*(P.spotS||1),s[3]]),P.spotCol||'#222');
    if(P.deco)P.deco(ctx,cy);
  }});
  if(P.mane&&P.maneStyle==='spike'){ctx.save();ctx.translate(hx-6,hy+4);const pts=[];for(let i=0;i<14;i++){const a=i/14*TAU,r=(i%2?hs*1.35:hs*1.75);pts.push([Math.cos(a)*r,Math.sin(a)*r]);}shape(ctx,pts,P.mane);ctx.restore();}
  if(P.mane&&P.maneStyle==='crest'){const pts=[[hx-hs*.6,hy-hs*.9]];for(let i=0;i<5;i++)pts.push([hx-hs*.7-i*(neckLen*.12+8),hy-hs*.5+i*(neckLen*.22+7)-6]);for(let i=4;i>=0;i--)pts.push([hx-hs*.2-i*(neckLen*.12+8),hy-hs*.1+i*(neckLen*.22+7)]);shape(ctx,pts,P.mane);}
  if(P.hump){P.hump.forEach(hh=>{ctx.save();shape(ctx,[[hh-26,cy-H*.35],[hh-14,cy-H*.95],[hh+6,cy-H*1.15],[hh+24,cy-H*.8],[hh+28,cy-H*.35]],c);ctx.restore();});}
  if(P.wool){ // fluffy cloud
    const pts=[];for(let i=0;i<12;i++){const a=i/12*TAU;pts.push([Math.cos(a)*L*.55*(i%2?1:.9),cy+Math.sin(a)*H*.62*(i%2?1:.92)]);}
    shape(ctx,pts,P.wool,{shade:1});}
  // near legs
  if(!P.hop){leg(fxp-6,0,false);leg(rxp-6,Math.PI,false);} else {leg(fxp-6,.4,false);leg(rxp-6,.4,false);}
  // head
  ctx.save();ctx.translate(hx,hy);ctx.rotate(P.tilt||0);
  const sh=P.snoutH||1;
  if(P.ears&&P.earBack!==false&&P.ears!=='floppy'&&P.ears!=='side'){ctx.save();ctx.translate(-hs*.1,-hs*.78);ear(ctx,P,P.ears,hs,dark(P.earCol||c,.3),P.earIn||'#f6a5b5',t,true);ctx.restore();}
  if(P.horns){const hc=P.hornCol||'#f3ead0';ctx.save();ctx.translate(hs*.1,-hs*.85);P.horns(ctx,hs,hc);ctx.restore();}
  if(P.trunk){const sg=Math.sin(t*TAU*.9)*6;limb(ctx,[[hs*.7,hs*.1],[hs*1.5+sg*.3,hs*.8],[hs*1.4+sg,hs*1.9],[hs*1.0+sg*1.6,hs*2.5],[hs*.7+sg*1.8,hs*2.4]],hs*.62,c);}
  const hp=[[-hs*.85,hs*.55],[-hs,-hs*.05],[-hs*.62,-hs*.8],[0,-hs],[hs*.6,-hs*.76],[hs+sn*.5,-.3*hs*sh],[hs+sn,-.12*hs*sh],[hs+sn,.28*hs*sh],[hs*.7,.72*hs],[hs*.1,.9*hs]];
  shape(ctx,hp,c,{fx:()=>{ if(P.muzzle)ell(ctx,hs+sn*.7,hs*.22*sh,hs*.55+sn*.5,hs*.42*sh,P.muzzle,{lw:0}); if(P.faceDeco)P.faceDeco(ctx,hs,sn); }});
  if(P.snoutDisk){ell(ctx,hs+sn,hs*.1,hs*.3,hs*.4,P.snoutDisk,{lw:LW*.8});ell(ctx,hs+sn+3,hs*.02,3,4,INK,{lw:0});ell(ctx,hs+sn+3,hs*.22,3,4,INK,{lw:0});}
  else ell(ctx,hs+sn-hs*.06,-.12*hs*sh,hs*.2,hs*.15,P.noseCol||INK,{lw:LW*.4});
  // mouth
  ctx.beginPath();ctx.moveTo(hs+sn-hs*.06,.05*hs*sh);ctx.quadraticCurveTo(hs*.7+sn*.3,.38*hs*sh,hs*.45,.3*hs*sh);ctx.lineWidth=LW*.6;ctx.strokeStyle=INK;ctx.lineCap='round';ctx.stroke();
  if(P.tusks){ctx.save();ctx.translate(hs*.7,hs*.5);shape(ctx,[[0,0],[hs*.3,hs*.5],[hs*.1,hs*.95],[-hs*.12,hs*.5]],'#fffbe6',{shade:0,lw:LW*.8});ctx.restore();}
  if(P.whisk){ctx.strokeStyle=INK;ctx.lineWidth=2;for(let i=-1;i<=1;i++){ctx.beginPath();ctx.moveTo(hs*.8,hs*.12+i*4);ctx.lineTo(hs*.8+hs*.8,hs*.02+i*10);ctx.stroke();}}
  if(P.eyePatch)ell(ctx,hs*.3,-hs*.12,hs*.3,hs*.36,P.eyePatch,{lw:0,rot:.5});
  eye(ctx,hs*.3,-hs*.15,hs*(P.eyeS||.24),t,{seed:P.seed||0,lx:.3});
  if(P.brow){ctx.beginPath();ctx.moveTo(hs*.05,-hs*.5);ctx.lineTo(hs*.55,-hs*.38);ctx.lineWidth=LW*.9;ctx.strokeStyle=INK;ctx.stroke();}
  if(P.hornNose){shape(ctx,[[hs+sn*.3,-hs*.35],[hs+sn*.5,-hs*1.1],[hs+sn*.9,-hs*.3]],'#e8dcc0',{shade:0});}
  if(P.ears==='floppy'||P.ears==='side'){ctx.save();ctx.translate(-hs*.1,-hs*.45);ear(ctx,P,P.ears,hs,P.earCol||dark(c,.2),P.earIn,t,false);ctx.restore();}
  else if(P.ears){ctx.save();ctx.translate(hs*.15,-hs*.82);ear(ctx,P,P.ears,hs,P.earCol||c,P.earIn||'#f6a5b5',t,false);ctx.restore();}
  ctx.restore();
}
ZOO.quad=quad;
const R=(o)=>o;
const antl=(c)=>(ctx,hs,hc)=>{limb(ctx,[[0,0],[-6,-hs*.6],[-14,-hs*.9]],5,'#8b5a2b');limb(ctx,[[-8,-hs*.5],[6,-hs*.75]],4,'#8b5a2b');limb(ctx,[[-12,-hs*.8],[-26,-hs*1.05]],4,'#8b5a2b');};
const horn=(ctx,hs,hc)=>{shape(ctx,[[-6,0],[-2,-hs*.5],[10,-hs*.6],[6,-hs*.15],[8,0]],hc,{shade:0,lw:LW*.8});};
const SP={
dog:{L:108,H:56,legH:44,legW:16,head:30,snout:14,neck:6,col:'#c98b4e',ears:'floppy',earCol:'#8a5326',tail:'wag',muzzle:'#f3d9b1',eyePatch:'#6b3f1c',noseCol:INK,deco:null},
cat:{L:96,H:44,legH:38,legW:13,head:27,snout:5,col:'#f29a3b',ears:'pointy',tail:'long',stripes:'#c8691a',muzzle:'#fff0d8',whisk:1,hz:1.7,earIn:'#f7b0b6',noseCol:'#e86a80'},
cow:{L:128,H:68,legH:48,legW:18,head:32,snout:16,col:'#ffffff',ears:'side',earCol:'#333',horns:horn,tail:'tuft',tuft:'#222',spots:[[-.25,-.1,16,12],[.1,.15,13,16,.5],[.28,-.25,11,9],[-.05,-.35,9,7]],muzzle:'#f6b6b6',hoof:'#3b2a2a',belly:'#f6d9d9',hz:1.2,noseCol:'#d77'},
pig:{L:112,H:64,legH:28,legW:18,head:30,snout:6,col:'#f7a8b8',ears:'floppy',earCol:'#e88aa0',tail:'curly',snoutDisk:'#f48aa3',hz:1.8,belly:'#fbc9d3',hoof:'#a35a6c',nx:10},
horse:{L:128,H:56,legH:78,legW:13,head:28,snout:26,snoutH:.85,neck:40,neckW:26,nx:16,col:'#a8683a',ears:'pointy',earL:26,earCol:'#a8683a',earIn:'#7a4521',mane:'#2d1a10',maneStyle:'crest',tail:'flow',hoof:'#2b1d17',tilt:.45,belly:'#c48a58',hz:1.3,noseCol:'#4a2a1a',muzzle:'#c9956a'},
sheep:{L:96,H:60,legH:34,legW:11,head:23,snout:8,col:'#3d3340',legCol:'#3d3340',wool:'#f5f1ea',ears:'side',earCol:'#3d3340',tail:'nub',tailCol:'#f5f1ea',belly:false,nx:6,hy:4,hz:1.3,hoof:'#1b1426',muzzle:null},
elephant:{L:148,H:98,legH:50,legW:36,head:46,snout:0,col:'#9aa8bd',ears:'side',earCol:'#aab6c9',tusks:1,trunk:1,tail:'tuft',tuft:'#6c7a90',tailCol:'#9aa8bd',hz:1,nx:18,hy:4,pawCol:'#cfd8e6',eyeS:.14,belly:'#c0cadb',noseCol:'#9aa8bd'},
giraffe:{L:96,H:54,legH:96,legW:12,head:23,snout:14,neck:104,neckW:21,nx:14,col:'#f6c453',ears:'pointy',earL:16,earCol:'#f6c453',earIn:'#b8742a',horns:(ctx,hs)=>{limb(ctx,[[-2,0],[-4,-14]],4,'#b8742a');ell(ctx,-4,-18,5,5,'#8a4a1f');},tail:'tuft',tuft:'#8a4a1f',spots:[[-.3,-.2,12,10,.3],[0,.15,11,9],[.25,-.25,10,12],[-.1,-.45,8,6]],spotCol:'#c4742a',spotS:1.1,hoof:'#3b2a1a',belly:'#fbe3a0',tilt:.2,hz:1.1,muzzle:'#fbe3a0'},
lion:{L:112,H:56,legH:44,legW:18,head:28,snout:8,col:'#e5a640',mane:'#a2561f',maneStyle:'spike',ears:'round',earCol:'#e5a640',earIn:'#a2561f',tail:'tuft',tuft:'#a2561f',muzzle:'#f8dca0',hz:1.3,noseCol:'#6b3a1c',whisk:1,nx:10},
tiger:{L:116,H:54,legH:42,legW:18,head:28,snout:9,col:'#f08a24',stripes:'#2a1a1a',ears:'round',earCol:'#f08a24',earIn:'#fff',tail:'long',tailCol:'#f08a24',muzzle:'#fff4e0',belly:'#fff4e0',whisk:1,hz:1.4,noseCol:'#e86a80',nx:10},
zebra:{L:116,H:56,legH:62,legW:13,head:26,snout:22,snoutH:.9,neck:28,neckW:23,nx:14,col:'#fafafa',stripes:'#1b1426',ears:'pointy',earL:20,earCol:'#fafafa',earIn:'#222',mane:'#1b1426',maneStyle:'crest',tail:'flow',hoof:'#1b1426',tilt:.3,belly:'#fff',muzzle:'#7a7a8a',stripeV:1,hz:1.3},
bear:{L:116,H:80,legH:34,legW:26,head:34,snout:14,col:'#7a4a2b',ears:'round',earCol:'#7a4a2b',earIn:'#c9996a',tail:'nub',muzzle:'#d1a273',hz:1.1,belly:false,nx:12,hy:6,noseCol:INK},
wolf:{L:112,H:50,legH:50,legW:14,head:28,snout:22,snoutH:.8,col:'#8d97a6',ears:'pointy',earL:26,earCol:'#8d97a6',earIn:'#d6dbe4',tail:'bushy',muzzle:'#dfe5ee',belly:'#dfe5ee',hz:1.4,nx:12},
fox:{L:100,H:42,legH:38,legW:12,head:26,snout:20,snoutH:.75,col:'#ee7a1f',ears:'pointy',earL:28,earCol:'#ee7a1f',earIn:'#1b1426',tail:'bushy',tailTip:'#fff',muzzle:'#fff3e0',belly:'#fff3e0',legCol:'#3a241a',pawCol:'#3a241a',hz:1.5,nx:10},
deer:{L:104,H:48,legH:66,legW:11,head:22,snout:18,snoutH:.8,neck:26,neckW:18,nx:12,col:'#c28a55',ears:'pointy',earL:20,earCol:'#c28a55',earIn:'#f6d1b1',horns:antl(),tail:'nub',tailCol:'#fff',spots:[[-.3,-.3,3],[-.1,-.4,3],[.1,-.3,3],[.25,-.4,3],[-.2,-.1,3],[0,-.15,3],[.2,-.1,3]],spotCol:'#fff3d8',hoof:'#3a2a20',belly:'#f6e2c4',tilt:.2,hz:1.3,noseCol:INK},
rabbit:{L:70,H:56,legH:20,legW:16,head:28,snout:8,col:'#d8d2e0',hop:34,ears:'long',earL:68,earCol:'#d8d2e0',earIn:'#f3a8b8',tail:'nub',tailCol:'#fff',belly:'#fff',hz:1.1,noseCol:'#e86a80',nx:6,hy:4,whisk:1,legBend:-1.5},
mouse:{L:60,H:38,legH:16,legW:10,head:22,snout:16,snoutH:.7,col:'#aab2c0',ears:'round',earCol:'#aab2c0',earIn:'#f6a5b5',earL:30,tail:'thin',tailCol:'#f2b4c2',belly:'#e5e8ee',hz:2,noseCol:'#e86a80',nx:4,hy:4,whisk:1},
rhino:{L:136,H:84,legH:38,legW:28,head:42,snout:22,col:'#8f9aa3',ears:'pointy',earL:18,earCol:'#8f9aa3',earIn:'#c0c8cf',hornNose:1,tail:'tuft',tuft:'#6c767e',tailCol:'#8f9aa3',pawCol:'#aab4bc',hz:1,belly:'#bcc5cc',nx:12,hy:10,eyeS:.14,tilt:.15},
hippo:{L:136,H:84,legH:28,legW:30,head:44,snout:24,snoutH:1.5,col:'#8d7fb0',ears:'round',earL:14,earCol:'#8d7fb0',earIn:'#d9a4c8',tail:'nub',muzzle:'#c9b9e0',belly:'#c2b6dc',hz:1,nx:10,hy:8,eyeS:.14,pawCol:'#a89ac8',noseCol:'#5a4a80'},
camel:{L:124,H:56,legH:74,legW:14,head:22,snout:18,neck:48,neckW:18,nx:22,col:'#d8a85c',hump:[-18,30],ears:'round',earL:10,earCol:'#d8a85c',tail:'tuft',tuft:'#a87a38',tailCol:'#d8a85c',hoof:'#7a5a2a',tilt:.35,belly:'#f0d09a',hz:1.1,muzzle:'#f0d09a'},
panda:{L:108,H:78,legH:32,legW:26,head:34,snout:8,col:'#fafafa',legCol:'#1b1426',pawCol:'#1b1426',ears:'round',earCol:'#1b1426',earIn:'#1b1426',eyePatch:'#1b1426',tail:'nub',tailCol:'#fff',belly:false,hz:1.1,nx:10,hy:6,noseCol:INK,deco:(ctx,cy)=>{ctx.fillStyle='#1b1426';ctx.beginPath();ctx.ellipse(46,cy-4,16,40,.1,0,7);ctx.fill();}},
monkey:{L:76,H:52,legH:40,legW:12,head:26,snout:8,col:'#8b5a2b',ears:'round',earCol:'#8b5a2b',earIn:'#f1c9a0',tail:'thin',tailCol:'#8b5a2b',muzzle:'#f1c9a0',belly:'#d8b080',hz:1.5,nx:6,hy:2,noseCol:INK,faceDeco:(ctx,hs)=>{ell(ctx,hs*.35,0,hs*.6,hs*.55,'#f1c9a0',{lw:0});}},
squirrel:{L:60,H:40,legH:20,legW:10,head:22,snout:10,col:'#c56a2c',ears:'pointy',earL:14,earCol:'#c56a2c',earIn:'#f1c9a0',tail:'squirrel',tailCol:'#c56a2c',belly:'#fff0d8',hz:1.8,nx:4,hy:4,hop:10,whisk:1,noseCol:INK}
};
for(const k in SP){ZOO.reg[k]=(ctx,t)=>quad(ctx,SP[k],t);}
ZOO.QUADS=Object.keys(SP);
})();

(function(){
const {INK,LW,mix,dark,light,path,shape,limb,ell,eye,poly,stroke}=ZOO;
const TAU=Math.PI*2;
function rot(x,y,a){return [x*Math.cos(a)-y*Math.sin(a),x*Math.sin(a)+y*Math.cos(a)];}
function wing(ctx,P,ox,oy,ang,sc,col){
  ctx.save();ctx.translate(ox,oy);ctx.rotate(ang);ctx.scale(sc,sc);
  const wl=P.wl,wh=P.wh;
  shape(ctx,[[6,-wh*.35],[-wl*.35,-wh*.8],[-wl*.8,-wh*.6],[-wl,-wh*.15],[-wl*.9,wh*.05],[-wl*.95,wh*.25],[-wl*.7,wh*.2],[-wl*.72,wh*.5],[-wl*.45,wh*.4],[-wl*.42,wh*.7],[-wl*.18,wh*.5],[4,wh*.45]],col,{fx:()=>{ctx.fillStyle=P.wingTip||dark(col,.25);ctx.beginPath();ctx.ellipse(-wl*.85,0,wl*.3,wh*.9,0,0,7);ctx.fill();}});
  ctx.restore();
}
function foot(ctx,x,y,col,web){
  if(web){poly(ctx,[[x-2,y-3],[x+14,y-3],[x+20,y+1],[x+8,y+2],[x-2,y+1]],col,LW*.7);}
  else{ell(ctx,x+5,y-2,9,4,col,{lw:LW*.7});}
}
function bird(ctx,P,t){
  const ph=t*TAU*(P.hz||1.6), fly=P.mode==='fly';
  const bob=fly?Math.sin(ph)*-7:-Math.abs(Math.sin(ph))*2.5;
  const base=fly?(P.flyY||90):P.legH;
  const bw=P.bw,bh=P.bh,tilt=P.tilt||0;
  const cx=0,cy=-base-bh/2+bob;
  const lc=P.legCol||'#f0a030';
  const leg=(x,off,far)=>{
    if(fly){ if(far)return; limb(ctx,[[x,cy+bh*.3],[x-6,cy+bh*.5+4],[x-14,cy+bh*.5+8]],5,lc);return;}
    const a=Math.sin(ph*.5+off)*.55, lift=Math.max(0,Math.cos(ph*.5+off))*8;
    const hx=x,hy=cy+bh*.35,len=base+bh*.15;
    const fx=hx+Math.sin(a)*len*.7, fy=Math.min(0,hy+Math.cos(a)*len-lift);
    limb(ctx,[[hx,hy],[(hx+fx)/2-3,(hy+fy)/2],[fx,fy-2]],P.legW||5,far?dark(lc,.3):lc);
    foot(ctx,fx,fy,far?dark(lc,.3):lc,P.web);
  };
  leg(-6,Math.PI,true); 
  // far wing
  const wp=[bw*.1,cy-bh*.1];
  const flap=fly?(.5+Math.sin(ph)*1.1):.05;
  const fscale=fly?1:(P.foldS||.55);
  if(fly) wing(ctx,P,wp[0]+4,wp[1]-3,flap-.25*Math.sin(ph-.5)+.12,1,dark(P.wingCol||P.col,.35));
  // tail
  ctx.save();ctx.translate(-bw*.48,cy-bh*.05);ctx.rotate(-tilt*.3+(fly?Math.sin(ph-1)*.12:0)+(P.tailUp||0));
  const tl=P.tail||26;
  if(P.tailStyle==='fan'){for(let i=-2;i<=2;i++){ctx.save();ctx.rotate(i*.28-.5);shape(ctx,[[0,-5],[-tl*.9,-9],[-tl*1.25,0],[-tl*.9,9],[0,5]],i%2?P.tailCol2||P.tailCol||P.col:P.tailCol||P.col,{shade:1});ctx.restore();}}
  else shape(ctx,[[2,-7],[-tl*.5,-12],[-tl,-8],[-tl*1.05,2],[-tl*.5,10],[2,8]],P.tailCol||P.col);
  ctx.restore();
  // neck
  const sx=bw*.34,sy=cy-bh*.25;
  const nk=P.neck||0;
  const hr=P.head;
  const bd=(P.bobHead!==false&&!fly)?Math.sin(ph)*3:0;
  const hx=sx+(P.neckX===undefined?nk*.25:P.neckX)+bd+hr*.2, hy=sy-nk-hr*.45;
  if(nk>4){const s=P.sneck||0;limb(ctx,[[sx-4,sy+8],[sx+nk*.35*(1+s),sy-nk*.4],[sx-nk*.1*s+2,sy-nk*.72],[hx-hr*.2,hy+hr*.3]],P.neckW||hr*.55,P.neckCol||P.col);}
  // body
  ctx.save();ctx.translate(cx,cy);ctx.rotate(-tilt);
  const bp=P.bodyPts?P.bodyPts(bw,bh):[[-bw*.5,-bh*.05],[-bw*.3,-bh*.42],[bw*.1,-bh*.52],[bw*.42,-bh*.3],[bw*.52,bh*.05],[bw*.4,bh*.38],[0,bh*.52],[-bw*.35,bh*.32]];
  shape(ctx,bp,P.col,{fx:()=>{ if(P.belly){ell(ctx,bw*.15,bh*.45,bw*.5,bh*.3,P.belly,{lw:0});} if(P.deco)P.deco(ctx,bw,bh);}});
  ctx.restore();
  // wing (near)
  if(fly) wing(ctx,P,wp[0],wp[1],flap,1.05,P.wingCol||P.col);
  else wing(ctx,P,wp[0]+2,cy-bh*.02,flap-.15,fscale,P.wingCol||dark(P.col,.1));
  leg(6,0,false);
  // crest / comb behind head
  ctx.save();ctx.translate(hx,hy);
  if(P.crest){P.crest(ctx,hr,t);}
  // head
  const hp=[[-hr*.9,hr*.2],[-hr*.7,-hr*.75],[0,-hr*1.0],[hr*.75,-hr*.55],[hr*.95,hr*.15],[hr*.6,hr*.8],[-hr*.1,hr*.95]];
  shape(ctx,hp,P.headCol||P.col,{fx:()=>{if(P.face)P.face(ctx,hr);}});
  // beak
  const bk=P.beak||{type:'cone',col:'#f6b73c',len:hr*.7};
  const bl=bk.len;
  if(bk.type==='cone')shape(ctx,[[hr*.7,-hr*.3],[hr*.7+bl,hr*.05],[hr*.7,hr*.38]],bk.col,{shade:0,lw:LW*.8});
  else if(bk.type==='hook')shape(ctx,[[hr*.6,-hr*.4],[hr*.9+bl*.8,-hr*.25],[hr*.8+bl,hr*.35],[hr*.9+bl*.55,hr*.25],[hr*.6,hr*.35]],bk.col,{shade:0,lw:LW*.8});
  else if(bk.type==='flat')shape(ctx,[[hr*.65,-hr*.28],[hr*.65+bl,-hr*.2],[hr*.7+bl*1.12,hr*.08],[hr*.65+bl,hr*.32],[hr*.65,hr*.35]],bk.col,{shade:0,lw:LW*.8});
  else if(bk.type==='long')shape(ctx,[[hr*.6,-hr*.28],[hr*.9+bl*.5,-hr*.3],[hr*.9+bl,hr*.1],[hr*.9+bl*.5,hr*.28],[hr*.6,hr*.3]],bk.col,{shade:0,lw:LW*.8});
  if(P.wattle)ell(ctx,hr*.55,hr*.7,hr*.2,hr*.34,'#e23b3b');
  if(P.cheek)ell(ctx,hr*.2,hr*.42,hr*.2,hr*.14,P.cheek,{lw:0});
  eye(ctx,hr*.28,-hr*.18,hr*.26,t,{seed:P.seed||0,lx:.3});
  if(P.brow){ctx.beginPath();ctx.moveTo(hr*.0,-hr*.55);ctx.lineTo(hr*.55,-hr*.4);ctx.lineWidth=LW;ctx.strokeStyle=INK;ctx.lineCap='round';ctx.stroke();}
  ctx.restore();
}
const comb=(c)=>(ctx,hr)=>{shape(ctx,[[-hr*.5,-hr*.75],[-hr*.45,-hr*1.5],[-hr*.15,-hr*1.1],[hr*.1,-hr*1.65],[hr*.35,-hr*1.1],[hr*.55,-hr*1.4],[hr*.6,-hr*.7]],c);};
const SP={
chicken:{col:'#fbf7ee',bw:70,bh:60,tilt:.12,legH:30,head:19,neck:14,tail:30,tailStyle:'fan',tailCol:'#e87a30',tailCol2:'#f5c242',tailUp:.7,wl:42,wh:30,wingCol:'#f0e2c4',beak:{type:'cone',col:'#f6b73c',len:13},crest:comb('#e23b3b'),wattle:1,belly:'#fff',hz:2.2,legCol:'#e8a02c',legW:5,neckW:16},
duck:{col:'#fff6d9',bw:74,bh:52,tilt:.1,legH:20,head:19,neck:16,tail:20,wl:46,wh:30,wingCol:'#ffe38a',beak:{type:'flat',col:'#ff9a2a',len:20},hz:1.6,legCol:'#ff9a2a',web:1,cheek:'#ffb4a8',neckW:15,tailUp:.5},
eagle:{mode:'fly',flyY:100,col:'#5a3a20',bw:82,bh:44,tilt:.1,head:20,neck:8,headCol:'#fafafa',neckCol:'#fafafa',tail:40,tailCol:'#fafafa',wl:112,wh:56,wingCol:'#9a6a3a',wingTip:'#3a2412',beak:{type:'hook',col:'#f6b73c',len:16},brow:1,hz:1.3,legCol:'#f6b73c',neckW:19},
parrot:{mode:'fly',flyY:100,col:'#e83a3a',bw:56,bh:42,tilt:.3,head:19,neck:6,tail:56,tailCol:'#2a8be8',wl:64,wh:36,wingCol:'#2a8be8',wingTip:'#f5d33a',beak:{type:'hook',col:'#f2ece0',len:14},hz:1.8,belly:'#ff7a5a',face:(ctx,hr)=>{ell(ctx,hr*.4,0,hr*.5,hr*.55,'#fff',{lw:0});},neckW:17},
flamingo:{col:'#ff8fb0',bw:64,bh:46,tilt:.0,legH:96,head:15,neck:68,sneck:1,neckW:11,tail:24,wl:42,wh:30,wingCol:'#ff6f9c',wingTip:'#2a1a2a',beak:{type:'cone',col:'#ffe0e8',len:16},hz:1.2,legCol:'#ff6f9c',legW:4,belly:'#ffb0c8',bobHead:true,tailCol:'#ff8fb0'},
pigeon:{col:'#9aa3b5',bw:58,bh:44,tilt:.15,legH:22,head:16,neck:10,tail:26,wl:38,wh:26,wingCol:'#7f89a0',beak:{type:'cone',col:'#f0e0c0',len:10},hz:2.4,legCol:'#e86a80',legW:4,belly:'#b9c1d0',neckW:14,deco:(ctx,bw,bh)=>{ell(ctx,bw*.32,-bh*.12,bw*.14,bh*.22,'#5fc29a',{lw:0});}},
};
for(const k in SP){ZOO.reg[k]=(ctx,t)=>bird(ctx,SP[k],t);}
ZOO.BIRDS=Object.keys(SP);
// owl
ZOO.reg.owl=function(ctx,t){
  const ph=t*TAU*1.2,sw=Math.sin(ph)*.05;
  ctx.save();ctx.translate(0,-Math.abs(Math.sin(ph))*3);
  const c='#9a6b3f';
  [[-14,'#f6a82a'],[14,'#f6a82a']].forEach(f=>{limb(ctx,[[f[0],-12],[f[0],-2]],8,f[1]);ell(ctx,f[0]+4,-2,10,4,f[1],{lw:LW*.7});});
  const wf=Math.sin(ph*2)*.12;
  shape(ctx,[[-48,-60],[-42,-120],[-16,-164],[22,-166],[48,-124],[52,-62],[34,-16],[0,-8],[-34,-18]],c,{fx:()=>{ell(ctx,2,-52,32,38,'#f1deb8',{lw:0});for(let i=0;i<3;i++)for(let j=-1;j<=1;j++){ctx.strokeStyle='#c9a574';ctx.lineWidth=3;ctx.beginPath();ctx.arc(j*14+1,-70+i*16,7,.2,Math.PI-.2);ctx.stroke();}}});
  shape(ctx,[[-24,-170],[-40,-198],[-14,-184]],c,{shade:1});shape(ctx,[[24,-170],[40,-198],[14,-184]],c,{shade:1});
  ctx.save();ctx.translate(-48,-104);ctx.rotate(wf);shape(ctx,[[4,-34],[-12,-20],[-20,20],[-8,50],[8,40],[10,0]],'#7a4e2a');ctx.restore();
  ctx.save();ctx.translate(48,-104);ctx.rotate(-wf);shape(ctx,[[-4,-34],[12,-20],[20,20],[8,50],[-8,40],[-10,0]],'#7a4e2a');ctx.restore();
  ell(ctx,-17,-126,23,24,'#fff7e0',{lw:LW*.8});ell(ctx,17,-126,23,24,'#fff7e0',{lw:LW*.8});
  eye(ctx,-17,-126,16,t,{white:'#ffd84a',lx:.25});eye(ctx,17,-126,16,t,{white:'#ffd84a',lx:.25,seed:.3});
  shape(ctx,[[-8,-112],[8,-112],[0,-90]],'#f6a82a',{shade:0,lw:LW*.8});
  ctx.restore();
};
// penguin
ZOO.reg.penguin=function(ctx,t){
  const ph=t*TAU*1.4,sw=Math.sin(ph)*.1;
  ctx.save();ctx.translate(0,-Math.abs(Math.sin(ph))*4);ctx.rotate(sw);
  const o='#f6942a';
  const f=(x,off)=>{const a=Math.sin(ph+off);ell(ctx,x+a*6,-4-Math.max(0,a)*8,16,6,o,{lw:LW*.8});};
  f(-14,0);f(18,Math.PI);
  ctx.save();ctx.translate(-34,-100);ctx.rotate(-.35+Math.sin(ph*2)*.2);shape(ctx,[[0,-8],[-14,10],[-10,44],[2,50],[8,10]],'#2a2f4a');ctx.restore();
  shape(ctx,[[-44,-70],[-38,-124],[-14,-170],[18,-170],[40,-126],[46,-70],[30,-14],[0,-8],[-30,-14]],'#2a2f4a',{fx:()=>{ell(ctx,10,-62,28,50,'#fff',{lw:0});}});
  ctx.save();ctx.translate(36,-100);ctx.rotate(.35-Math.sin(ph*2)*.2);shape(ctx,[[0,-8],[14,10],[10,44],[-2,50],[-8,10]],'#2a2f4a');ctx.restore();
  ell(ctx,18,-132,24,24,'#fff',{lw:0});
  eye(ctx,10,-140,9,t,{lx:.35});eye(ctx,34,-138,8,t,{lx:.35,seed:.2});
  shape(ctx,[[34,-128],[58,-122],[34,-114]],o,{shade:0,lw:LW*.8});
  ell(ctx,4,-120,6,4,'#f7a0a8',{lw:0});
  ctx.restore();
};
ZOO.BIRDS.push('owl','penguin');
})();

(function(){
const {INK,LW,mix,dark,light,path,shape,limb,ell,eye,poly,stroke}=ZOO;
const TAU=Math.PI*2;
function prof(arr,u){for(let i=0;i<arr.length-1;i++){if(u<=arr[i+1][0]){const a=arr[i],b=arr[i+1],k=(u-a[0])/(b[0]-a[0]||1);return a[1]+(b[1]-a[1])*k;}}return arr[arr.length-1][1];}
// generic stations body: nose at +x, tail at -x
function swim(ctx,P,t){
  const ph=t*TAU*(P.hz||1.4), L=P.L, N=18;
  const cyc=P.y===undefined?-P.H*1.0-30:P.y;
  const spine=(u)=>({x:L/2-u*L, y:cyc+(P.amp||10)*Math.sin(u*(P.k||3.2)-ph)*Math.pow(u,P.pw||1.6)+(P.bobA||0)*Math.sin(ph)});
  const top=[],bot=[];
  for(let i=0;i<=N;i++){const u=i/N,s=spine(u),h=prof(P.prof,u)*P.H;top.push([s.x,s.y-h*(P.topK||1)]);bot.push([s.x,s.y+h*(P.botK||1)]);}
  const pts=top.concat(bot.reverse());
  const tail=spine(1);
  // tail fin
  const tl=P.tl||30,th=P.th||26,tw=Math.sin(ph+.6)*.3;
  ctx.save();ctx.translate(tail.x+3,tail.y);ctx.rotate(tw*(P.amp?1:0)+ (P.tailRot||0));
  if(P.fluke){shape(ctx,[[2,-3],[-tl*.5,-th*.6],[-tl,-th],[-tl*.7,0],[-tl,th],[-tl*.5,th*.6],[2,3]],P.finCol||P.col);}
  else shape(ctx,[[2,-4],[-tl*.45,-th*.55],[-tl,-th],[-tl*.75,-2],[-tl*.85,th*.9],[-tl*.45,th*.5],[2,4]],P.finCol||P.col);
  ctx.restore();
  // dorsal
  if(P.dorsal){const d=P.dorsal,a=spine(d[0]),b=spine(d[1]),m=spine(d[2]);const ta=prof(P.prof,d[0])*P.H,tb=prof(P.prof,d[1])*P.H,tm=prof(P.prof,d[2])*P.H;
    shape(ctx,[[a.x,a.y-ta*.8],[m.x+d[4]*0,m.y-tm-d[3]],[b.x,b.y-tb*.8]],P.finCol||P.col);}
  // body
  shape(ctx,pts,P.col,{fx:()=>{
    if(P.belly){ctx.fillStyle=P.belly;ctx.beginPath();const bp=[];for(let i=0;i<=N;i++){const u=i/N,s=spine(u);bp.push([s.x,s.y+prof(P.prof,u)*P.H*.25]);}ctx.moveTo(bp[0][0],bp[0][1]);bp.forEach(p=>ctx.lineTo(p[0],p[1]));ctx.lineTo(tail.x-5,cyc+P.H*2);ctx.lineTo(L/2+5,cyc+P.H*2);ctx.fill();}
    if(P.bands){P.bands.forEach(u=>{const s=spine(u);ctx.fillStyle='#fff';ctx.fillRect(s.x-6,s.y-P.H*1.4,12,P.H*2.8);ctx.fillStyle=INK;ctx.fillRect(s.x-9,s.y-P.H*1.4,3,P.H*2.8);ctx.fillRect(s.x+6,s.y-P.H*1.4,3,P.H*2.8);});}
    if(P.deco)P.deco(ctx,spine,cyc);
  }});
  // pectoral fin
  if(P.pect!==false){const s=spine(.3);const pf=Math.sin(ph*1.2)*.4;ctx.save();ctx.translate(s.x,s.y+P.H*.25);ctx.rotate(.6+pf);shape(ctx,[[0,-3],[-P.pl*.6,-P.pl*.15],[-P.pl,P.pl*.35],[-P.pl*.3,P.pl*.3],[2,4]],P.finCol||P.col);ctx.restore();}
  // gills
  if(P.gills){const s=spine(.27);ctx.strokeStyle=INK;ctx.lineWidth=3;ctx.lineCap='round';for(let i=0;i<3;i++){ctx.beginPath();ctx.moveTo(s.x-i*7,s.y-P.H*.4);ctx.quadraticCurveTo(s.x-i*7-4,s.y,s.x-i*7,s.y+P.H*.4);ctx.stroke();}}
  // eye & mouth
  const e=spine(P.eyeU||.13);eye(ctx,e.x,e.y-P.H*(P.eyeY||.18),P.eyeR||P.H*.28,t,{lx:.3,seed:P.seed||0});
  const m=spine(.01);ctx.beginPath();ctx.moveTo(m.x-2,m.y+P.H*.22);ctx.quadraticCurveTo(m.x-22,m.y+P.H*(P.smile||.4),m.x-(P.mw||34),m.y+P.H*.2);ctx.lineWidth=LW*.7;ctx.strokeStyle=INK;ctx.lineCap='round';ctx.stroke();
  if(P.teeth){ctx.fillStyle='#fff';for(let i=0;i<5;i++){const x=m.x-8-i*5;ctx.beginPath();ctx.moveTo(x,m.y+P.H*.3);ctx.lineTo(x-3,m.y+P.H*.3+7);ctx.lineTo(x-6,m.y+P.H*.3);ctx.fill();}}
  if(P.blush)ell(ctx,e.x-14,e.y+P.H*.15,7,4,'#ff9ab0',{lw:0});
}
const SP={
fish:{L:120,H:34,prof:[[0,.15],[.12,.8],[.4,1],[.75,.55],[1,.18]],col:'#ff8a1f',belly:'#ffc27a',bands:[.28,.62],dorsal:[.25,.62,.4,22],tl:32,th:26,pl:22,hz:2.4,amp:10,y:-100,bobA:3,finCol:'#ff8a1f',eyeU:.14,blush:1},
shark:{L:210,H:34,prof:[[0,.1],[.1,.55],[.4,1],[.8,.5],[1,.16]],col:'#7d93ad',belly:'#eef3f8',dorsal:[.3,.5,.4,48],tl:44,th:48,pl:36,hz:1.2,amp:14,y:-100,bobA:4,gills:1,teeth:1,smile:.2,mw:46,eyeU:.16,eyeY:.1,finCol:'#6a7f99',eyeR:8},
whale:{L:240,H:62,prof:[[0,.3],[.1,.8],[.35,1],[.75,.6],[1,.14]],col:'#4a86d6',belly:'#bfd9f5',tl:50,th:52,pl:46,hz:.8,amp:12,y:-120,bobA:5,fluke:1,smile:.5,mw:70,eyeU:.18,eyeR:9,finCol:'#3b6fb8',deco:(ctx,sp,cy)=>{ctx.strokeStyle='#8fb7ea';ctx.lineWidth=3;for(let i=0;i<5;i++){const s=sp(.28+i*.06);ctx.beginPath();ctx.moveTo(s.x,s.y+30);ctx.lineTo(s.x,s.y+55);ctx.stroke();}}},
dolphin:{L:190,H:30,prof:[[0,.1],[.1,.5],[.4,1],[.8,.45],[1,.14]],col:'#6fa3d8',belly:'#e8f3fc',dorsal:[.38,.58,.45,34],tl:38,th:34,pl:30,hz:1.6,amp:16,y:-110,bobA:6,fluke:1,smile:.3,mw:36,eyeU:.2,eyeY:.1,eyeR:8,finCol:'#5a8fc4'},
puffer:{L:120,H:62,prof:[[0,.35],[.12,.9],[.4,1],[.8,.8],[1,.3]],col:'#f2c84b',belly:'#fff3c0',tl:26,th:24,pl:20,hz:2.2,amp:6,y:-100,bobA:5,pw:1.2,smile:.7,mw:20,eyeU:.2,eyeY:.15,eyeR:16,finCol:'#e8a830',deco:(ctx,sp)=>{ctx.fillStyle='#c98a28';for(let i=0;i<9;i++){const s=sp(.1+i*.09);const h=60;ctx.beginPath();ctx.moveTo(s.x-3,s.y-h*.8);ctx.lineTo(s.x,s.y-h*1.15);ctx.lineTo(s.x+3,s.y-h*.8);ctx.fill();}},blush:1},
};
for(const k in SP){ZOO.reg[k]=(ctx,t)=>{ctx.save();if(k==='puffer'){const p=1+Math.sin(t*TAU*.6)*.06;ctx.scale(p,p);}swim(ctx,SP[k],t);ctx.restore();};}
ZOO.AQUA=Object.keys(SP);
// jellyfish
ZOO.reg.jellyfish=function(ctx,t){
  const ph=t*TAU*1;const p=Math.sin(ph);const sx=1+p*.08,sy=1-p*.1;
  ctx.save();ctx.translate(0,-120+Math.sin(ph)*-10);
  for(let i=0;i<6;i++){const x=-40+i*16;const pts=[];for(let j=0;j<=6;j++)pts.push([x+Math.sin(ph*1.3+i+j*.9)*7,j*17]);limb(ctx,pts,i%2?7:9,'#f3a0d8');}
  ctx.scale(sx,sy);
  shape(ctx,[[-56,10],[-54,-30],[-34,-62],[0,-72],[34,-62],[54,-30],[56,10],[34,0],[18,12],[0,2],[-18,12],[-34,0]],'#e072c8',{fx:()=>{ell(ctx,-15,-40,18,10,'rgba(255,255,255,.35)',{lw:0,rot:-.5});ctx.fillStyle='#f6b0e4';for(let i=0;i<5;i++){ctx.beginPath();ctx.arc(-34+i*17,-18,4,0,7);ctx.fill();}}});
  eye(ctx,-14,-30,9,t,{});eye(ctx,16,-30,9,t,{seed:.2});
  ell(ctx,0,-14,5,3.5,'#a8307f',{lw:0});
  ctx.restore();
};
// octopus
ZOO.reg.octopus=function(ctx,t){
  const ph=t*TAU*1.2;const c='#e85a5a';
  ctx.save();ctx.translate(0,-70);
  for(let i=0;i<8;i++){const a=(i/7-.5)*2;const x0=a*38;const pts=[[x0,0]];for(let j=1;j<=6;j++){pts.push([x0+a*j*9+Math.sin(ph+i*.8+j*.7)*(4+j*2.4),j*14+Math.abs(a)*j*1.5]);}limb(ctx,pts,15-Math.abs(a)*2,c);
    const e=pts[pts.length-1];ell(ctx,e[0],e[1],5,5,'#ffb0a0',{lw:0});}
  shape(ctx,[[-56,10],[-62,-40],[-42,-96],[0,-118],[42,-96],[62,-40],[56,10],[24,22],[-24,22]],c,{fx:()=>{ctx.fillStyle='#c94242';[[-30,-60,7],[24,-76,6],[40,-40,5],[-8,-90,5]].forEach(s=>{ctx.beginPath();ctx.arc(s[0],s[1],s[2],0,7);ctx.fill();});ell(ctx,-18,-80,20,10,'rgba(255,255,255,.3)',{lw:0,rot:-.4});}});
  eye(ctx,-20,-38,16,t,{lx:.1});eye(ctx,20,-38,16,t,{lx:.1,seed:.3});
  ctx.beginPath();ctx.arc(0,-10,10,.15*Math.PI,.85*Math.PI);ctx.lineWidth=LW*.8;ctx.strokeStyle=INK;ctx.lineCap='round';ctx.stroke();
  ell(ctx,-38,-18,8,5,'#ff9a9a',{lw:0});ell(ctx,38,-18,8,5,'#ff9a9a',{lw:0});
  ctx.restore();
};
// crab (front view, scuttle)
ZOO.reg.crab=function(ctx,t){
  const ph=t*TAU*2.2;const c='#e8453c';const sx=Math.sin(ph*.5)*8;
  ctx.save();ctx.translate(sx,-4-Math.abs(Math.sin(ph))*3);
  for(const s of[-1,1]){for(let i=0;i<3;i++){const a=Math.sin(ph+i*1.1+(s>0?Math.PI:0))*5;const x0=s*(34+i*3),y0=-28+i*4;limb(ctx,[[x0,y0],[x0+s*(24+i*2),y0-18+a],[x0+s*(38+i*4),y0+16-(a>0?a:0)]],8,dark(c,.15));}}
  for(const s of[-1,1]){const sn=Math.sin(ph*1.5+(s>0?0:1.5));ctx.save();ctx.translate(s*52,-64);limb(ctx,[[0,12],[s*8,0],[s*14,-16-sn*5]],9,c);
    ctx.translate(s*18,-30-sn*10);ctx.rotate(s*(.2+sn*.1));const op=.2+Math.abs(sn)*.35;
    ctx.save();ctx.rotate(-s*op);shape(ctx,[[0,0],[s*8,-30],[s*22,-34],[s*20,-12],[s*10,0]],c);ctx.restore();
    shape(ctx,[[0,0],[s*30,-6],[s*38,10],[s*30,26],[s*8,26],[s*-2,12]],c);
    ctx.restore();}
  shape(ctx,[[-58,-34],[-54,-70],[-26,-92],[26,-92],[54,-70],[58,-34],[32,-10],[-32,-10]],c,{fx:()=>{ell(ctx,-18,-72,18,8,'rgba(255,255,255,.3)',{lw:0,rot:-.3});ell(ctx,0,-14,40,14,'#f5836f',{lw:0});}});
  for(const s of[-1,1]){limb(ctx,[[s*14,-88],[s*16,-104]],7,c);eye(ctx,s*16,-110,11,t,{lx:s*.15,seed:s>0?0:.3});}
  ctx.beginPath();ctx.arc(0,-52,14,.15*Math.PI,.85*Math.PI);ctx.lineWidth=LW*.8;ctx.strokeStyle=INK;ctx.lineCap='round';ctx.stroke();
  ctx.restore();
};
// turtle side
ZOO.reg.turtle=function(ctx,t){
  const ph=t*TAU*.9;const g='#6dbd4c',sh='#3f9a52';
  const leg=(x,off,far)=>{const a=Math.sin(ph+off);limb(ctx,[[x,-34],[x+a*10,-18],[x+a*14,-4]],17,far?dark(g,.35):g);ell(ctx,x+a*14+4,-4,13,6,far?dark(g,.4):'#8fd36a',{lw:LW*.8});};
  leg(-40,Math.PI,true);leg(34,0,true);
  limb(ctx,[[-70,-44],[-92,-40],[-100,-48]],9,g);
  const hb=Math.sin(ph*2)*2;limb(ctx,[[56,-60],[78,-68+hb],[86,-78+hb]],24,g);
  shape(ctx,[[-70,-30],[-74,-72],[-48,-110],[0,-124],[48,-110],[74,-72],[70,-30],[30,-24],[-30,-24]],sh,{fx:()=>{ctx.strokeStyle='#27703c';ctx.lineWidth=5;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(-60,-60);ctx.lineTo(60,-60);ctx.moveTo(-22,-112);ctx.lineTo(-30,-60);ctx.moveTo(22,-112);ctx.lineTo(30,-60);ctx.moveTo(-50,-60);ctx.lineTo(-58,-34);ctx.moveTo(50,-60);ctx.lineTo(58,-34);ctx.stroke();ctx.fillStyle='#8bd06a';ctx.beginPath();ctx.ellipse(-20,-92,16,8,-.3,0,7);ctx.fill();ell(ctx,0,-30,70,8,'#e8d89a',{lw:0});}});
  ctx.save();ctx.translate(86,-82+hb);ell(ctx,0,0,0,0,g,{lw:0});ctx.restore();
  eye(ctx,86,-84+hb,8,t,{lx:.4});
  ctx.beginPath();ctx.arc(86,-70+hb,9,.1*Math.PI,.8*Math.PI);ctx.lineWidth=LW*.7;ctx.strokeStyle=INK;ctx.lineCap='round';ctx.stroke();
  leg(-42,0,false);leg(32,Math.PI,false);
};
ZOO.AQUA.push('jellyfish','octopus','crab','turtle');
})();

(function(){
const {INK,LW,mix,dark,light,path,shape,limb,ell,eye,poly,stroke}=ZOO;
const TAU=Math.PI*2;
ZOO.reg.frog=function(ctx,t){
  const ph=t*TAU*.8;const j=Math.max(0,Math.sin(ph));const crouch=1-Math.max(0,-Math.sin(ph))*.25;
  const g='#58c24a',gd='#2f8a3a';const y=-j*60;
  ctx.save();ctx.translate(0,y);
  const cr=1-j*.15;
  // back leg
  limb(ctx,[[-24,-34],[-58,-14*(1+j)],[-24-j*40,-4+(j>0?j*18:0)]],17,gd);
  shape(ctx,[[-60,-30],[-58,-62],[-30,-84],[10,-84],[44,-70],[56,-44],[44,-18],[0,-8],[-40,-12]],g,{fx:()=>{ell(ctx,10,-18,38,16,'#d5f2a8',{lw:0});ctx.fillStyle='#2f8a3a';[[-30,-60,7],[-10,-72,6],[-42,-42,6]].forEach(s=>{ctx.beginPath();ctx.arc(s[0],s[1],s[2],0,7);ctx.fill();});}});
  limb(ctx,[[-30,-30],[-60,-12*(1+j*.5)],[-34-j*30,-3]],19,g);ell(ctx,-30-j*34,-3,18,6,g,{lw:LW*.8});
  limb(ctx,[[34,-28],[50,-12],[60,-3]],11,g);ell(ctx,62,-3,12,5,g,{lw:LW*.8});
  // eyes bulging
  ell(ctx,22,-88,17,17,g);ell(ctx,-4,-90,15,15,g);
  eye(ctx,22,-90,11,t,{lx:.3});eye(ctx,-4,-92,10,t,{lx:.3,seed:.2});
  ctx.beginPath();ctx.moveTo(52,-48);ctx.quadraticCurveTo(24,-30+j*-8,0,-44);ctx.lineWidth=LW*.8;ctx.strokeStyle=INK;ctx.lineCap='round';ctx.stroke();
  ell(ctx,34,-52,6,4,'#ff9ab0',{lw:0});
  ctx.restore();
};
ZOO.reg.snake=function(ctx,t){
  const ph=t*TAU*1.0,N=70,c='#7bc043',cd='#3d8f2f';
  const P=[];for(let i=0;i<=N;i++){const u=i/N;const x=110-u*230;const y=-30+Math.sin(u*TAU*1.5-ph)*22*(.35+u*.8);P.push([x,y,u]);}
  const rad=u=>(u>.88?(1-u)/.12:1)*(6+16*Math.min(1,(1-u)*2.2+.15)*(.55+.45*(1-u)))+3;
  for(let pass=0;pass<2;pass++)P.forEach(p=>{const r=rad(p[2])+(pass===0?LW*.8:0);ctx.beginPath();ctx.arc(p[0],p[1],r,0,7);ctx.fillStyle=pass===0?INK:c;ctx.fill();});
  P.forEach((p,i)=>{if(i%7===3){ctx.beginPath();ctx.ellipse(p[0],p[1]-rad(p[2])*.2,rad(p[2])*.5,rad(p[2])*.35,0,0,7);ctx.fillStyle=cd;ctx.fill();}if(i%3===0){ctx.beginPath();ctx.ellipse(p[0]-3,p[1]-rad(p[2])*.45,rad(p[2])*.35,2.5,0,0,7);ctx.fillStyle='rgba(255,255,255,.35)';ctx.fill();}});
  const h=P[0];ctx.save();ctx.translate(h[0]+8,h[1]-4);
  const tf=Math.sin(t*TAU*3)>0?1:.4;limb(ctx,[[26,12],[26+30*tf,12]],3,'#e8304a');if(tf>.5){stroke(ctx,[[56,12],[64,6]],3,'#e8304a');stroke(ctx,[[56,12],[64,18]],3,'#e8304a');}
  shape(ctx,[[-22,-4],[-14,-24],[10,-28],[32,-14],[36,8],[18,22],[-10,20]],c);
  eye(ctx,12,-8,10,t,{lx:.35});
  ctx.restore();
};
ZOO.reg.crocodile=function(ctx,t){
  const ph=t*TAU*.9,c='#5aa63c';
  const leg=(x,off,far)=>{const a=Math.sin(ph+off);limb(ctx,[[x,-28],[x+a*10,-16],[x+a*14,-4]],14,far?dark(c,.35):c);ell(ctx,x+a*14+5,-4,12,5,far?dark(c,.4):c,{lw:LW*.8});};
  leg(-50,Math.PI,true);leg(52,0,true);
  const L=250,N=20;const top=[],bot=[];
  const pr=[[0,.22],[.18,.28],[.28,.8],[.5,1],[.8,.55],[1,.08]];
  const prof=(u)=>{for(let i=0;i<pr.length-1;i++)if(u<=pr[i+1][0]){const a=pr[i],b=pr[i+1];return a[1]+(b[1]-a[1])*(u-a[0])/(b[0]-a[0]);}return .08;};
  const sp=u=>({x:L/2-u*L+15,y:-52+Math.sin(u*3.4-ph)*14*Math.pow(u,1.5)});
  for(let i=0;i<=N;i++){const u=i/N,s=sp(u),h=prof(u)*38;top.push([s.x,s.y-h]);bot.push([s.x,s.y+h*.9]);}
  shape(ctx,top.concat(bot.reverse()),c,{fx:()=>{ctx.fillStyle='#e8e3a0';ctx.beginPath();ctx.ellipse(-10,-24,110,12,0,0,7);ctx.fill();ctx.fillStyle='#3d8a2c';for(let i=0;i<9;i++){const s=sp(.3+i*.075);ctx.beginPath();ctx.moveTo(s.x-8,s.y-prof(.3+i*.075)*38+2);ctx.lineTo(s.x,s.y-prof(.3+i*.075)*38-9);ctx.lineTo(s.x+8,s.y-prof(.3+i*.075)*38+2);ctx.fill();}}});
  leg(-48,0,false);leg(54,Math.PI,false);
  const hd=sp(.02);
  // teeth + mouth
  ctx.beginPath();ctx.moveTo(hd.x-70,-38);ctx.quadraticCurveTo(hd.x-20,-26,hd.x-5,-40);ctx.lineWidth=LW*.8;ctx.strokeStyle=INK;ctx.lineCap='round';ctx.stroke();
  ctx.fillStyle='#fff';for(let i=0;i<6;i++){const x=hd.x-10-i*10;ctx.beginPath();ctx.moveTo(x,-34+i*0);ctx.lineTo(x-4,-27);ctx.lineTo(x-8,-34);ctx.fill();}
  ell(ctx,hd.x+4,-74,14,14,c);eye(ctx,hd.x+4,-76,10,t,{lx:.3});
  ell(ctx,hd.x-66,-62,5,4,INK,{lw:0});
};
ZOO.reg.lizard=function(ctx,t){
  const ph=t*TAU*1.6,c='#e0a436';
  const leg=(x,off,far)=>{const a=Math.sin(ph+off);limb(ctx,[[x,-22],[x+a*12-6,-10],[x+a*16,-3]],8,far?dark(c,.35):c);ell(ctx,x+a*16+4,-3,9,4,far?dark(c,.4):c,{lw:LW*.7});};
  leg(-34,Math.PI,true);leg(30,0,true);
  const L=200,N=20,pr=[[0,.2],[.12,.5],[.3,1],[.55,.8],[.8,.3],[1,.04]];
  const prof=(u)=>{for(let i=0;i<pr.length-1;i++)if(u<=pr[i+1][0]){const a=pr[i],b=pr[i+1];return a[1]+(b[1]-a[1])*(u-a[0])/(b[0]-a[0]);}return .04;};
  const sp=u=>({x:L/2-u*L+8,y:-32+Math.sin(u*5-ph*1.2)*9*Math.pow(u,1.2)});
  const top=[],bot=[];for(let i=0;i<=N;i++){const u=i/N,s=sp(u),h=prof(u)*20;top.push([s.x,s.y-h]);bot.push([s.x,s.y+h]);}
  shape(ctx,top.concat(bot.reverse()),c,{fx:()=>{ctx.fillStyle='#ee6a3a';for(let i=0;i<8;i++){const s=sp(.2+i*.07);ctx.beginPath();ctx.ellipse(s.x,s.y-6,5,8,0,0,7);ctx.fill();}ell(ctx,-10,-22,60,6,'#f6d98a',{lw:0});}});
  leg(-30,0,false);leg(34,Math.PI,false);
  const hd=sp(.02);
  eye(ctx,hd.x-18,-48,9,t,{lx:.3});
  ctx.beginPath();ctx.moveTo(hd.x-30,-30);ctx.quadraticCurveTo(hd.x-12,-24,hd.x-2,-34);ctx.lineWidth=LW*.7;ctx.strokeStyle=INK;ctx.lineCap='round';ctx.stroke();
};
ZOO.reg.butterfly=function(ctx,t){
  const ph=t*TAU*1.8,f=.25+.75*Math.abs(Math.sin(ph));
  ctx.save();ctx.translate(0,-120+Math.sin(ph*.5)*12);
  for(const s of[-1,1]){
    ctx.save();ctx.scale(s*f,1);
    shape(ctx,[[4,-6],[30,-60],[72,-82],[96,-50],[78,-12],[40,0]],'#f0589e',{fx:()=>{ell(ctx,70,-52,14,16,'#fff',{lw:0});ell(ctx,70,-52,7,8,'#7a2ab8',{lw:0});}});
    shape(ctx,[[4,4],[42,6],[70,26],[60,62],[30,56],[8,28]],'#ffb23a',{fx:()=>{ell(ctx,46,32,9,10,'#fff',{lw:0});}});
    ctx.restore();}
  limb(ctx,[[-4,-34],[-16,-70],[-24,-76]],3,INK);limb(ctx,[[4,-34],[16,-70],[24,-76]],3,INK);ell(ctx,-25,-77,4,4,INK,{lw:0});ell(ctx,25,-77,4,4,INK,{lw:0});
  shape(ctx,[[-9,-12],[-10,-34],[0,-42],[10,-34],[9,-12],[0,34],[-1,34]],'#5a3a2a',{shade:1});
  ell(ctx,0,-44,15,15,'#5a3a2a');eye(ctx,-5,-45,5.5,t,{lx:0});eye(ctx,6,-45,5.5,t,{lx:0,seed:.2});
  ctx.restore();
};
ZOO.reg.bee=function(ctx,t){
  const ph=t*TAU*6,w=Math.sin(ph)*.5;
  ctx.save();ctx.translate(0,-110+Math.sin(t*TAU*.8)*14);
  ctx.save();ctx.translate(-6,-34);ctx.rotate(-.9+w);ell(ctx,-6,-24,14,30,'rgba(220,240,255,.85)',{rot:-.3});ctx.restore();
  ctx.save();ctx.translate(4,-34);ctx.rotate(-.5-w);ell(ctx,6,-26,13,28,'rgba(220,240,255,.85)',{rot:.2});ctx.restore();
  shape(ctx,[[-62,2],[-56,-30],[-26,-48],[20,-46],[50,-20],[46,16],[10,36],[-30,34]],'#ffd02a',{fx:()=>{ctx.fillStyle=INK;[-40,-10,22].forEach(x=>{ctx.beginPath();ctx.moveTo(x,-60);ctx.quadraticCurveTo(x+8,0,x-4,50);ctx.lineTo(x+14,50);ctx.quadraticCurveTo(x+22,0,x+12,-60);ctx.fill();});}});
  shape(ctx,[[-62,-4],[-80,4],[-62,12]],INK,{shade:0});
  limb(ctx,[[30,-40],[40,-70],[54,-80]],3,INK);limb(ctx,[[40,-36],[56,-62],[72,-66]],3,INK);ell(ctx,55,-81,5,5,INK,{lw:0});ell(ctx,73,-67,5,5,INK,{lw:0});
  eye(ctx,34,-8,13,t,{lx:.3});
  ctx.beginPath();ctx.arc(44,10,9,.1*Math.PI,.8*Math.PI);ctx.lineWidth=LW*.7;ctx.strokeStyle=INK;ctx.lineCap='round';ctx.stroke();
  ell(ctx,24,8,6,4,'#ff9a9a',{lw:0});
  [-10,6,22].forEach((x,i)=>limb(ctx,[[x,28],[x-4+Math.sin(ph*.2+i)*3,42]],4,INK));
  ctx.restore();
};
ZOO.reg.ant=function(ctx,t){
  const ph=t*TAU*2.4,c='#c93a2a';
  const leg=(x,off,far)=>{const a=Math.sin(ph+off);limb(ctx,[[x,-34],[x+14+a*10,-52+Math.max(0,a)*-8],[x+22+a*14,-4]],5,far?dark(INK,0):INK);};
  [[-20,0],[0,Math.PI],[22,0]].forEach(l=>leg(l[0],l[1],true));
  ell(ctx,-52,-46,30,24,c);ell(ctx,-10,-42,18,15,c);
  ctx.save();ctx.translate(34,-52);
  limb(ctx,[[6,-14],[16,-38],[30,-44]],3,INK);limb(ctx,[[0,-16],[4,-42],[16,-52]],3,INK);
  shape(ctx,[[-24,-4],[-20,-26],[0,-32],[24,-20],[26,8],[6,26],[-18,18]],c);
  eye(ctx,8,-8,10,t,{lx:.3});ctx.beginPath();ctx.arc(10,8,7,.1*Math.PI,.8*Math.PI);ctx.lineWidth=LW*.7;ctx.strokeStyle=INK;ctx.stroke();
  ctx.restore();
  [[-26,Math.PI],[-6,0],[14,Math.PI]].forEach(l=>leg(l[0],l[1],false));
};
ZOO.reg.spider=function(ctx,t){
  const ph=t*TAU*2,c='#4a3a6a';
  ctx.save();ctx.translate(0,-40-Math.abs(Math.sin(ph))*3);
  for(const s of[-1,1])for(let i=0;i<4;i++){const a=Math.sin(ph+i*1.2+(s>0?0:Math.PI))*6;const y0=-16+i*3;limb(ctx,[[s*18,y0],[s*(56+i*6),y0-40+a+i*6],[s*(78+i*8),y0+42+(a>0?a*.5:0)-i*3]],7,INK);}
  ell(ctx,0,-6,52,46,c,{});ell(ctx,-12,-22,18,10,'rgba(255,255,255,.18)',{lw:0,rot:-.4});
  ctx.fillStyle='#8a6ac0';ctx.beginPath();ctx.moveTo(0,-40);ctx.lineTo(8,-20);ctx.lineTo(0,0);ctx.lineTo(-8,-20);ctx.fill();
  ell(ctx,0,34,38,30,dark(c,.1));
  eye(ctx,-14,28,13,t,{lx:.1});eye(ctx,14,28,13,t,{lx:.1,seed:.3});
  ctx.beginPath();ctx.arc(0,40,9,.1*Math.PI,.9*Math.PI);ctx.lineWidth=LW*.7;ctx.strokeStyle='#fff';ctx.stroke();
  ctx.restore();
};
ZOO.reg.snail=function(ctx,t){
  const ph=t*TAU*.7,c='#e9c27a',sh='#e0584a';
  const st=Math.sin(ph)*5;
  shape(ctx,[[-94,-2],[-60,-18],[30,-20],[80,-18],[96,-40],[92,-70],[76,-60],[70,-26],[20,-4],[-60,4]],c,{shade:1});
  limb(ctx,[[84,-44],[92,-82+st],[98,-96+st]],5,c);limb(ctx,[[74,-42],[74,-80-st],[76,-94-st]],5,c);
  eye(ctx,98,-100+st,9,t,{lx:.3});eye(ctx,76,-98-st,9,t,{lx:.3,seed:.2});
  ctx.beginPath();ctx.arc(88,-40,8,.1*Math.PI,.8*Math.PI);ctx.lineWidth=LW*.7;ctx.strokeStyle=INK;ctx.lineCap='round';ctx.stroke();
  ctx.save();ctx.translate(-14,-70);ctx.rotate(Math.sin(ph)*.03);
  shape(ctx,[[-56,10],[-62,-30],[-34,-66],[10,-68],[44,-40],[44,4],[10,18],[-30,18]],sh,{fx:()=>{ctx.strokeStyle='#8a2a22';ctx.lineWidth=6;ctx.lineCap='round';ctx.beginPath();for(let a=0;a<14;a+=.2){const r=4+a*3.2;const x=-6+Math.cos(a)*r,y=-26+Math.sin(a)*r;a?ctx.lineTo(x,y):ctx.moveTo(x,y);}ctx.stroke();}});
  ctx.restore();
};
ZOO.reg.bat=function(ctx,t){
  const ph=t*TAU*2.2,f=Math.sin(ph);
  ctx.save();ctx.translate(0,-120+Math.sin(ph*.5)*8);const c='#6a5a8a';
  for(const s of[-1,1]){ctx.save();ctx.scale(s,1);ctx.translate(14,-10);ctx.rotate(-f*.5-.15);
    shape(ctx,[[0,-8],[40,-64],[84,-66],[112,-40],[96,-34],[84,-8],[68,-24],[52,6],[34,-10],[10,14]],dark(c,.1),{fx:()=>{ctx.strokeStyle=INK;ctx.lineWidth=3;[[40,-64],[84,-66],[96,-34]].forEach(p=>{ctx.beginPath();ctx.moveTo(0,-4);ctx.lineTo(p[0],p[1]);ctx.stroke();});}});
    ctx.restore();}
  shape(ctx,[[-26,-24],[-34,-4],[-8,34],[8,34],[34,-4],[26,-24]],c);
  shape(ctx,[[-26,-50],[-34,-84],[-8,-62]],c);shape(ctx,[[26,-50],[34,-84],[8,-62]],c);
  ell(ctx,0,-38,30,26,c);ell(ctx,0,-26,18,10,'#e0d0f0',{lw:0});
  eye(ctx,-12,-42,10,t,{lx:0});eye(ctx,12,-42,10,t,{lx:0,seed:.3});
  ctx.fillStyle='#fff';[[-6,-26],[6,-26]].forEach(p=>{ctx.beginPath();ctx.moveTo(p[0]-3,p[1]);ctx.lineTo(p[0],p[1]+8);ctx.lineTo(p[0]+3,p[1]);ctx.fill();});
  ctx.restore();
};
})();


}catch(e){console.error('[zoo]',e);}})();
