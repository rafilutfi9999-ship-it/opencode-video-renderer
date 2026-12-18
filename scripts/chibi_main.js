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

    const sceneAt = (t) => { let i = scenes.length - 1; while (i > 0 && Number(scenes[i].start) > t) i--; return i; };

    function draw(t) {
      t = clamp(t, 0, dur - 1e-4);
      const i = sceneAt(t), sc = scenes[i];
      const B = resolveBeat(sc, t);
      const P = wordStart(sc, sc.punch_keyword);
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, W, H);

      // dunia (latar + karakter + visual) diperbesar 12% dari tepi atas agar karakter lebih besar dan lantai kosong berkurang
      ctx.save();
      ctx.translate(540, 0); ctx.scale(1.12, 1.12); ctx.translate(-540, 0);
      drawCartoonBackdrop(ctx, W, H, t, sc.backdrop_theme || 'day_city');
      drawChibiCharacter(ctx, {
        x: 540, y: 1090, scale: 1.18, t,
        sceneIndex: i, sceneStart: Number(sc.start || 0), sceneEnd: Number(sc.end || (Number(sc.start || 0) + 4)),
        prevCameraAngle: i > 0 ? (scenes[i - 1].camera_angle || 'medium_shot') : null,
        cameraAngle: B.cameraAngle || 'medium_shot', cameraMove: sc.camera_move || 'none',
        punchAt: P, shakeAt: P,
        visualEffect: B.visualEffect || 'none', expression: B.expression || 'happy', pose: B.pose || 'idle',
        actorRole: sc.actor_role || 'main', activeSpeaker: sc.active_speaker || 'main',
        npcCostume: sc.npc_costume || 'warga', npcExpression: B.npcExpression || 'happy', npcPose: B.npcPose || 'idle',
        heldItem: B.heldItem || 'none', words: sc.words || [], focusActor: sc.focus_actor || 'auto', enterFrom: sc.enter_from || 'none',
      });
      drawSceneVisuals(ctx, sc, t);
      if (!Array.isArray(sc.visuals) || sc.visuals.length === 0) drawLegacyProp(ctx, sc, t);
      drawSceneTransition(ctx, sc.transition || 'cut', t, Number(sc.start || 0), W, H);
      ctx.restore();

      // lapisan UI: subtitle + progress (tidak ikut diperbesar)
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
      drawTornPaperSubtitle(ctx, sc.words || [], t, W, 1560);
      drawProgressBar(ctx, t, dur, W, H);

      const fade = Math.min(clamp(t / 0.2), clamp((dur - t) / 0.3));
      if (fade < 1) { ctx.fillStyle = '#000'; ctx.globalAlpha = 1 - fade; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
    }

    OP.script = script;
    OP.duration = () => dur;
    OP.draw = draw;
    OP.frame = (t, q = 0.92) => { draw(t); return cv.toDataURL('image/jpeg', q); };
    OP.shots = () => scenes.map((s, i) => ({ id: s.id || `shot_${i + 1}`, at: +Number(s.start).toFixed(3), end: +Number(s.end).toFixed(3), note: s.visual_plan || '' }));
    OP.captions = () => scenes.map((s) => ({ s: +Number(s.start).toFixed(3), e: +Number(s.end).toFixed(3), text: String(s.narration || '') }));
    OP.cues = () => {
      const out = [];
      scenes.forEach((s, i) => {
        const st = Number(s.start || 0);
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
