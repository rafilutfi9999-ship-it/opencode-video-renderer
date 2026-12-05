// scripts/cartoon_kit.js
// 2D Chibi Flat-Vector Cartoon Engine v2
// Features: Minimarket Exterior Backdrop, 2-Actor Eye Contact & Dynamic NPC Acting, Handheld Props, Timestamp Lip-Sync, Smooth Camera Lerp, Balanced Torn Paper Subtitle

(function () {
  const INK = '#1B1426';

  const NPC_PRESETS = {
    parkir: {
      suitColor: '#FF6D00',
      shirtColor: '#1565C0',
      tieColor: '#EEFF41',
      hat: 'cap',
      hatColor: '#1B1426',
      mustache: false,
      glasses: false,
      vestStripe: true,
    },
    kasir: {
      suitColor: '#0277BD',
      shirtColor: '#FFF59D',
      tieColor: '#E53935',
      hat: 'visor',
      hatColor: '#01579B',
      mustache: false,
      glasses: false,
      vestStripe: false,
    },
    satpam: {
      suitColor: '#1A237E',
      shirtColor: '#E8EAF6',
      tieColor: '#FFD54F',
      hat: 'cap',
      hatColor: '#1A237E',
      mustache: true,
      glasses: false,
      vestStripe: false,
    },
    bos: {
      suitColor: '#311B92',
      shirtColor: '#FFFFFF',
      tieColor: '#FFB300',
      hat: 'none',
      hatColor: '#212121',
      mustache: true,
      glasses: true,
      vestStripe: false,
    },
    teman: {
      suitColor: '#00897B',
      shirtColor: '#E0F2F1',
      tieColor: '#00695C',
      hat: 'none',
      hatColor: '#263238',
      mustache: false,
      glasses: false,
      vestStripe: false,
    },
    warga: {
      suitColor: '#5C6BC0',
      shirtColor: '#FFFFFF',
      tieColor: '#3949AB',
      hat: 'none',
      hatColor: '#263238',
      mustache: false,
      glasses: false,
      vestStripe: false,
    },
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

  function getTargetCameraTransform(cameraAngle, baseScale, baseY) {
    if (cameraAngle === 'wide_shot') {
      return { scale: baseScale * 0.84, y: baseY + 18, rot: 0 };
    }
    if (cameraAngle === 'close_up') {
      return { scale: baseScale * 1.44, y: baseY + 165, rot: 0 };
    }
    if (cameraAngle === 'dutch_tilt') {
      return { scale: baseScale * 1.18, y: baseY + 38, rot: -0.08 };
    }
    return { scale: baseScale, y: baseY, rot: 0 };
  }

  function getSmoothedCamera(sceneIndex, sceneStart, t, cameraAngle, baseScale, baseY) {
    const target = getTargetCameraTransform(cameraAngle, baseScale, baseY);
    if (typeof window === 'undefined') return target;

    if (!window.__chibiCamTracker) {
      window.__chibiCamTracker = {
        activeIdx: sceneIndex,
        from: target,
        current: target,
      };
      return target;
    }

    const tracker = window.__chibiCamTracker;
    if (tracker.activeIdx !== sceneIndex) {
      tracker.from = { ...tracker.current };
      tracker.activeIdx = sceneIndex;
    }

    const elapsed = Math.max(0, t - Number(sceneStart || 0));
    const p = Math.min(1, elapsed / 0.36);
    const ease = 1 - Math.pow(1 - p, 3);

    const smoothed = {
      scale: tracker.from.scale + (target.scale - tracker.from.scale) * ease,
      y: tracker.from.y + (target.y - tracker.from.y) * ease,
      rot: tracker.from.rot + (target.rot - tracker.from.rot) * ease,
    };
    tracker.current = smoothed;
    return smoothed;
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

  function drawCartoonBackdrop(ctx, W, H, t = 0, theme = 'day_city') {
    ctx.save();

    if (theme === 'spotlight_stage') {
      const grad = ctx.createRadialGradient(W * 0.5, H * 0.42, 60, W * 0.5, H * 0.5, H * 0.75);
      grad.addColorStop(0, '#5C4938');
      grad.addColorStop(0.55, '#2A2226');
      grad.addColorStop(1, '#120F17');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
      return;
    }

    if (theme === 'minimarket_exterior') {
      // Langit cerah
      const sky = ctx.createLinearGradient(0, 0, 0, H * 0.65);
      sky.addColorStop(0, '#5AA9F7');
      sky.addColorStop(1, '#CBE6FF');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);

      const drift = (t * 16) % (W + 300);
      drawCloud(ctx, ((200 + drift) % (W + 240)) - 120, 210, 1.05);
      drawCloud(ctx, ((740 + drift * 0.7) % (W + 240)) - 120, 165, 0.85);

      // Gedung Minimarket di latar belakang
      ctx.fillStyle = '#F5F7FA';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5;
      roundRectPath(ctx, 70, 480, 940, 840, 18);
      ctx.fill();
      ctx.stroke();

      // Lis atap khas minimarket (Merah - Biru - Kuning)
      ctx.fillStyle = '#E53935';
      ctx.fillRect(70, 480, 940, 56);
      ctx.strokeRect(70, 480, 940, 56);
      ctx.fillStyle = '#0288D1';
      ctx.fillRect(70, 536, 940, 46);
      ctx.strokeRect(70, 536, 940, 46);
      ctx.fillStyle = '#FDD835';
      ctx.fillRect(70, 582, 940, 24);
      ctx.strokeRect(70, 582, 940, 24);

      // Papan nama toko
      ctx.fillStyle = '#FFFFFF';
      roundRectPath(ctx, 290, 492, 500, 74, 14);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#01579B';
      ctx.font = '900 40px "Arial Black", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('MINIMARKET 24J', 540, 530);

      // Pintu kaca geser & jendela etalase
      ctx.fillStyle = '#B3E5FC';
      roundRectPath(ctx, 360, 720, 360, 595, 10);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(540, 720);
      ctx.lineTo(540, 1315);
      ctx.stroke();

      // Jendela kiri & kanan dengan rak terlihat dari luar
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

      // Pelataran parkir paving block
      ctx.fillStyle = '#B0BEC5';
      ctx.fillRect(-5, 1315, W + 10, H - 1315 + 10);
      ctx.strokeRect(-5, 1315, W + 10, 24);

      // Garis slot parkir putih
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
      ctx.fillStyle = '#FFF9C4';
      roundRectPath(ctx, 220, 42, 640, 48, 12);
      ctx.fill();

      const shelfColors = ['#EF5350', '#FFA726', '#66BB6A', '#42A5F5', '#AB47BC'];
      [60, 660].forEach((sx) => {
        ctx.fillStyle = '#CFD8DC';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 4.5;
        ctx.fillRect(sx, 230, 360, 920);
        ctx.strokeRect(sx, 230, 360, 920);

        for (let row = 0; row < 4; row++) {
          const sy = 265 + row * 215;
          ctx.fillStyle = '#37474F';
          ctx.fillRect(sx + 12, sy + 150, 336, 18);
          for (let col = 0; col < 5; col++) {
            ctx.fillStyle = shelfColors[(row + col) % shelfColors.length];
            roundRectPath(ctx, sx + 22 + col * 64, sy + 52, 50, 96, 8);
            ctx.fill();
            ctx.lineWidth = 3;
            ctx.stroke();
          }
        }
      });

      ctx.fillStyle = '#ECEFF1';
      ctx.fillRect(0, 1150, W, H - 1150);
      ctx.fillStyle = '#263238';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5;
      ctx.fillRect(-5, 1320, W + 10, H - 1320 + 10);
      ctx.strokeRect(-5, 1320, W + 10, 28);
      ctx.restore();
      return;
    }

    if (theme === 'cafe_room') {
      ctx.fillStyle = '#EFE2D0';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#263238';
      ctx.strokeStyle = '#6D4C41';
      ctx.lineWidth = 10;
      roundRectPath(ctx, 110, 210, 430, 320, 14);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#B3E5FC';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5;
      roundRectPath(ctx, 610, 210, 360, 420, 18);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#8D6E63';
      ctx.fillRect(-5, 1320, W + 10, H - 1320 + 10);
      ctx.strokeRect(-5, 1320, W + 10, 26);
      ctx.restore();
      return;
    }

    if (theme === 'bedroom') {
      ctx.fillStyle = '#DCE8F2';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#81D4FA';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5;
      roundRectPath(ctx, 100, 200, 330, 380, 16);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFCC80';
      roundRectPath(ctx, 560, 240, 380, 260, 12);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#A1887F';
      ctx.fillRect(-5, 1320, W + 10, H - 1320 + 10);
      ctx.strokeRect(-5, 1320, W + 10, 26);
      ctx.restore();
      return;
    }

    if (theme === 'office_room') {
      ctx.fillStyle = '#DEC095';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#81D4FA';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5;
      roundRectPath(ctx, 85, 170, 260, 440, 120);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#E8D5B7';
      roundRectPath(ctx, 520, 240, 440, 190, 10);
      ctx.fill();
      ctx.stroke();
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

    drawTree(ctx, 115, 1335, 1.2);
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
      // Kantong belanja plastik merah dengan pegangan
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
      // Lembaran uang + koin logam di tangan terulur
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
    }

    ctx.restore();
  }

  function drawVisualEffect(ctx, effect = 'none', cx = 540, cy = 990, t = 0) {
    if (!effect || effect === 'none') return;
    ctx.save();

    if (effect === 'shock_lines') {
      ctx.strokeStyle = 'rgba(27, 20, 38, 0.32)';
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
      const dropY = cy - 140 + Math.sin(t * 7) * 6;
      ctx.fillStyle = '#4FC3F7';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(cx + 115, dropY - 22);
      ctx.quadraticCurveTo(cx + 136, dropY + 6, cx + 115, dropY + 18);
      ctx.quadraticCurveTo(cx + 94, dropY + 6, cx + 115, dropY - 22);
      ctx.fill();
      ctx.stroke();
    } else if (effect === 'anger_vein') {
      const pulse = 1 + Math.sin(t * 14) * 0.14;
      ctx.translate(cx + 62, cy - 146);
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
      t = 0,
      facing = 1,
    } = opts;

    const bob = Math.sin(t * 6) * 4.5;
    const talkNod = speakingNow ? Math.sin(t * 18) * 3.5 : 0;
    const bodyLean = expression === 'panic' || expression === 'shock'
      ? Math.sin(t * 16) * 0.03
      : pose === 'pray'
        ? 0.04 * facing
        : 0;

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

    // Sepatu (berpijak mantap di atas tanah, tidak menabrak garis trotoar)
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

    // Badan / Rompi / Jas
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

    // Kemeja dalam
    ctx.fillStyle = shirtColor;
    ctx.beginPath();
    ctx.moveTo(-26, -6);
    ctx.lineTo(26, -6);
    ctx.lineTo(14, 132);
    ctx.lineTo(-14, 132);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Dasi / Peluit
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

    // Lengan + dukungan properti genggam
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
      // Lengan kanan terulur maju membawa/menyodorkan benda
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

    // Kepala (mengangguk halus saat berbicara)
    ctx.save();
    ctx.translate(0, -108 + talkNod);

    ctx.fillStyle = skinColor;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(-96, 6, 20, 0, Math.PI * 2);
    ctx.arc(96, 6, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, 96, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Pipi merona
    ctx.fillStyle = 'rgba(239, 83, 80, 0.38)';
    ctx.beginPath();
    ctx.ellipse(-56, 24, 18, 11, 0, 0, Math.PI * 2);
    ctx.ellipse(56, 24, 18, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    // Mata dengan Eye Gaze (saling menatap saat berdialog!)
    const localGaze = lookDir * facing * 7;
    const drawEye = (ex) => {
      ctx.save();
      ctx.translate(ex, -8);
      if (expression === 'eyes_closed') {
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

    // Alis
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

    // Hidung
    ctx.fillStyle = skinColor;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 12, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Kumis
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

    // Mulut dengan Timestamp Lip-Sync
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

    // Keringat panik / canggung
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

    // Topi / Rambut sesuai peran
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
      t = 0,
    } = opts;

    const cam = getSmoothedCamera(sceneIndex, sceneStart, t, cameraAngle, scale, y);
    const speakingNow = isCurrentlySpeaking(words, t, isSpeaking);
    const npcStyle = NPC_PRESETS[npcCostume] || NPC_PRESETS.warga;

    if (actorRole === 'npc') {
      drawSingleActor(ctx, {
        x,
        y: cam.y,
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
        t,
        facing: -1,
      });
      return;
    }

    if (actorRole === 'both') {
      const mainSpeaks = speakingNow && (activeSpeaker === 'main' || activeSpeaker === 'both');
      const npcSpeaks = speakingNow && (activeSpeaker === 'npc' || activeSpeaker === 'both');
      const fxOnNpc = activeSpeaker === 'npc';

      drawSingleActor(ctx, {
        x: 335,
        y: cam.y + 10,
        scale: cam.scale * 0.92,
        rot: 0,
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
        t,
        facing: 1,
      });

      drawSingleActor(ctx, {
        x: 745,
        y: cam.y + 10,
        scale: cam.scale * 0.92,
        rot: 0,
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
        t,
        facing: -1,
      });
      return;
    }

    drawSingleActor(ctx, {
      x,
      y: cam.y,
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
      t,
      facing: 1,
    });
  }

  function drawRubberStamp(ctx, text = 'TERBUKTI', x = 650, y = 560, angleDeg = -9, progress = 1, color = '#C62828') {
    const p = Math.max(0, Math.min(1, progress));
    const slam = p < 0.25 ? 2.3 - (p / 0.25) * 1.3 : 1.0;
    const shakeX = p >= 0.25 && p < 0.42 ? Math.sin(p * 120) * 10 : 0;

    ctx.save();
    ctx.translate(x + shakeX, y);
    ctx.rotate((angleDeg * Math.PI) / 180);
    ctx.scale(slam, slam);
    ctx.globalAlpha = Math.min(1, p * 5);

    const label = String(text || 'TERBUKTI').toUpperCase();
    ctx.font = '900 104px "Arial Black", Impact, sans-serif';
    const tw = Math.max(340, ctx.measureText(label).width + 90);
    const th = 160;

    ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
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

  function drawNameplate(ctx, text, x = 540, y = 500, progress = 1) {
    const p = Math.max(0, Math.min(1, progress));
    const sc = p < 0.2 ? (p / 0.2) * 1.08 : 1.0;

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sc, sc);

    const label = String(text || '').toUpperCase();
    if (!label) {
      ctx.restore();
      return;
    }
    ctx.font = '900 54px "Arial Black", sans-serif';
    const tw = Math.max(360, ctx.measureText(label).width + 90);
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

  function drawIdeaBulb(ctx, x = 420, y = 620, t = 0, progress = 1) {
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

  function drawQuestionMarks(ctx, x = 540, y = 590, t = 0) {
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
    ctx.translate(540, 540);
    ctx.scale(sc, sc);

    ctx.font = '900 148px "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 16;
    ctx.strokeStyle = INK;
    ctx.strokeText(String(bigValue), 0, 0);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(String(bigValue), 0, 0);

    if (subLabel) {
      ctx.font = '900 54px "Arial Black", sans-serif';
      ctx.lineWidth = 10;
      ctx.strokeText(String(subLabel).toUpperCase(), 0, 84);
      ctx.fillStyle = '#FFD54F';
      ctx.fillText(String(subLabel).toUpperCase(), 0, 84);
    }
    ctx.restore();
  }

  function drawPadlock(ctx, label = 'LOCKED', x = 540, y = 550, progress = 1) {
    const p = Math.max(0, Math.min(1, progress));
    const dropY = p < 0.25 ? -300 + (p / 0.25) * (y + 300) : y;

    ctx.save();
    ctx.translate(x, dropY);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 8;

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

  function drawTornPaperSubtitle(ctx, words = [], currentTime = 0, W = 1080, y = 1480) {
    let wordList = words;
    if (typeof wordList === 'string' && wordList.trim().length > 0) {
      wordList = wordList.trim().split(/\s+/).map((w) => ({ word: w, start: -1, end: -1 }));
    }
    if (!Array.isArray(wordList) || wordList.length === 0) return;

    let activeIdx = 0;
    for (let i = 0; i < wordList.length; i++) {
      const st = Number(wordList[i].start ?? -1);
      if (st >= 0 && currentTime >= st - 0.04) activeIdx = i;
    }
    const CHUNK_SIZE = 4;
    const pageIdx = Math.floor(activeIdx / CHUNK_SIZE);
    const visibleWords = wordList.slice(pageIdx * CHUNK_SIZE, (pageIdx + 1) * CHUNK_SIZE);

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
      fontSize = Math.max(30, Math.floor(fontSize * (maxAllowedW / totalTextW)));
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
    drawTornPaperSubtitle,
  };

  if (typeof window !== 'undefined') Object.assign(window, exportsMap);
  if (typeof globalThis !== 'undefined') Object.assign(globalThis, exportsMap);
})();
