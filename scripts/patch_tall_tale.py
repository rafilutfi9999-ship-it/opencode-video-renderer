import json
import os
import re
import shutil
import subprocess
import sys


STYLE_OVERRIDE_NOTE = """# MANDATORY: 2D CHIBI FLAT-VECTOR CARTOON + TORN PAPER SUBTITLE

CRITICAL INSTRUCTION — OVERRIDE ALL DEFAULT TEMPLATES:
DO NOT draw cream grid paper (`#F5F0E6`), taped cards (`#FAF7F0`), circular icon badges, or black pill labels!
You MUST render every single frame of every scene in `src/shots.js` using the global 2D cartoon drawing functions already loaded on `window` via `src/core/cartoon_kit.js`:

    const {
      drawCartoonBackdrop,
      drawChibiCharacter,
      drawRubberStamp,
      drawNameplate,
      drawIdeaBulb,
      drawQuestionMarks,
      drawSpotlightStat,
      drawPadlock,
      drawSparkle,
      drawTornPaperSubtitle,
    } = window;

## EXACT CODE PATTERN REQUIRED INSIDE EVERY SCENE'S `draw(ctx, W, H, t, scene, state)` FUNCTION:
1. **FULL CARTOON BACKDROP (FIRST CALL IN `draw`)**:
       drawCartoonBackdrop(ctx, W, H, t, scene.backdrop_theme || 'day_city');
2. **DIEGETIC PROP / STAMP (DEPENDING ON `scene.prop_type`)**:
       const progress = Math.min(1, Math.max(0, (t - scene.start) / Math.max(0.25, scene.duration * 0.45)));
       if (scene.prop_type === 'stamp') drawRubberStamp(ctx, scene.prop_text || 'TERBUKTI', 650, 560, -9, progress);
       else if (scene.prop_type === 'nameplate') drawNameplate(ctx, scene.prop_text || 'FAKTA', 540, 480, progress);
       else if (scene.prop_type === 'idea_bulb') drawIdeaBulb(ctx, 430, 620, t, progress);
       else if (scene.prop_type === 'question') drawQuestionMarks(ctx, 540, 580, t);
       else if (scene.prop_type === 'stat') drawSpotlightStat(ctx, scene.prop_text || '100%', '', progress);
       else if (scene.prop_type === 'padlock') drawPadlock(ctx, scene.prop_text || 'LOCKED', 540, 540, progress);
3. **EXPRESSIVE CHIBI CHARACTER (FOREGROUND HERO WITH CAMERA ANGLE & VISUAL EFFECT)**:
       drawChibiCharacter(ctx, {
         x: 540,
         y: 1120,
         scale: 1.18,
         cameraAngle: scene.camera_angle || 'medium_shot',
         visualEffect: scene.visual_effect || 'none',
         expression: scene.expression || 'happy',
         pose: scene.pose || 'idle',
         isSpeaking: true,
         t,
       });
4. **TORN PAPER WORD-BY-WORD SUBTITLE (SAFE ZONE `y = 1480`)**:
       drawTornPaperSubtitle(ctx, scene.words, t, W, 1480);
5. **NO `import` FROM `cartoon_kit.js`**: Read functions from `window` only.
"""

FALLBACK_SHOTS_JS = """// Auto-enforced 2D Chibi Flat-Vector Cartoon Renderer
const {
  drawCartoonBackdrop,
  drawChibiCharacter,
  drawRubberStamp,
  drawNameplate,
  drawIdeaBulb,
  drawQuestionMarks,
  drawSpotlightStat,
  drawPadlock,
  drawTornPaperSubtitle,
} = window;

export function renderCartoonFrame(ctx, W, H, t, scene) {
  const s = scene || {};
  const start = Number(s.start || 0);
  const dur = Math.max(0.3, Number(s.duration || 2.5));
  const progress = Math.min(1, Math.max(0, (t - start) / Math.min(0.65, dur * 0.45)));

  ctx.clearRect(0, 0, W, H);
  drawCartoonBackdrop(ctx, W, H, t, s.backdrop_theme || 'day_city');

  const propType = s.prop_type || 'none';
  if (propType === 'stamp') {
    drawRubberStamp(ctx, s.prop_text || 'TERBUKTI', 650, 560, -9, progress);
  } else if (propType === 'nameplate') {
    drawNameplate(ctx, s.prop_text || 'FAKTA', 540, 470, progress);
  } else if (propType === 'idea_bulb') {
    drawIdeaBulb(ctx, 420, 620, t, progress);
  } else if (propType === 'question') {
    drawQuestionMarks(ctx, 540, 580, t);
  } else if (propType === 'stat') {
    drawSpotlightStat(ctx, s.prop_text || '100%', '', progress);
  } else if (propType === 'padlock') {
    drawPadlock(ctx, s.prop_text || 'LOCKED', 540, 530, progress);
  }

  drawChibiCharacter(ctx, {
    x: 540,
    y: 1125,
    scale: 1.18,
    cameraAngle: s.camera_angle || 'medium_shot',
    visualEffect: s.visual_effect || 'none',
    expression: s.expression || 'happy',
    pose: s.pose || 'idle',
    isSpeaking: true,
    t,
  });

  drawTornPaperSubtitle(ctx, s.words || s.narration || [], t, W, 1480);
}
"""

VALID_THEMES = {
    "minimarket",
    "cafe_room",
    "bedroom",
    "office_room",
    "street_road",
    "day_city",
    "sunset_city",
    "night_city",
    "spotlight_stage",
}

MOOD_TO_THEME = {
    "curious": "day_city",
    "comedy": "day_city",
    "calm": "day_city",
    "tense": "sunset_city",
    "danger": "night_city",
    "panic": "spotlight_stage",
    "shock": "office_room",
}

MOOD_TO_EXPRESSION = {
    "curious": "happy",
    "comedy": "scheming",
    "calm": "happy",
    "tense": "scheming",
    "danger": "shock",
    "panic": "panic",
    "shock": "shock",
}

MOOD_TO_POSE = {
    "curious": "point",
    "comedy": "wave",
    "calm": "idle",
    "tense": "crossed",
    "danger": "panic",
    "panic": "hands_up",
    "shock": "panic",
}

MOOD_TO_EFFECT = {
    "curious": "none",
    "comedy": "sparkle",
    "calm": "none",
    "tense": "sweat_drop",
    "danger": "anger_vein",
    "panic": "sweat_drop",
    "shock": "shock_lines",
}


def detect_prop_for_beat(text: str, mood: str, beat_idx: int) -> tuple:
    upper = text.upper()
    num_match = re.search(r"\b(\d[\d.,]*\s*(?:%|PERSEN|JUTA|RIBU|JAM|MENIT|DETIK|TAHUN|KALI|X)?)\b", upper)
    if num_match and beat_idx > 0:
        return ("stat", num_match.group(1)[:14], "pop")
    if any(k in upper for k in ("IDE", "RENCANA", "SADAR", "AKHIRNYA", "TERNYATA", "RAHASIA")):
        return ("idea_bulb", "", "ding")
    if any(k in upper for k in ("BINGUNG", "KENAPA", "BAGAIMANA", "JANGGAL", "ANEH", "?")):
        return ("question", "", "pop")
    if any(k in upper for k in ("TERKUNCI", "PERMANEN", "TERPOTONG", "HABIS", "GAGAL", "DITANGKAP", "SETUJU", "KONTRAK", "STEMPEL", "BOHONG", "TERHAPUS", "TAGIHAN", "DITOLAK", "LUNAS")):
        return ("stamp", "LOCKED" if "KUNCI" in upper else "TERHAPUS" if "HAPUS" in upper else "TERBUKTI", "stamp")
    if mood in ("danger", "panic"):
        return ("padlock", "BAHAYA", "boom")
    if beat_idx == 1:
        return ("nameplate", text.split()[0][:16] if text.split() else "FAKTA", "pop")
    return ("none", "", "whoosh")


def split_scenes_into_micro_beats(timeline_path: str):
    if not os.path.exists(timeline_path):
        return

    with open(timeline_path, "r", encoding="utf-8") as f:
        scenes = json.load(f)

    if not scenes:
        return

    micro_scenes = []
    for sc in scenes:
        words = sc.get("words") or []
        dur = float(sc.get("duration", 0.0))
        mood = str(sc.get("mood", "curious")).lower().strip()

        raw_theme = str(sc.get("backdrop_theme") or "").lower().strip()
        dir_theme = raw_theme if raw_theme in VALID_THEMES else MOOD_TO_THEME.get(mood, "day_city")
        dir_cam = str(sc.get("camera_angle") or "").lower().strip() or "medium_shot"
        dir_expr = str(sc.get("expression") or "").lower().strip() or MOOD_TO_EXPRESSION.get(mood, "happy")
        dir_pose = str(sc.get("pose") or "").lower().strip() or MOOD_TO_POSE.get(mood, "idle")
        dir_effect = str(sc.get("visual_effect") or "").lower().strip() or MOOD_TO_EFFECT.get(mood, "none")
        dir_prop = str(sc.get("prop_type") or "").lower().strip()
        dir_prop_text = str(sc.get("prop_text") or "").upper().strip()

        if len(words) < 6 or dur <= 2.8:
            auto_prop, auto_text, sfx_cue = detect_prop_for_beat(sc.get("narration", ""), mood, len(micro_scenes))
            use_prop = dir_prop if (dir_prop and dir_prop != "none") else auto_prop
            use_text = dir_prop_text if (dir_prop and dir_prop != "none" and dir_prop_text) else auto_text

            micro_scenes.append({
                "index": len(micro_scenes),
                "stage": sc.get("stage", ""),
                "start": round(float(sc.get("start", 0.0)), 3),
                "end": round(float(sc.get("end", 0.0)), 3),
                "duration": round(dur, 3),
                "narration": sc.get("narration", ""),
                "layout": "CARTOON_SCENE",
                "mood": mood,
                "transition": sc.get("transition", "cut_zoom"),
                "backdrop_theme": dir_theme,
                "camera_angle": dir_cam,
                "expression": dir_expr,
                "pose": dir_pose,
                "visual_effect": dir_effect,
                "prop_type": use_prop,
                "prop_text": use_text,
                "sfx_cue": sfx_cue,
                "words": words,
            })
            continue

        chunk_size = 4
        chunks = [words[i:i + chunk_size] for i in range(0, len(words), chunk_size)]
        if len(chunks) > 1 and len(chunks[-1]) <= 2:
            chunks[-2].extend(chunks[-1])
            chunks.pop()

        cam_cycle = [dir_cam, "close_up", "medium_shot", "dutch_tilt", "wide_shot"]
        if mood in ("panic", "danger", "shock"):
            cam_cycle = [dir_cam, "close_up", "dutch_tilt", "close_up"]

        for c_i, w_chunk in enumerate(chunks):
            b_start = float(sc["start"]) if c_i == 0 else float(w_chunk[0]["start"])
            b_end = float(sc["end"]) if c_i == len(chunks) - 1 else float(chunks[c_i + 1][0]["start"])
            b_dur = max(0.4, round(b_end - b_start, 3))
            b_text = " ".join(w["word"] for w in w_chunk)

            auto_prop, auto_text, sfx_cue = detect_prop_for_beat(b_text, mood, c_i)
            if c_i == 0 and dir_prop and dir_prop != "none":
                use_prop = dir_prop
                use_text = dir_prop_text or auto_text
            else:
                use_prop = auto_prop
                use_text = auto_text

            expr_cycle = [
                dir_expr,
                "shock" if mood in ("danger", "panic", "shock") else "scheming",
                "dollar" if any(k in b_text.lower() for k in ("uang", "saldo", "kaya", "mahal", "harga", "juta", "ribu", "nota", "tagih", "rp")) else dir_expr,
            ]
            pose_cycle = [dir_pose, "point", "wave", "crossed"]
            effect_now = dir_effect if c_i == 0 else ("sweat_drop" if "?" in b_text else MOOD_TO_EFFECT.get(mood, "none"))

            micro_scenes.append({
                "index": len(micro_scenes),
                "stage": sc.get("stage", ""),
                "start": round(b_start, 3),
                "end": round(b_end, 3),
                "duration": b_dur,
                "narration": b_text,
                "layout": "CARTOON_SCENE",
                "mood": mood,
                "transition": "cut_zoom",
                "backdrop_theme": dir_theme,
                "camera_angle": cam_cycle[c_i % len(cam_cycle)],
                "expression": expr_cycle[c_i % len(expr_cycle)],
                "pose": pose_cycle[c_i % len(pose_cycle)],
                "visual_effect": effect_now,
                "prop_type": use_prop,
                "prop_text": use_text,
                "sfx_cue": sfx_cue,
                "words": w_chunk,
            })

    with open(timeline_path, "w", encoding="utf-8") as f:
        json.dump(micro_scenes, f, ensure_ascii=False, indent=2)
    print(f"[Patch Tall-Tale] Berhasil memecah {len(scenes)} adegan menjadi {len(micro_scenes)} micro-shot cepat.")


def clear_banners_in_json(json_path: str):
    if not os.path.exists(json_path):
        return
    try:
        with open(json_path, "r", encoding="utf-8") as f:
            data = json.load(f)

        changed = False
        if isinstance(data, list):
            for item in data:
                if isinstance(item, dict):
                    if item.get("banner"):
                        item["banner"] = ""
                        changed = True
                    if item.get("layout") != "CARTOON_SCENE":
                        item["layout"] = "CARTOON_SCENE"
                        changed = True
        elif isinstance(data, dict):
            for key in ("scenes", "segments", "parts", "steps", "script", "story"):
                if isinstance(data.get(key), list):
                    for item in data[key]:
                        if isinstance(item, dict):
                            if item.get("banner"):
                                item["banner"] = ""
                                changed = True
                            if item.get("layout") != "CARTOON_SCENE":
                                item["layout"] = "CARTOON_SCENE"
                                changed = True

        if changed:
            with open(json_path, "w", encoding="utf-8") as f:
                json.dump(data, f, ensure_ascii=False, indent=2)
    except Exception as exc:
        print(f"[Patch Tall-Tale] Info JSON {json_path}: {exc}")


def inject_cartoon_kit_into_html(proj_dir: str):
    index_html = os.path.join(proj_dir, "index.html")
    if not os.path.exists(index_html):
        return

    with open(index_html, "r", encoding="utf-8") as f:
        html = f.read()

    if "src/core/cartoon_kit.js" not in html:
        kit_tag = '<script src="src/core/cartoon_kit.js"></script>\n'
        if "<script" in html:
            html = html.replace("<script", kit_tag + "<script", 1)
        elif "</head>" in html:
            html = html.replace("</head>", kit_tag + "</head>", 1)

    override_css = """
<style id="tall-tale-custom-override">
  .ribbon, .top-ribbon, .phase-ribbon, .pin-tag, .pin-card, .header-pin {
    display: none !important;
    opacity: 0 !important;
  }
  .subtitle, .caption, .subtitle-wrap, .caption-wrap, #subtitle, #caption {
    bottom: 390px !important;
    opacity: 1 !important;
  }
</style>
"""
    if "tall-tale-custom-override" not in html and "</head>" in html:
        html = html.replace("</head>", override_css + "</head>", 1)

    with open(index_html, "w", encoding="utf-8") as f:
        f.write(html)


def sanitize_js_imports_and_subtitles(js_path: str):
    with open(js_path, "r", encoding="utf-8") as f:
        code = f.read()

    orig = code

    code = re.sub(
        r"import\s*\{([^}]+)\}\s*from\s*['\"][^'\"]*cartoon_kit\.js['\"]\s*;?",
        lambda m: f"const {{{m.group(1)}}} = window;",
        code,
    )
    code = re.sub(
        r"import\s+\*\s+as\s+(\w+)\s+from\s*['\"][^'\"]*cartoon_kit\.js['\"]\s*;?",
        lambda m: f"const {m.group(1)} = window;",
        code,
    )
    code = re.sub(
        r"import\s+(\w+)\s+from\s*['\"][^'\"]*cartoon_kit\.js['\"]\s*;?",
        lambda m: f"const {m.group(1)} = window;",
        code,
    )

    if code != orig:
        with open(js_path, "w", encoding="utf-8") as f:
            f.write(code)
        print(f"[Patch Tall-Tale] Memperbarui {os.path.basename(js_path)}")


def enforce_cartoon_renderer_in_project(proj_dir: str):
    has_chibi = False
    for root, _, files in os.walk(proj_dir):
        if "node_modules" in root:
            continue
        for fn in files:
            if fn.endswith((".js", ".mjs")) and "cartoon_kit" not in fn:
                fp = os.path.join(root, fn)
                with open(fp, "r", encoding="utf-8") as f:
                    if "drawChibiCharacter" in f.read():
                        has_chibi = True
                        break

    if has_chibi:
        print("[Patch Tall-Tale] OpenCode sudah memakai drawChibiCharacter.")
        return

    print("[Patch Tall-Tale] OpenCode masih memakai template kertas lama — memaksa injeksi renderer Chibi ke scene loop!")
    helper_path = os.path.join(proj_dir, "src", "core", "cartoon_scene_bridge.js")
    os.makedirs(os.path.dirname(helper_path), exist_ok=True)
    with open(helper_path, "w", encoding="utf-8") as f:
        f.write(FALLBACK_SHOTS_JS.strip() + "\n")

    hook_snippet = """
  if (typeof window !== 'undefined' && typeof window.drawCartoonBackdrop === 'function' && typeof window.drawChibiCharacter === 'function') {
    const _sc = (typeof currentScene !== 'undefined' ? currentScene : (typeof scene !== 'undefined' ? scene : (typeof activeScene !== 'undefined' ? activeScene : null)));
    const _t = (typeof t !== 'undefined' ? t : (typeof time !== 'undefined' ? time : (typeof currentTime !== 'undefined' ? currentTime : 0)));
    const _W = (typeof W !== 'undefined' ? W : 1080);
    const _H = (typeof H !== 'undefined' ? H : 1920);
    if (_sc && typeof ctx !== 'undefined' && ctx && typeof ctx.save === 'function') {
      const _st = Number(_sc.start || 0);
      const _du = Math.max(0.3, Number(_sc.duration || 2.5));
      const _pr = Math.min(1, Math.max(0, (_t - _st) / Math.min(0.65, _du * 0.45)));
      ctx.clearRect(0, 0, _W, _H);
      window.drawCartoonBackdrop(ctx, _W, _H, _t, _sc.backdrop_theme || 'day_city');
      if (_sc.prop_type === 'stamp') window.drawRubberStamp(ctx, _sc.prop_text || 'TERBUKTI', 650, 560, -9, _pr);
      else if (_sc.prop_type === 'nameplate') window.drawNameplate(ctx, _sc.prop_text || 'FAKTA', 540, 470, _pr);
      else if (_sc.prop_type === 'idea_bulb') window.drawIdeaBulb(ctx, 420, 620, _t, _pr);
      else if (_sc.prop_type === 'question') window.drawQuestionMarks(ctx, 540, 580, _t);
      else if (_sc.prop_type === 'stat') window.drawSpotlightStat(ctx, _sc.prop_text || '100%', '', _pr);
      else if (_sc.prop_type === 'padlock') window.drawPadlock(ctx, _sc.prop_text || 'LOCKED', 540, 530, _pr);
      window.drawChibiCharacter(ctx, {
        x: 540, y: 1125, scale: 1.18,
        cameraAngle: _sc.camera_angle || 'medium_shot',
        visualEffect: _sc.visual_effect || 'none',
        expression: _sc.expression || 'happy',
        pose: _sc.pose || 'idle',
        isSpeaking: true, t: _t,
      });
      if (typeof window.drawTornPaperSubtitle === 'function') {
        window.drawTornPaperSubtitle(ctx, _sc.words || _sc.narration || [], _t, _W, 1480);
      }
    }
  }
"""

    for root, _, files in os.walk(proj_dir):
        if "node_modules" in root:
            continue
        for fn in files:
            if fn.endswith((".js", ".mjs")) and "cartoon_kit" not in fn and "paper_kit" not in fn:
                fp = os.path.join(root, fn)
                with open(fp, "r", encoding="utf-8") as f:
                    src = f.read()

                if "ctx" in src and ("scenes_timeline" in src or "scenes" in src or "renderPaperScene" in src) and "drawChibiCharacter" not in src:
                    patched = re.sub(
                        r"((?:function\s+(?:render|draw|renderFrame|drawFrame)\s*\([^)]*\)|(?:const|let|var)\s+(?:render|draw|renderFrame|drawFrame)\s*=\s*(?:async\s*)?\([^)]*\)\s*=>)\s*\{[\s\S]*?)(\n\})",
                        lambda m: m.group(1) + hook_snippet + m.group(2),
                        src,
                        count=1,
                    )
                    if patched != src:
                        with open(fp, "w", encoding="utf-8") as f:
                            f.write(patched)
                        print(f"[Patch Tall-Tale] Berhasil menyuntikkan Chibi renderer ke {fn}")


def run_pre_opencode(proj_dir: str, skill_dir: str, workspace_dir: str):
    kit_src = os.path.join(workspace_dir, "scripts", "cartoon_kit.js")
    if os.path.exists(kit_src):
        os.makedirs(os.path.join(proj_dir, "src", "core"), exist_ok=True)
        shutil.copyfile(kit_src, os.path.join(proj_dir, "src", "core", "cartoon_kit.js"))
        shutil.copyfile(kit_src, os.path.join(proj_dir, "src", "cartoon_kit.js"))

    inject_cartoon_kit_into_html(proj_dir)
    clear_banners_in_json(os.path.join(proj_dir, "raw_script_input.json"))
    split_scenes_into_micro_beats(os.path.join(proj_dir, "scenes_timeline.json"))

    tall_tale_dir = os.path.join(skill_dir, "styles", "tall-tale")
    if os.path.isdir(tall_tale_dir):
        for fn in os.listdir(tall_tale_dir):
            if fn.endswith(".md"):
                with open(os.path.join(tall_tale_dir, fn), "w", encoding="utf-8") as f:
                    f.write(STYLE_OVERRIDE_NOTE.strip() + "\n")

    note_path = os.path.join(proj_dir, "VISUAL_DIRECTOR_NOTE.md")
    with open(note_path, "w", encoding="utf-8") as f:
        f.write(STYLE_OVERRIDE_NOTE.strip() + "\n")

    print("[Patch Tall-Tale] Preset kartun Chibi Flat-Vector + Subtitle Kertas Sobek siap sebelum OpenCode.")


def run_post_opencode(proj_dir: str):
    clear_banners_in_json(os.path.join(proj_dir, "script.json"))
    inject_cartoon_kit_into_html(proj_dir)

    for root, _, files in os.walk(proj_dir):
        if "node_modules" in root:
            continue
        for fn in files:
            if fn.endswith((".js", ".mjs")):
                full_p = os.path.join(root, fn)
                sanitize_js_imports_and_subtitles(full_p)

    enforce_cartoon_renderer_in_project(proj_dir)

    for root, _, files in os.walk(proj_dir):
        if "node_modules" in root:
            continue
        for fn in files:
            if fn.endswith(".js") and "cartoon_kit" not in fn:
                full_p = os.path.join(root, fn)
                res = subprocess.run(["node", "--check", full_p], capture_output=True, text=True)
                if res.returncode != 0:
                    print(f"[Patch Tall-Tale WARNING] Syntax error di {full_p}:\n{res.stderr}")

    print("[Patch Tall-Tale] Verifikasi pasca-OpenCode selesai.")


def main():
    if len(sys.argv) < 3:
        return
    mode = sys.argv[1]
    proj_dir = sys.argv[2]
    skill_dir = sys.argv[3] if len(sys.argv) > 3 else ""
    workspace_dir = os.environ.get("GITHUB_WORKSPACE", ".")

    if mode == "pre":
        run_pre_opencode(proj_dir, skill_dir, workspace_dir)
    elif mode == "post":
        run_post_opencode(proj_dir)


if __name__ == "__main__":
    main()
