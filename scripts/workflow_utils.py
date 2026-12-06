import json
import os
import re
import subprocess
import sys
import time
from pathlib import Path

CORE_CHANNEL_TAGS = [
    "shorts",
    "youtube shorts",
    "animasi indonesia",
    "kartun 2d",
    "animasi chibi",
    "cerita si chibi",
    "cerita pendek",
    "pov indonesia",
    "cerita pov",
    "drama sehari hari",
    "kisah relatable",
    "komedi situasi",
]


def setup_opencode():
    cfg_dir = Path.home() / ".config" / "opencode"
    cfg_dir.mkdir(parents=True, exist_ok=True)
    (cfg_dir / "opencode.json").write_text(
        json.dumps(
            {"$schema": "https://opencode.ai/config.json", "permission": "allow"},
            indent=2,
        ),
        encoding="utf-8",
    )


def write_constraints():
    Path("/tmp/rvc_constraints.txt").write_text(
        "numpy==1.23.5\n"
        "torch==2.3.1\n"
        "torchaudio==2.3.1\n"
        "scipy<1.12\n"
        "numba<0.60\n",
        encoding="utf-8",
    )


def patch_fairseq():
    fairseq_dir = Path("/tmp/fairseq_dl/fairseq-0.12.2")
    pyproject = fairseq_dir / "pyproject.toml"
    if pyproject.exists():
        pyproject.unlink()

    (fairseq_dir / "setup.py").write_text(
        "from setuptools import setup, find_packages\n"
        'setup(name="fairseq", version="0.12.2", packages=find_packages())\n',
        encoding="utf-8",
    )

    pyworld_dir = (
        Path.home()
        / ".rvc-venv"
        / "lib"
        / "python3.10"
        / "site-packages"
        / "pyworld"
    )
    pyworld_dir.mkdir(parents=True, exist_ok=True)
    init_file = pyworld_dir / "__init__.py"
    if not init_file.exists():
        init_file.write_text("", encoding="utf-8")


def normalize_script(out_path: str):
    raw = os.environ.get("RAW_SCRIPT_TEXT", "").strip()
    try:
        parsed = json.loads(raw)
        if isinstance(parsed, dict) and "content" in parsed:
            raw = parsed["content"]["parts"][0]["text"].strip()
    except Exception:
        pass

    raw = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw, flags=re.IGNORECASE).strip()

    if raw.startswith("{") or raw.startswith("[") or '"scenes"' in raw:
        try:
            data = json.loads(raw)
        except Exception as exc:
            raise ValueError(
                f"ERROR: JSON Storyboard terpotong di tengah jalan ({exc})! "
                "Ubah Thinking Budget = 0 dan Maximum Number of Tokens = 8192 di node Sutradara Storyboard."
            ) from exc

        if isinstance(data, dict) and isinstance(data.get("scenes"), list):
            if len(data["scenes"]) < 6:
                raise ValueError(
                    f"ERROR: Storyboard hanya memiliki {len(data['scenes'])} adegan (minimal 6). "
                    "Pastikan naskah tidak terpotong."
                )
            for sc in data["scenes"]:
                if isinstance(sc, dict):
                    sc["banner"] = ""
                    sc["layout"] = "CARTOON_SCENE"
            raw = json.dumps(data, ensure_ascii=False, indent=2)

    Path(out_path).write_text(raw, encoding="utf-8")
    print(f"Naskah & storyboard valid dan berhasil dinormalisasi ({len(raw)} karakter).")


def lock_script_timings(proj_dir: Path):
    tl_path = proj_dir / "scenes_timeline.json"
    sc_path = proj_dir / "script.json"
    if not tl_path.exists():
        return

    timeline = json.loads(tl_path.read_text(encoding="utf-8"))
    if not timeline:
        return

    existing = None
    if sc_path.exists():
        try:
            existing = json.loads(sc_path.read_text(encoding="utf-8"))
        except Exception:
            existing = None

    total_duration = round(
        max((float(tl.get("end", 0.0)) for tl in timeline), default=35.0), 3
    )

    shots_payload = []
    for tl in timeline:
        shots_payload.append({
            "id": f"shot_{tl['index'] + 1}",
            "index": tl["index"],
            "stage": tl.get("stage", ""),
            "is_stage_change": tl.get("is_stage_change", False),
            "start": tl["start"],
            "end": tl["end"],
            "duration": tl["duration"],
            "dur": tl["duration"],
            "total_duration": total_duration,
            "narration": tl["narration"],
            "text": tl["narration"],
            "voiceover": tl["narration"],
            "caption": tl["narration"],
            "words": tl.get("words", []),
            "layout": "CARTOON_SCENE",
            "mood": tl.get("mood", "curious"),
            "backdrop_theme": tl.get("backdrop_theme", "day_city"),
            "actor_role": tl.get("actor_role", "main"),
            "active_speaker": tl.get("active_speaker", "main"),
            "focus_actor": tl.get("focus_actor", "auto"),
            "enter_from": tl.get("enter_from", "none"),
            "npc_costume": tl.get("npc_costume", "warga"),
            "npc_expression": tl.get("npc_expression", "happy"),
            "npc_pose": tl.get("npc_pose", "idle"),
            "held_item": tl.get("held_item", "none"),
            "camera_angle": tl.get("camera_angle", "medium_shot"),
            "expression": tl.get("expression", "happy"),
            "pose": tl.get("pose", "idle"),
            "visual_effect": tl.get("visual_effect", "none"),
            "prop_type": tl.get("prop_type", "none"),
            "prop_text": tl.get("prop_text", ""),
            "sfx_cue": tl.get("sfx_cue", "none"),
        })

    if isinstance(existing, dict):
        existing["totalDuration"] = total_duration
        if "scenes" in existing and "shots" not in existing:
            existing["scenes"] = shots_payload
        else:
            existing["shots"] = shots_payload
        sc_path.write_text(json.dumps(existing, ensure_ascii=False, indent=2), encoding="utf-8")
    else:
        sc_path.write_text(json.dumps(shots_payload, ensure_ascii=False, indent=2), encoding="utf-8")

    raw_in = proj_dir / "raw_script_input.json"
    raw_in.write_text(
        json.dumps({"totalDuration": total_duration, "scenes": shots_payload}, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )

    print(f"script.json & raw_script_input.json berhasil ditimpa penuh dengan {len(shots_payload)} shot sinkron.")


def run_opencode():
    video_id = os.environ["VIDEO_ID"]
    skill_dir = Path.home() / ".config" / "opencode" / "skills" / "faceless-shorts"
    proj_dir = Path.home() / "faceless-shorts" / f"short_{video_id}"
    workspace_dir = Path(os.environ.get("GITHUB_WORKSPACE", "."))
    patch_script = workspace_dir / "scripts" / "patch_tall_tale.py"

    if patch_script.exists():
        subprocess.run(
            [sys.executable, str(patch_script), "pre", str(proj_dir), str(skill_dir)],
            check=False,
        )

    lock_script_timings(proj_dir)

    prompt = f"""Baca {skill_dir}/SKILL.md, {proj_dir}/VISUAL_DIRECTOR_NOTE.md, {proj_dir}/scenes_timeline.json, {proj_dir}/script.json, {proj_dir}/src/core/kit.js, {proj_dir}/src/core/cartoon_kit.js, dan {proj_dir}/tools/mix.py.

KERJAKAN 4 ATURAN WAJIB INI AGAR ANIMASI KARTUN 2D CHIBI HIDUP, BERSIH, & SINEMATIK:
1. SINKRONISASI SCRIPT & SUBTITLE ({proj_dir}/script.json):
  - HAPUS total sisa cerita contoh bawaan jika masih ada!
  - Gunakan 100% shot bahasa Indonesia dari {proj_dir}/scenes_timeline.json (jumlah shot wajib sama persis dengan jumlah elemen di scenes_timeline.json).
  - Salin persis nilai 'index', 'start', 'end', 'duration', 'total_duration', 'backdrop_theme', 'actor_role', 'active_speaker', 'focus_actor', 'enter_from', 'npc_costume', 'npc_expression', 'npc_pose', 'held_item', 'camera_angle', 'expression', 'pose', 'visual_effect', 'prop_type', 'prop_text', 'words', dan 'narration' dari scenes_timeline.json.
2. RAKIT VISUAL 2D CHIBI FLAT-VECTOR CARTOON ({proj_dir}/src/shots.js):
  - DILARANG KERAS mengimpor atau memakai `paper_kit.js`, kartu kertas krem (`#F3EAD8` / `#FAF7F0`), selotip washi, ikon lingkaran, atau pil teks hitam!
  - DILARANG menulis `import ... from './core/cartoon_kit.js'` (karena `cartoon_kit.js` dimuat via tag `<script>` di `index.html`). Baca langsung fungsi global dari `window`:
     `const {{ drawCartoonBackdrop, drawChibiCharacter, drawRubberStamp, drawNameplate, drawIdeaBulb, drawQuestionMarks, drawSpotlightStat, drawPadlock, drawGridWall, drawAnimatedCounter, drawSplitScreen, drawThoughtCloud, drawProgressBar, getWordTriggerProgress, drawSparkle, drawTornPaperSubtitle }} = window;`
  - Di dalam setiap fungsi `draw(ctx, W, H, t, scene, state)` pada `src/shots.js`, WAJIB jalankan urutan 4 lapis ini dengan koreografi dinamis yang bervariasi antar-adegan (JANGAN membiarkan 2 adegan berurutan memakai framing dan pose identik):
     a. Latar penuh: `drawCartoonBackdrop(ctx, W, H, t, scene.backdrop_theme || 'day_city');`
     b. Properti cerita & infografis parametrik: hitung `const progress = Math.min(1, Math.max(0, (t - scene.start) / Math.max(0.25, scene.duration * 0.45)));`
        - Gambar properti sesuai `scene.prop_type` (`stamp` -> `drawRubberStamp`, `nameplate` -> `drawNameplate`, `idea_bulb` -> `drawIdeaBulb`, `question` -> `drawQuestionMarks`, `stat` -> `drawSpotlightStat`, `padlock` -> `drawPadlock`).
        - Untuk adegan pengulangan kejadian, angka nominal naik, perbandingan situasi, atau rencana licik di dalam naskah, selipkan generator parametrik:
          * `drawGridWall(ctx, 'LABEL', 12, progress)` untuk deretan kartu/bukti beruntun,
          * `drawAnimatedCounter(ctx, startVal, endVal, 'SATUAN', 'money', progress)` untuk kenaikan angka/nominal uang,
          * `drawSplitScreen(ctx, 'ATAS', 'BAWAH', '#1E88E5', '#D32F2F', progress)` untuk perbandingan dua kondisi,
          * `drawThoughtCloud(ctx, 'RENCANA', 'bulb', 540, 440, t, progress)` untuk isi pikiran/ide tokoh.
     c. Panggung Chibi Dinamis (variasikan `x`, `y`, `scale`, `cameraAngle`, `focusActor`, dan `enterFrom` mengikuti emosi adegan agar tidak statis di satu titik):
        `drawChibiCharacter(ctx, {{ x: 540, y: 1090, scale: 1.18, sceneIndex: scene.index || 0, sceneStart: scene.start || 0, cameraAngle: scene.camera_angle || 'medium_shot', focusActor: scene.focus_actor || 'auto', enterFrom: scene.enter_from || 'none', visualEffect: scene.visual_effect || 'none', expression: scene.expression || 'happy', pose: scene.pose || 'idle', actorRole: scene.actor_role || 'main', activeSpeaker: scene.active_speaker || 'main', npcCostume: scene.npc_costume || 'warga', npcExpression: scene.npc_expression || 'happy', npcPose: scene.npc_pose || 'idle', heldItem: scene.held_item || 'none', words: scene.words || [], isSpeaking: true, t }});`
     d. Subtitle kertas sobek anti-kata yatim + garis progres durasi bawah:
        `drawTornPaperSubtitle(ctx, scene.words, t, W, 1480);`
        `drawProgressBar(ctx, t, state?.totalDuration || scene.total_duration || 35, W, H);`
  - Bebas `Math.random()` agar deterministik di setiap frame.
3. AUDIO RVC ({proj_dir}/tools/mix.py):
  - Pastikan mix.py memakai {proj_dir}/voice.mp3 atau {proj_dir}/voiceover_rvc.mp3 sebagai audio narasi utama.
4. VALIDASI:
  - Jalankan 'cd {proj_dir} && node tools/capture.mjs check' sampai menghasilkan 'CHECK OK' tanpa error."""

    models = []
    if os.environ.get("GEMINI_API_KEY", "").strip():
        models.extend(["google/gemini-2.5-pro", "google/gemini-2.5-flash"])
    models.append("opencode/glm-5.3-flash-free")

    try:
        out = subprocess.check_output(["opencode", "models"], text=True, stderr=subprocess.DEVNULL)
        for line in out.splitlines():
            m = line.strip()
            if m.startswith("opencode/") and m not in models:
                models.append(m)
                if len(models) >= 5:
                    break
    except Exception:
        pass

    for model in models:
        print(f"=== Mencoba model: {model} ===")
        for attempt in (1, 2):
            res = subprocess.run(["xvfb-run", "-a", "opencode", "run", "--model", model, prompt])
            if res.returncode == 0:
                lock_script_timings(proj_dir)
                if patch_script.exists():
                    subprocess.run(
                        [sys.executable, str(patch_script), "post", str(proj_dir)],
                        check=False,
                    )
                chk = subprocess.run(
                    ["xvfb-run", "-a", "node", "tools/capture.mjs", "check"],
                    cwd=str(proj_dir),
                )
                if chk.returncode == 0:
                    print(f"SUKSES dengan model {model}!")
                    return
                print(f"Kode hasil {model} belum lolos capture.mjs check, mencoba ulang...")
            else:
                print(f"Percobaan {attempt} dengan {model} gagal, menunggu 10 detik...")
                time.sleep(10)

    print("ERROR: Semua model OpenCode gagal menghasilkan kode valid.")
    sys.exit(1)


def build_youtube_tags(raw_tags, title: str, max_total_chars: int = 480) -> list[str]:
    candidates: list[str] = []
    if isinstance(raw_tags, list):
        candidates.extend(str(t).strip().lower() for t in raw_tags if str(t).strip())
    elif isinstance(raw_tags, str):
        candidates.extend(t.strip().lower() for t in raw_tags.split(",") if t.strip())

    clean_title_words = [
        w.lower()
        for w in re.findall(r"[A-Za-z0-9]+", re.sub(r"#\w+", "", title))
        if len(w) > 3 and w.lower() not in {"yang", "untuk", "dengan", "dari", "kalau", "shorts"}
    ]
    if len(candidates) < 2 and clean_title_words:
        candidates.append(" ".join(clean_title_words[:3]))

    candidates.extend(CORE_CHANNEL_TAGS)

    final_tags: list[str] = []
    seen = set()
    used_chars = 0

    for item in candidates:
        tag = re.sub(r"[^a-z0-9\s]", "", item).strip()
        if not tag or tag in seen:
            continue
        cost = len(tag) + (1 if final_tags else 0)
        if used_chars + cost > max_total_chars:
            break
        seen.add(tag)
        final_tags.append(tag)
        used_chars += cost

    return final_tags


def notify_webhook(tg_response_path: str):
    webhook_url = os.environ.get("N8N_UPLOAD_WEBHOOK", "").strip()
    if not webhook_url:
        return

    resp = json.loads(Path(tg_response_path).read_text(encoding="utf-8"))
    vid = resp.get("result", {}).get("video") or resp.get("result", {}).get("document") or {}
    fid = vid.get("file_id", "")

    video_id = os.environ.get("VIDEO_ID", "")
    clean_file = Path("/tmp/clean_script.json")
    script_payload = (
        clean_file.read_text(encoding="utf-8")
        if clean_file.exists()
        else os.environ.get("SCRIPT_TEXT", "")
    )

    title = ""
    description = ""
    raw_tags = None
    try:
        parsed_script = json.loads(script_payload)
        if isinstance(parsed_script, dict):
            title = str(parsed_script.get("title") or "").strip()
            description = str(parsed_script.get("description") or "").strip()
            raw_tags = parsed_script.get("tags")
            scenes = parsed_script.get("scenes") or []
            if not title and scenes and isinstance(scenes[0], dict):
                title = str(scenes[0].get("narration") or "").strip()
            if not description and scenes:
                narration_lines = [
                    str(s.get("narration") or "").strip()
                    for s in scenes[:3]
                    if isinstance(s, dict) and s.get("narration")
                ]
                description = (
                    " ".join(narration_lines).strip()
                    + "\n\n#Shorts #AnimasiIndonesia #CeritaPOV #DramaSehariHari #KartunLucu"
                )
    except Exception:
        pass

    if not title:
        title = f"Cerita Singkat POV #{video_id}"
    if "#shorts" not in title.lower():
        title = f"{title[:88].strip()} #Shorts"
    if not description:
        description = f"{title}\n\n#Shorts #AnimasiIndonesia #CeritaPOV #DramaSehariHari #KartunLucu"

    tags_list = build_youtube_tags(raw_tags, title)
    tags_json = json.dumps(tags_list, ensure_ascii=False)
    tags_csv = ", ".join(tags_list)

    video_file = Path("video_final.mp4")
    if not video_file.exists() or video_file.stat().st_size == 0:
        print("ERROR: video_final.mp4 tidak ditemukan saat mengirim ke webhook n8n.")
        return

    for attempt in range(1, 4):
        cmd = [
            "curl",
            "-sS",
            "-w",
            "\n%{http_code}",
            "-X",
            "POST",
            webhook_url,
            "-H",
            "User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
            "-F",
            f"data=@{video_file.resolve()};type=video/mp4",
            "-F",
            f"video_id={video_id}",
            "-F",
            f"file_id={fid}",
            "-F",
            f"title={title}",
            "-F",
            f"description={description}",
            "-F",
            f"tags={tags_json}",
            "-F",
            f"tags_csv={tags_csv}",
            "-F",
            f"script={script_payload}",
        ]
        res = subprocess.run(cmd, capture_output=True, text=True, timeout=120)
        lines = (res.stdout or "").strip().splitlines()
        http_code = lines[-1] if lines else "000"
        if res.returncode == 0 and http_code.startswith("2"):
            print(
                f"Webhook + video binary sukses terkirim ({http_code}) | "
                f"Title: {title} | Tags ({len(tags_list)}): {tags_csv}"
            )
            return

        print(f"Percobaan {attempt} gagal (HTTP {http_code} | {res.stderr.strip()}), menunggu 15 detik...")
        if attempt == 3:
            print("PERINGATAN: Webhook gagal setelah 3x percobaan, video sudah aman di Telegram.")
        else:
            time.sleep(15)


if __name__ == "__main__":
    cmd = sys.argv[1]
    if cmd == "setup-opencode":
        setup_opencode()
    elif cmd == "write-constraints":
        write_constraints()
    elif cmd == "patch-fairseq":
        patch_fairseq()
    elif cmd == "normalize-script":
        normalize_script(sys.argv[2])
    elif cmd == "run-opencode":
        run_opencode()
    elif cmd == "notify-webhook":
        notify_webhook(sys.argv[2])
