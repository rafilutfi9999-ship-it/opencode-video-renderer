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
    "edukasi indonesia",
    "animasi edukasi",
    "fakta unik",
    "sains populer",
    "psikologi sehari hari",
    "fakta tubuh manusia",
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


def ensure_utf8_html(proj_dir: Path):
    """Pastikan semua file HTML proyek memiliki meta charset utf-8 agar simbol bullet (•) tidak rusak."""
    for rel in ("index.html", "src/index.html", "web/index.html", "public/index.html"):
        html_file = proj_dir / rel
        if not html_file.exists():
            continue
        content = html_file.read_text(encoding="utf-8", errors="ignore")
        if "charset" in content.lower():
            continue
        if "<head>" in content.lower():
            content = re.sub(
                r"(<head>)",
                r'\1\n  <meta charset="utf-8">',
                content,
                count=1,
                flags=re.IGNORECASE,
            )
        elif "<html" in content.lower():
            content = re.sub(
                r"(<html[^>]*>)",
                r'\1\n<head><meta charset="utf-8"></head>',
                content,
                count=1,
                flags=re.IGNORECASE,
            )
        else:
            content = '<meta charset="utf-8">\n' + content
        html_file.write_text(content, encoding="utf-8")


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
            "diagram_type": tl.get("diagram_type", "auto"),
            "diagram_data": tl.get("diagram_data", {}),
            "step_badge": tl.get("step_badge", ""),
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

    ensure_utf8_html(proj_dir)
    lock_script_timings(proj_dir)

    prompt = f"""Baca {skill_dir}/SKILL.md, {proj_dir}/VISUAL_DIRECTOR_NOTE.md, {proj_dir}/scenes_timeline.json, {proj_dir}/script.json, {proj_dir}/src/core/kit.js, {proj_dir}/src/core/cartoon_kit.js, dan {proj_dir}/tools/mix.py.

KERJAKAN 4 ATURAN WAJIB INI UNTUK MENGHASILKAN VIDEO EDUTAINMENT 2D CHIBI BERKUALITAS TINGGI (GAYA DIAGRAM PROSEDURAL + KARTUN EKSPRESIF):

1. SINKRONISASI SCRIPT & SUBTITLE ({proj_dir}/script.json):
  - HAPUS total sisa cerita contoh bawaan jika masih ada!
  - Gunakan 100% shot bahasa Indonesia dari {proj_dir}/scenes_timeline.json (jumlah shot wajib sama persis dengan jumlah elemen di scenes_timeline.json).
  - Salin persis nilai 'index', 'start', 'end', 'duration', 'total_duration', 'backdrop_theme', 'actor_role', 'active_speaker', 'focus_actor', 'enter_from', 'npc_costume', 'npc_expression', 'npc_pose', 'held_item', 'camera_angle', 'expression', 'pose', 'visual_effect', 'prop_type', 'prop_text', 'diagram_type', 'diagram_data', 'step_badge', 'words', dan 'narration' dari scenes_timeline.json.

2. RAKIT VISUAL 2D CHIBI + DIAGRAM VEKTOR KUSTOM ({proj_dir}/src/shots.js):
  - DILARANG KERAS mengimpor `paper_kit.js`, kartu kertas krem (`#F3EAD8` / `#FAF7F0`), selotip washi, ikon lingkaran, atau pil teks hitam!
  - DILARANG menulis `import ... from './core/cartoon_kit.js'` (karena `cartoon_kit.js` dimuat via tag `<script>` di `index.html`). Ambil fungsi global dari `window`:
    `const {{ drawCartoonBackdrop, drawChibiCharacter, drawRubberStamp, drawNameplate, drawIdeaBulb, drawQuestionMarks, drawSpotlightStat, drawPadlock, drawGridWall, drawAnimatedCounter, drawSplitScreen, drawThoughtCloud, drawProgressBar, getWordTriggerProgress, drawSparkle, drawTornPaperSubtitle }} = window;`
  - Tambahkan helper vektor kustom di bagian atas `src/shots.js` (dengan warna outline `#3a2750` lineWidth `4`, font `"DejaVu Sans", sans-serif`, dan easing deterministik `eo(t)=1-Math.pow(1-t,3)` serta `pop(p,a,d=0.14)` tanpa `Math.random()`):
    * `drawPillChip(ctx, text, x, y, {{ bg='#ffd166', fg='#3a2750', size=30, scale=1, rot=0 }})`: lencana kapsul bulat ber-outline `#3a2750` untuk judul diagram, label tahapan (`1 • 0,1 DETIK`), atau perbandingan.
    * `drawAnatomyCrossSection(ctx, x, y, scale, pulsePhase, showBrain, showHeart, label)`: siluet tubuh Chibi transparan biru muda (`rgba(154,216,255,0.32)`, stroke `#3a2750`) dengan otak merah muda berdenyut dan jantung merah berdetak serta garis sinyal cahaya menyala di antara keduanya.
    * `drawComparisonBars(ctx, x, y, items, progress)`: panel perbandingan 2–3 baris bar horizontal dengan label kapsul di atas tiap bar (misal `FOKUS LOGIS` vs `ALARM OTAK`) yang terisi halus sesuai `progress`.
    * `drawEcgMonitor(ctx, x, y, w, h, t, speedMode, badgeText)`: layar monitor gelap (`#1b2336`, border `#3a2750`) dengan gelombang detak jantung hijau neon (`#2ee59d`) yang bergerak kontinu, ditambah ikon jantung berdetak di atasnya dan kapsul status di bawahnya.
    * `drawSplitVsDiagram(ctx, leftLabel, rightLabel, bottomLabel, progress)`: 2 kartu berdampingan di `x=330` dan `x=750` (WAJIB dalam batas aman `x: 150..930` agar tidak terpotong tepi layar!) dengan 2 panah berwarna mengarah ke ikon lonceng/hasil di tengah bawah (`x=540`).
    * `drawFlowNodes(ctx, nodes, progress)`: diagram alur 2–3 node kapsul berpanah horizontal/vertikal (semua posisi `x` dikunci di rentang `180..900` agar 100% terbaca penuh).
    * `drawBullseyeTarget(ctx, x, y, r, centerText, badgeText, progress)`: lingkaran target merah-putih konsentris dengan panah/pin menancap di tengah.

  - TATA LETAK 4 ZONA AMAN (KANVAS `1080 x 1920`) — WAJIB DIPATUHI DI SETIAP ADEGAN AGAR TIDAK ADA ELEMEN BERTUMPUK:
    * **Zona 1 — Pill Tahapan Atas (`y: 135`)**: Jika `scene.step_badge` ada atau narasi berisi urutan waktu/angka tahapan, gambar 1 `drawPillChip` di `(540, 135)`.
    * **Zona 2 — Visual Metafora / Diagram Utama (`y: 260..760`)**: Pilih **SATU** visual utama saja per adegan sesuai isi `narration` / `diagram_type` / `prop_type` (DILARANG menumpuk 2 diagram atau properti sekaligus!):
      - Adegan anatomi / reaksi tubuh / otak / jantung -> `drawAnatomyCrossSection(...)`
      - Adegan detak jantung / adrenalin / kecepatan / waktu -> `drawEcgMonitor(...)`
      - Adegan perbandingan 2 hal / mitos vs fakta / ancaman fisik vs sosial -> `drawSplitVsDiagram(...)`
      - Adegan persentase / perbandingan kapasitas / rasio -> `drawComparisonBars(...)` atau `drawAnimatedCounter(...)`
      - Adegan tahapan sebab-akibat / pilihan respon -> `drawFlowNodes(...)`
      - Adegan salah sasaran / fokus / inti masalah -> `drawBullseyeTarget(...)`
      - Adegan yang menyebut `prop_type` spesifik (`stamp`, `nameplate`, `idea_bulb`, `question`, `stat`, `padlock`) -> panggil helper `cartoon_kit.js` yang sesuai di zona tengah-atas (`y: 440`), dan biarkan beberapa adegan murni fokus ke ekspresi karakter (`prop_type === 'none'`).
    * **Zona 3 — Panggung Karakter Chibi (`y: 840..1240`)**:
      - Jika adegan menampilkan diagram besar (`drawAnatomyCrossSection`, `drawSplitVsDiagram`, `drawEcgMonitor`), posisikan Chibi lebih ringkas di bawah diagram (`x: 540, y: 1130, scale: 0.92`) atau di pojok bawah (`x: 240, y: 1150, scale: 0.85`) agar diagram terbaca lega.
      - Jika adegan fokus cerita karakter, gunakan posisi penuh (`x: 540, y: 1080, scale: 1.15`) dengan variasi `cameraAngle`, `focusActor`, `enterFrom`, `expression`, `pose`, dan `heldItem`.
    * **Zona 4 — Subtitle & Progress Bar (`y: 1450..1920`)**:
      - `drawTornPaperSubtitle(ctx, scene.words, t, W, 1480);`
      - `drawProgressBar(ctx, t, state?.totalDuration || scene.total_duration || 35, W, H);`

3. AUDIO NARRATION ({proj_dir}/tools/mix.py):
  - Pastikan `mix.py` memakai `{proj_dir}/voice.mp3` sebagai audio narasi utama.

4. VALIDASI:
  - Jalankan `cd {proj_dir} && node tools/capture.mjs check` sampai menghasilkan `CHECK OK` tanpa error."""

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
                ensure_utf8_html(proj_dir)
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
                    + "\n\n#Shorts #AnimasiIndonesia #Edukasi #FaktaUnik #CeritaSiChibi"
                )
    except Exception:
        pass

    if not title:
        title = f"Cerita Si Chibi #{video_id}"
    if "#shorts" not in title.lower():
        title = f"{title[:88].strip()} #Shorts"
    if not description:
        description = f"{title}\n\n#Shorts #AnimasiIndonesia #Edukasi #FaktaUnik #CeritaSiChibi"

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
