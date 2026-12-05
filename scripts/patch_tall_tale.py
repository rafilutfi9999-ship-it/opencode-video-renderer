import json
import os
import re
import shutil
import subprocess
import sys


STYLE_OVERRIDE_NOTE = """# MANDATORY: 2D CHIBI FLAT-VECTOR CARTOON (2-ACTOR EYE CONTACT + HELD ITEMS + LIP-SYNC + TORN PAPER SUBTITLE)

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
2. **DIEGETIC PROP / STAMP (ONLY WHEN `scene.prop_type` IS NOT `'none'`)**:
       const progress = Math.min(1, Math.max(0, (t - scene.start) / Math.max(0.25, scene.duration * 0.45)));
       if (scene.prop_type === 'stamp') drawRubberStamp(ctx, scene.prop_text || 'TERBUKTI', 650, 560, -9, progress);
       else if (scene.prop_type === 'nameplate' && scene.prop_text) drawNameplate(ctx, scene.prop_text, 540, 480, progress);
       else if (scene.prop_type === 'idea_bulb') drawIdeaBulb(ctx, 430, 620, t, progress);
       else if (scene.prop_type === 'question') drawQuestionMarks(ctx, 540, 580, t);
       else if (scene.prop_type === 'stat' && scene.prop_text) drawSpotlightStat(ctx, scene.prop_text, '', progress);
       else if (scene.prop_type === 'padlock') drawPadlock(ctx, scene.prop_text || 'LOCKED', 540, 540, progress);
3. **2-ACTOR CHIBI STAGE WITH SMOOTH CAMERA, HELD ITEMS & TIMESTAMP LIP-SYNC**:
       drawChibiCharacter(ctx, {
         x: 540,
         y: 1090,
         scale: 1.18,
         sceneIndex: scene.index || 0,
         sceneStart: scene.start || 0,
         cameraAngle: scene.camera_angle || 'medium_shot',
         visualEffect: scene.visual_effect || 'none',
         expression: scene.expression || 'happy',
         pose: scene.pose || 'idle',
         actorRole: scene.actor_role || 'main',
         activeSpeaker: scene.active_speaker || 'main',
         npcCostume: scene.npc_costume || 'warga',
         npcExpression: scene.npc_expression || 'happy',
         npcPose: scene.npc_pose || 'idle',
         heldItem: scene.held_item || 'none',
         words: scene.words || [],
         isSpeaking: true,
         t,
       });
4. **TORN PAPER WORD-BY-WORD SUBTITLE (SAFE ZONE `y = 1480`)**:
       drawTornPaperSubtitle(ctx, scene.words, t, W, 1480);
5. **NO `import` FROM `cartoon_kit.js`**: Read functions from `window` only.
"""

FALLBACK_SHOTS_JS = """// Auto-enforced 2D Chibi Flat-Vector Cartoon Renderer v2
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
  } else if (propType === 'nameplate' && s.prop_text) {
    drawNameplate(ctx, s.prop_text, 540, 480, progress);
  } else if (propType === 'idea_bulb') {
    drawIdeaBulb(ctx, 420, 620, t, progress);
  } else if (propType === 'question') {
    drawQuestionMarks(ctx, 540, 580, t);
  } else if (propType === 'stat' && s.prop_text) {
    drawSpotlightStat(ctx, s.prop_text, '', progress);
  } else if (propType === 'padlock') {
    drawPadlock(ctx, s.prop_text || 'LOCKED', 540, 540, progress);
  }

  drawChibiCharacter(ctx, {
    x: 540,
    y: 1090,
    scale: 1.18,
    sceneIndex: s.index || 0,
    sceneStart: start,
    cameraAngle: s.camera_angle || 'medium_shot',
    visualEffect: s.visual_effect || 'none',
    expression: s.expression || 'happy',
    pose: s.pose || 'idle',
    actorRole: s.actor_role || 'main',
    activeSpeaker: s.active_speaker || 'main',
    npcCostume: s.npc_costume || 'warga',
    npcExpression: s.npc_expression || 'happy',
    npcPose: s.npc_pose || 'idle',
    heldItem: s.held_item || 'none',
    words: s.words || [],
    isSpeaking: true,
    t,
  });

  drawTornPaperSubtitle(ctx, s.words || s.narration || [], t, W, 1480);
}
"""

VALID_THEMES = {
    "minimarket",
    "minimarket_exterior",
    "cafe_room",
    "bedroom",
    "office_room",
    "street_road",
    "day_city",
    "sunset_city",
    "night_city",
    "spotlight_stage",
}

VALID_ACTORS = {"main", "npc", "both"}
VALID_SPEAKERS = {"main", "npc", "both"}
VALID_COSTUMES = {"parkir", "kasir", "satpam", "bos", "teman", "warga"}
VALID_HELD_ITEMS = {"none", "shopping_bag", "money", "phone", "ticket"}
VALID_EXPRESSIONS = {"happy", "scheming", "shock", "panic", "angry", "sad", "dollar", "eyes_closed", "sweat_smile"}
VALID_POSES = {"idle", "point", "wave", "crossed", "panic", "hands_up", "celebrate", "pray", "offer"}
VALID_EFFECTS = {"none", "sweat_drop", "anger_vein", "sparkle", "shock_lines", "smoke_puff"}
VALID_PROPS = {"none", "stamp", "nameplate", "idea_bulb", "question", "stat", "padlock"}
VALID_CAMS = {"wide_shot", "medium_shot", "close_up", "dutch_tilt"}

PROP_TO_SFX = {
    "stamp": "stamp",
    "idea_bulb": "ding",
    "question": "pop",
    "stat": "pop",
    "padlock": "boom",
    "nameplate": "pop",
}


def sanitize_director_fields(sc: dict) -> dict:
    theme = str(sc.get("backdrop_theme") or "day_city").lower().strip()
    if theme not in VALID_THEMES:
        theme = "day_city"

    actor = str(sc.get("actor_role") or "main").lower().strip()
    if actor not in VALID_ACTORS:
        actor = "main"

    speaker = str(sc.get("active_speaker") or "main").lower().strip()
    if speaker not in VALID_SPEAKERS:
        speaker = "main"

    costume = str(sc.get("npc_costume") or "warga").lower().strip()
    if costume not in VALID_COSTUMES:
        costume = "warga"

    npc_expr = str(sc.get("npc_expression") or "happy").lower().strip()
    if npc_expr not in VALID_EXPRESSIONS:
        npc_expr = "happy"

    npc_pose = str(sc.get("npc_pose") or "idle").lower().strip()
    if npc_pose not in VALID_POSES:
        npc_pose = "idle"

    held_item = str(sc.get("held_item") or "none").lower().strip()
    if held_item not in VALID_HELD_ITEMS:
        held_item = "none"

    cam = str(sc.get("camera_angle") or "medium_shot").lower().strip()
    if cam not in VALID_CAMS:
        cam = "medium_shot"

    expr = str(sc.get("expression") or "happy").lower().strip()
    if expr not in VALID_EXPRESSIONS:
        expr = "happy"

    pose = str(sc.get("pose") or "idle").lower().strip()
    if pose not in VALID_POSES:
        pose = "idle"

    effect = str(sc.get("visual_effect") or "none").lower().strip()
    if effect not in VALID_EFFECTS:
        effect = "none"

    prop = str(sc.get("prop_type") or "none").lower().strip()
    if prop not in VALID_PROPS:
        prop = "none"

    prop_text = str(sc.get("prop_text") or "").upper().strip()[:14]
    if prop in ("none", "question", "idea_bulb"):
        prop_text = ""

    return {
        "backdrop_theme": theme,
        "actor_role": actor,
        "active_speaker": speaker,
        "npc_costume": costume,
        "npc_expression": npc_expr,
        "npc_pose": npc_pose,
        "held_item": held_item,
        "camera_angle": cam,
        "expression": expr,
        "pose": pose,
        "visual_effect": effect,
        "prop_type": prop,
        "prop_text": prop_text,
    }


def split_scenes_into_micro_beats(timeline_path: str):
    if not os.path.exists(timeline_path):
        return

    with open(timeline_path, "r", encoding="utf-8") as f:
        scenes = json.load(f)

    if not scenes:
        return

    micro_scenes = []
    prev_stage = None
    prev_theme = None

    for sc in scenes:
        words = sc.get("words") or []
        dur = float(sc.get("duration", 0.0))
        stage = str(sc.get("stage") or "").upper().strip()
        mood = str(sc.get("mood") or "curious").lower().strip()
        meta = sanitize_director_fields(sc)

        is_new_scene = (stage != prev_stage) or (meta["backdrop_theme"] != prev_theme)
        prev_stage = stage
        prev_theme = meta["backdrop_theme"]

        sfx_cue = PROP_TO_SFX.get(meta["prop_type"], "coin" if meta["held_item"] == "money" else "none")

        if len(words) <= 5 or dur <= 2.4:
            micro_scenes.append({
                "index": len(micro_scenes),
                "stage": stage,
                "is_stage_change": is_new_scene,
                "start": round(float(sc.get("start", 0.0)), 3),
                "end": round(float(sc.get("end", 0.0)), 3),
                "duration": round(dur, 3),
                "narration": sc.get("narration", ""),
                "layout": "CARTOON_SCENE",
                "mood": mood,
                "transition": "cut_zoom",
                **meta,
                "sfx_cue": sfx_cue,
                "words": words,
            })
            continue

        chunk_size = 4
        chunks = [words[i:i + chunk_size] for i in range(0, len(words), chunk_size)]
        if len(chunks) > 1 and len(chunks[-1]) <= 2:
            chunks[-2].extend(chunks[-1])
            chunks.pop()

        for c_i, w_chunk in enumerate(chunks):
            b_start = float(sc["start"]) if c_i == 0 else float(w_chunk[0]["start"])
            b_end = float(sc["end"]) if c_i == len(chunks) - 1 else float(chunks[c_i + 1][0]["start"])
            b_dur = max(0.4, round(b_end - b_start, 3))
            b_text = " ".join(w["word"] for w in w_chunk)

            beat_prop = meta["prop_type"] if c_i == 0 else ("question" if meta["prop_type"] == "question" else "none")
            beat_prop_text = meta["prop_text"] if c_i == 0 else ""
            beat_sfx = sfx_cue if c_i == 0 else "none"

            micro_scenes.append({
                "index": len(micro_scenes),
                "stage": stage,
                "is_stage_change": (is_new_scene and c_i == 0),
                "start": round(b_start, 3),
                "end": round(b_end, 3),
                "duration": b_dur,
                "narration": b_text,
                "layout": "CARTOON_SCENE",
                "mood": mood,
                "transition": "cut_zoom",
                "backdrop_theme": meta["backdrop_theme"],
                "actor_role": meta["actor_role"],
                "active_speaker": meta["active_speaker"],
                "npc_costume": meta["npc_costume"],
                "npc_expression": meta["npc_expression"],
                "npc_pose": meta["npc_pose"],
                "held_item": meta["held_item"],
                "camera_angle": meta["camera_angle"],
                "expression": meta["expression"],
                "pose": meta["pose"],
                "visual_effect": meta["visual_effect"],
                "prop_type": beat_prop,
                "prop_text": beat_prop_text,
                "sfx_cue": beat_sfx,
                "words": w_chunk,
            })

    with open(timeline_path, "w", encoding="utf-8") as f:
        json.dump(micro_scenes, f, ensure_ascii=False, indent=2)
    print(f"[Patch Tall-Tale] Berhasil menyusun {len(scenes)} beat semantik menjadi {len(micro_scenes)} shot sinkron.")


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
      else if (_sc.prop_type === 'nameplate' && _sc.prop_text) window.drawNameplate(ctx, _sc.prop_text, 540, 480, _pr);
      else if (_sc.prop_type === 'idea_bulb') window.drawIdeaBulb(ctx, 420, 620, _t, _pr);
      else if (_sc.prop_type === 'question') window.drawQuestionMarks(ctx, 540, 580, _t);
      else if (_sc.prop_type === 'stat' && _sc.prop_text) window.drawSpotlightStat(ctx, _sc.prop_text, '', _pr);
      else if (_sc.prop_type === 'padlock') window.drawPadlock(ctx, _sc.prop_text || 'LOCKED', 540, 540, _pr);
      window.drawChibiCharacter(ctx, {
        x: 540, y: 1090, scale: 1.18,
        sceneIndex: _sc.index || 0,
        sceneStart: _st,
        cameraAngle: _sc.camera_angle || 'medium_shot',
        visualEffect: _sc.visual_effect || 'none',
        expression: _sc.expression || 'happy',
        pose: _sc.pose || 'idle',
        actorRole: _sc.actor_role || 'main',
        activeSpeaker: _sc.active_speaker || 'main',
        npcCostume: _sc.npc_costume || 'warga',
        npcExpression: _sc.npc_expression || 'happy',
        npcPose: _sc.npc_pose || 'idle',
        heldItem: _sc.held_item || 'none',
        words: _sc.words || [],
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

    print("[Patch Tall-Tale] Preset kartun 2-Actor Eye Contact + Held Items + Lip-Sync siap.")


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
