// scripts/cartoon_kit.js
// 2D Chibi Flat-Vector Cartoon Engine (Thick Dark Outline + 9 Contextual Backdrops + Camera Angles + Visual Effects + 4-Word Torn Paper Subtitle)

(function () {
  const INK = '#1B1426';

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

  function drawSparkle(ctx, x, y, size = 14, color = '#FFF59D') {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = color;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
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
