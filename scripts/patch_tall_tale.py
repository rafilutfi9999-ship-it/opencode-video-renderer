import json
import os
import re
import shutil
import subprocess
import sys


STYLE_OVERRIDE_NOTE = """# TALL-TALE VISUAL STYLE: 2D CHIBI FLAT-VECTOR CARTOON + TORN PAPER SUBTITLE

You MUST render every scene in `src/shots.js` using the global 2D cartoon drawing functions already loaded on `window` via `src/core/cartoon_kit.js`:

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

## MANDATORY RENDER RULES FOR EVERY SHOT
1. **NO `import` FROM `cartoon_kit.js`**: Always read functions from `window` as shown above.
2. **FULL CARTOON BACKDROP (`drawCartoonBackdrop`)**:
   - Call `drawCartoonBackdrop(ctx, W, H, t, scene.backdrop_theme || 'day_city')` at the start of every frame.
   - Themes available: `'day_city'`, `'sunset_city'`, `'night_city'`, `'office_room'`, `'spotlight_stage'`.
   - NEVER draw cream grid paper, taped cards, warning triangles, or split VS cards.
3. **EXPRESSIVE CHIBI CHARACTER (`drawChibiCharacter`)**:
   - Call `drawChibiCharacter(ctx, { x: 540, y: 1130, scale: 1.15, expression: scene.expression || 'happy', pose: scene.pose || 'idle', isSpeaking: true, t })` in every shot so the thick-outlined chibi character is always animated and lip-syncing to the voiceover.
   - Expressions: `'happy'`, `'scheming'`, `'shock'`, `'panic'`, `'angry'`, `'sad'`, `'dollar'`.
   - Poses: `'idle'`, `'point'`, `'wave'`, `'celebrate'`, `'panic'`, `'hands_up'`, `'crossed'`.
4. **DIEGETIC PROPS & STAMPS**:
   - Depending on `scene.prop_type`:
     - `'stamp'` -> `drawRubberStamp(ctx, scene.prop_text || 'TERBUKTI', 650, 660, -9, progress)`
     - `'nameplate'` -> `drawNameplate(ctx, scene.prop_text || 'FAKTA', 540, 520, progress)`
     - `'idea_bulb'` -> `drawIdeaBulb(ctx, 440, 680, t, progress)`
     - `'question'` -> `drawQuestionMarks(ctx, 540, 640, t)`
     - `'stat'` -> `drawSpotlightStat(ctx, scene.prop_text || '100%', '', progress)`
     - `'padlock'` -> `drawPadlock(ctx, scene.prop_text || 'LOCKED', 540, 600, progress)`
5. **NO TOP RIBBONS OR RED PINS**: Leave the top area clean without gold ribbons or pinned cards.
6. **TORN PAPER SUBTITLE IN SAFE ZONE (`drawTornPaperSubtitle`)**:
   - Render word-by-word torn paper subtitles at `y = 1480` (`bottom: 390px`) with active word highlighted in dark red `#A82424`.
   - If drawing subtitles on Canvas, call `drawTornPaperSubtitle(ctx, scene.words, currentTime, W, 1480)`.
"""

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


def detect_prop_for_beat(text: str, mood: str, beat_idx: int) -> tuple:
    upper = text.upper()
    num_match = re.search(r"\b(\d[\d.,]*\s*(?:%|PERSEN|JUTA|RIBU|JAM|MENIT|DETIK|TAHUN|KALI|X)?)\b", upper)
    if num_match and beat_idx > 0:
        return ("stat", num_match.group(1)[:14], "pop")
    if any(k in upper for k in ("IDE", "RENCANA", "SADAR", "AKHIRNYA", "TERNYATA", "RAHASIA")):
        return ("idea_bulb", "", "ding")
    if any(k in upper for k in ("BINGUNG", "KENAPA", "BAGAIMANA", "JANGGAL", "ANEH", "?")):
        return ("question", "", "pop")
    if any(k in upper for k in ("TERKUNCI", "PERMANEN", "TERPOTONG", "HABIS", "GAGAL", "DITANGKAP", "SETUJU", "KONTRAK", "STEMPEL", "BOHONG")):
        return ("stamp", "LOCKED" if "KUNCI" in upper else "TERBUKTI", "stamp")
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

        if len(words) < 7 or dur <= 3.8:
            prop_type, prop_text, sfx_cue = detect_prop_for_beat(sc.get("narration", ""), mood, len(micro_scenes))
            sc_copy = dict(sc)
            sc_copy["index"] = len(micro_scenes)
            sc_copy["banner"] = ""
            sc_copy["backdrop_theme"] = MOOD_TO_THEME.get(mood, "day_city")
            sc_copy["expression"] = MOOD_TO_EXPRESSION.get(mood, "happy")
            sc_copy["pose"] = MOOD_TO_POSE.get(mood, "idle")
            sc_copy["prop_type"] = prop_type
            sc_copy["prop_text"] = prop_text
            sc_copy["sfx_cue"] = sfx_cue
            micro_scenes.append(sc_copy)
            continue

        chunk_size = 5
        chunks = [words[i:i + chunk_size] for i in range(0, len(words), chunk_size)]
        if len(chunks) > 1 and len(chunks[-1]) <= 2:
            chunks[-2].extend(chunks[-1])
            chunks.pop()

        for c_i, w_chunk in enumerate(chunks):
            b_start = float(sc["start"]) if c_i == 0 else float(w_chunk[0]["start"])
            b_end = float(sc["end"]) if c_i == len(chunks) - 1 else float(chunks[c_i + 1][0]["start"])
            b_dur = max(0.4, round(b_end - b_start, 3))
            b_text = " ".join(w["word"] for w in w_chunk)

            prop_type, prop_text, sfx_cue = detect_prop_for_beat(b_text, mood, c_i)
            expr_cycle = [
                MOOD_TO_EXPRESSION.get(mood, "happy"),
                "shock" if mood in ("danger", "panic", "shock") else "scheming",
                "dollar" if any(k in b_text.lower() for k in ("uang", "saldo", "kaya", "mahal", "harga", "juta")) else "happy",
            ]
            pose_cycle = [MOOD_TO_POSE.get(mood, "idle"), "point", "wave", "crossed"]

            micro_scenes.append({
                "index": len(micro_scenes),
                "start": round(b_start, 3),
                "end": round(b_end, 3),
                "duration": b_dur,
                "narration": b_text,
                "banner": "",
                "layout": "CARTOON_SCENE",
                "storyboard": sc.get("storyboard", {}),
                "label": "",
                "label2": "",
                "value": prop_text,
                "percent": sc.get("percent", 75),
                "highlight": sc.get("highlight", []),
                "mood": mood,
                "transition": "cut_zoom",
                "backdrop_theme": MOOD_TO_THEME.get(mood, "day_city"),
                "expression": expr_cycle[c_i % len(expr_cycle)],
                "pose": pose_cycle[c_i % len(pose_cycle)],
                "prop_type": prop_type,
                "prop_text": prop_text,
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
                    if item.get("layout") in ("FLOW_CHAIN", "SPLIT_COMPARE", "METER_BAR", "HERO_SPOTLIGHT"):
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
                            if item.get("layout") in ("FLOW_CHAIN", "SPLIT_COMPARE", "METER_BAR", "HERO_SPOTLIGHT"):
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

    def lift_h_offset(match):
        prefix = match.group(1)
        val = int(match.group(2))
        if 120 <= val <= 290:
            return f"{prefix}{val + 175}"
        return match.group(0)

    code = re.sub(
        r"((?:subtitle|caption|torn|paperSub)[^\n;]{0,60}?\bH\s*-\s*)(\d{3})\b",
        lift_h_offset,
        code,
        flags=re.IGNORECASE,
    )

    def lift_abs_y(match):
        prefix = match.group(1)
        val = int(match.group(2))
        if 1640 <= val <= 1810:
            return f"{prefix}{val - 175}"
        return match.group(0)

    code = re.sub(
        r"((?:subtitle|caption|torn|paperSub)[^\n;]{0,60}?\by\s*[:=]\s*)(1[678]\d{2})\b",
        lift_abs_y,
        code,
        flags=re.IGNORECASE,
    )

    if code != orig:
        with open(js_path, "w", encoding="utf-8") as f:
            f.write(code)
        print(f"[Patch Tall-Tale] Memperbarui {os.path.basename(js_path)}")


def run_pre_opencode(proj_dir: str, skill_dir: str, workspace_dir: str):
    kit_src = os.path.join(workspace_dir, "scripts", "cartoon_kit.js")
    if os.path.exists(kit_src):
        os.makedirs(os.path.join(proj_dir, "src", "core"), exist_ok=True)
        shutil.copyfile(kit_src, os.path.join(proj_dir, "src", "core", "cartoon_kit.js"))
        shutil.copyfile(kit_src, os.path.join(proj_dir, "src", "cartoon_kit.js"))

    inject_cartoon_kit_into_html(proj_dir)
    clear_banners_in_json(os.path.join(proj_dir, "raw_script_input.json"))
    split_scenes_into_micro_beats(os.path.join(proj_dir, "scenes_timeline.json"))

    style_md = os.path.join(skill_dir, "styles", "tall-tale", "STYLE.md")
    if os.path.exists(style_md):
        with open(style_md, "w", encoding="utf-8") as f:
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
                if fn == "shots.js":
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
