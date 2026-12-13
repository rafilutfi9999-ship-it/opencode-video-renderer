import json
import os
import re
import subprocess
import sys
import time
import urllib.request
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
    """Pastikan semua file HTML proyek memiliki meta charset utf-8 agar simbol tidak rusak."""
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


def build_default_headline(narration: str) -> str:
    words = re.sub(r"[^\w\s\"']", "", narration).split()
    short = " ".join(words[:5]).upper()
    return short if short else "CERITA SI CHIBI"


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
                    sc["top_badge"] = ""
                    sc["step_badge"] = ""
                    sc["prop_type"] = "none"
                    sc["prop_text"] = ""
                    sc["diagram_type"] = "none"
                    sc["diagram_data"] = {}
                    sc["layout"] = "CARTOON_SCENE"
                    if not str(sc.get("bottom_headline") or "").strip():
                        sc["bottom_headline"] = build_default_headline(str(sc.get("narration") or ""))
                    sc["bottom_headline"] = str(sc["bottom_headline"]).strip().upper()
                    sc["highlight_word"] = str(sc.get("highlight_word") or "").strip().upper()
                    sc["speech_bubble"] = str(sc.get("speech_bubble") or "").strip()
                    sc["speech_speaker"] = str(sc.get("speech_speaker") or "none").strip()
                    sc["comic_sfx"] = str(sc.get("comic_sfx") or "").strip().upper()
            raw = json.dumps(data, ensure_ascii=False, indent=2)

    Path(out_path).write_text(raw, encoding="utf-8")
    print(f"Naskah & storyboard valid dan berhasil dinormalisasi ({len(raw)} karakter).")


def lock_script_timings(proj_dir: Path):
    tl_path = proj_dir / "scenes_timeline.json"
    sc_path = proj_dir / "script.json"
    clean_path = Path("/tmp/clean_script.json")
    if not tl_path.exists():
        return

    timeline = json.loads(tl_path.read_text(encoding="utf-8"))
    if not timeline:
        return

    clean_scenes = []
    if clean_path.exists():
        try:
            parsed_clean = json.loads(clean_path.read_text(encoding="utf-8"))
            if isinstance(parsed_clean, dict) and isinstance(parsed_clean.get("scenes"), list):
                clean_scenes = parsed_clean["scenes"]
        except Exception:
            clean_scenes = []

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
    for idx, tl in enumerate(timeline):
        src_sc = clean_scenes[idx] if idx < len(clean_scenes) and isinstance(clean_scenes[idx], dict) else {}
        narration = tl["narration"]
        bottom_headline = (
            str(tl.get("bottom_headline") or src_sc.get("bottom_headline") or build_default_headline(narration))
            .strip()
            .upper()
        )
        highlight_word = (
            str(tl.get("highlight_word") or src_sc.get("highlight_word") or "")
            .strip()
            .upper()
        )
        shots_payload.append({
            "id": f"shot_{tl['index'] + 1}",
            "index": tl["index"],
            "stage": tl.get("stage") or src_sc.get("stage", ""),
            "is_stage_change": tl.get("is_stage_change", False),
            "start": tl["start"],
            "end": tl["end"],
            "duration": tl["duration"],
            "dur": tl["duration"],
            "total_duration": total_duration,
            "narration": narration,
            "text": narration,
            "voiceover": narration,
            "caption": bottom_headline,
            "bottom_headline": bottom_headline,
            "highlight_word": highlight_word,
            "speech_bubble": str(tl.get("speech_bubble") or src_sc.get("speech_bubble") or "").strip(),
            "speech_speaker": str(tl.get("speech_speaker") or src_sc.get("speech_speaker") or "none").strip(),
            "comic_sfx": str(tl.get("comic_sfx") or src_sc.get("comic_sfx") or "").strip().upper(),
            "words": tl.get("words", []),
            "layout": "CARTOON_SCENE",
            "mood": tl.get("mood") or src_sc.get("mood", "curious"),
            "bg_style": tl.get("bg_style") or src_sc.get("bg_style", "cream_warm"),
            "bg_accent": tl.get("bg_accent") or src_sc.get("bg_accent", "none"),
            "backdrop_theme": tl.get("backdrop_theme") or src_sc.get("backdrop_theme", "office_room"),
            "top_badge": "",
            "step_badge": "",
            "visual_plan": tl.get("visual_plan") or src_sc.get("visual_plan", ""),
            "actor_role": tl.get("actor_role") or src_sc.get("actor_role", "main"),
            "active_speaker": tl.get("active_speaker") or src_sc.get("active_speaker", "main"),
            "focus_actor": tl.get("focus_actor") or src_sc.get("focus_actor", "auto"),
            "enter_from": tl.get("enter_from") or src_sc.get("enter_from", "none"),
            "npc_costume": tl.get("npc_costume") or src_sc.get("npc_costume", "teman"),
            "npc_expression": tl.get("npc_expression") or src_sc.get("npc_expression", "happy"),
            "npc_pose": tl.get("npc_pose") or src_sc.get("npc_pose", "idle"),
            "held_item": tl.get("held_item") or src_sc.get("held_item", "none"),
            "camera_angle": tl.get("camera_angle") or src_sc.get("camera_angle", "medium_shot"),
            "expression": tl.get("expression") or src_sc.get("expression", "happy"),
            "pose": tl.get("pose") or src_sc.get("pose", "idle"),
            "visual_effect": tl.get("visual_effect") or src_sc.get("visual_effect", "none"),
            "prop_type": "none",
            "prop_text": "",
            "diagram_type": "none",
            "diagram_data": {},
            "sfx_cue": tl.get("sfx_cue") or src_sc.get("sfx_cue", "none"),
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

    print(f"script.json & raw_script_input.json berhasil ditimpa penuh dengan {len(shots_payload)} shot + gaya storyboard komik Chibi.")


VISUAL_STYLE_SPEC = """
STANDAR VISUAL WAJIB "CERITA SI CHIBI" (GAYA STORYBOARD KOMIK 2D VEKTOR BERSIH):
1. DILARANG KERAS memakai `drawTornPaperSubtitle`, `drawCartoonBackdrop`, `paper_kit.js`, widget diagram/grafik UI (ECG, flowchart, bar chart, bullseye, gembok melayang), atau kapsul label di bagian atas layar (`top_badge` / `step_badge`)!
2. DILARANG menulis `import ... from './core/cartoon_kit.js'` (karena `cartoon_kit.js` dimuat via tag `<script>` di `index.html`). Jika memakai helper global `window`, hanya boleh `drawChibiCharacter`, `drawProgressBar`, `drawSparkle` — dan untuk adegan `close_up` atau objek cerita spesifik wajib menggambar vektor kustom bersih sesuai `scene.visual_plan`.
3. DESAIN KARAKTER MASKOT WAJIB KONSISTEN DI SEMUA ADEGAN:
   - **Si Chibi (`main`)**: Kepala besar bundar chibi, kulit `#ffd9b8`, garis tepi `#2b213a` (`lineWidth = 5`), topi fedora abu-abu gelap (`#474b59`) dengan pita `#2b213a`, kumis hitam melengkung tebal, jas hitam/abu gelap (`#323542`), kemeja putih, dasi merah (`#e63946`), mata putih bulat besar dengan pupil hitam ekspresif.
   - **Bimo (`npc`)**: Kepala chibi seukuran Si Chibi, rambut hitam rapi berponi belah samping (`#231f2e`), mata sayu khas (kelopak atas turun setengah menutup mata), jas/kemeja warna teal (`#247b7b`), dasi gelap.
4. SKALA KAMERA & AKTING DINAMIS (SESUAI `scene.camera_angle` & `scene.visual_plan`):
   - Jika `camera_angle === "close_up"`: Gambar wajah & bahu karakter sangat besar memenuhi 65–80% tinggi kanvas (`y: 300..1580`) agar ekspresi mata melotot, keringat dingin, atau pasrah terlihat dramatis seperti panel komik.
   - Jika `camera_angle === "medium_shot"` atau `"wide_shot"`: Gambar interaksi fisik nyata sesuai `scene.visual_plan` (misal tangan Bimo menepuk bahu Chibi, Chibi memegang dompet terbuka dengan uang kertas berterbangan, layar HP raksasa di samping karakter, atau 3–4 karakter berdiri berjejer).
5. LATAR BELAKANG MINIMALIS & BERSIH (ANTI-RAMAI):
   - Gambar dinding/langit pastel sesuai `scene.bg_style`:
     * `dark_dramatic`: latar ungu gelap `#2d2244` dengan sorotan lampu kerucut hangat dari atas.
     * `cream_warm`: krem hangat `#f7f1e3`.
     * `pastel_sky`: biru langit lembut `#dff1ff`.
     * `pastel_peach`: persik lembut `#fde8dc`.
     * `pastel_mint`: hijau mint lembut `#e0f5ec`.
     * `pastel_lavender`: ungu muda lembut `#ece6fa`.
     * `night_bedroom`: biru malam `#1e243b` (hanya jika latar kamar tidur).
   - Tambahkan lantai kayu hangat (`#9e6b43`, garis tepi `#2b213a`) di bagian bawah (`y: 1560..1920`).
   - Tambahkan MAKSIMAL 1 elemen aksen latar sederhana sesuai `scene.bg_accent` (`window`: 1 jendela biru muda di dinding; `clock`: 1 jam dinding bulat putih; `spotlight`: sorotan cahaya kerucut; `party_flags`: bendera segitiga warna-warni di atas; `none`: polos bersih).
6. BALON DIALOG KOMIK & EFEK SUARA KOMIK (OPSIONAL PER ADEGAN):
   - Jika `scene.speech_bubble` tidak kosong: gambar balon dialog putih bersih ber-outline `#2b213a` (`lineWidth = 4`, sudut membulat) dengan ekor segitiga menunjuk ke pembicara (`speech_speaker`), teks hitam tebal `"DejaVu Sans", sans-serif` ukuran `34px`.
   - Jika `scene.comic_sfx` tidak kosong: gambar teks komik tebal miring sedikit (misal `"DUN!"`, `"KLIK!"`, `"!"`) warna merah/kuning cerah dengan outline `#2b213a` tebal di sudut atas karakter.
7. KARTU HEADLINE PUNCHLINE BAWAH (PENGGANTI SUBTITLE TERPOTONG):
   - Di bagian bawah layar (`x: 90, y: 1650, width: 900, height: 145`), gambar **1 kartu persegi panjang putih bersih** (`#ffffff`, sudut membulat `14px`, outline `#2b213a` `lineWidth = 5`, bayangan bawah tipis).
   - Tampilkan teks `scene.bottom_headline` (kalimat utuh 3–6 kata, JANGAN memotong kalimat naskah panjang!) rata tengah di dalam kartu tersebut dengan font bold `38px "DejaVu Sans", sans-serif`:
     * Warnai kata/frasa yang cocok dengan `scene.highlight_word` menggunakan **merah terang (`#d9383a`)**, sedangkan kata lainnya berwarna **gelap (`#1f1c2e`)**.
   - Sisakan garis progress tipis `5px` di tepi paling bawah (`y: 1915`).
8. Gunakan animasi halus berbasis waktu `t` (`Math.sin(t * ...)`) tanpa `Math.random()`.
"""


def generate_shots_direct_gemini(proj_dir: Path, api_key: str) -> bool:
    """Fallback langsung ke Google Gemini API jika semua model OpenCode gagal."""
    shots_file = proj_dir / "src" / "shots.js"
    script_file = proj_dir / "script.json"
    if not shots_file.exists() or not script_file.exists():
        return False

    existing_shots = shots_file.read_text(encoding="utf-8", errors="ignore")
    script_json = script_file.read_text(encoding="utf-8", errors="ignore")

    direct_prompt = f"""Kamu adalah engineer Canvas 2D JavaScript senior untuk animasi komik edukasi Chibi 2D (`1080x1920`).
Tugasmu menulis ulang seluruh isi file `src/shots.js` di bawah ini agar sesuai dengan JSON `script.json` baru.

ATURAN TEKNIS:
1. Pertahankan persis signature fungsi/global yang dipanggil oleh engine dari file `src/shots.js` lama di bawah ini agar `node tools/capture.mjs check` lulus 100%.
2. Ikuti seluruh standar visual berikut secara presisi untuk setiap adegan di `script.json`:
{VISUAL_STYLE_SPEC}
3. KELUARKAN HANYA KODE JAVASCRIPT LENGKAP UNTUK `src/shots.js` (tanpa penjelasan, tanpa blok markdown ```javascript).

--- CONTOH STRUKTUR `src/shots.js` LAMA (PERTAHANKAN SIGNATURE FUNGSI UTAMANYA) ---
{existing_shots[:4500]}

--- DATA `script.json` BARU YANG HARUS DIRENDER ---
{script_json}
"""

    for model_name in ("gemini-2.5-flash", "gemini-2.5-pro"):
        print(f"=== Mencoba fallback langsung ke Google Gemini API ({model_name}) ===")
        url = f"[https://generativelanguage.googleapis.com/v1beta/models/](https://generativelanguage.googleapis.com/v1beta/models/){model_name}:generateContent?key={api_key}"
        payload = json.dumps({
            "contents": [{"parts": [{"text": direct_prompt}]}],
            "generationConfig": {"temperature": 0.35, "maxOutputTokens": 16384},
        }).encode("utf-8")
        req = urllib.request.Request(url, data=payload, headers={"Content-Type": "application/json"}, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=90) as resp:
                body = json.loads(resp.read().decode("utf-8"))
            code_text = body["candidates"][0]["content"]["parts"][0]["text"].strip()
            code_text = re.sub(r"^```(?:javascript|js)?\s*|\s*```$", "", code_text, flags=re.IGNORECASE).strip()
            if len(code_text) > 500:
                shots_file.write_text(code_text, encoding="utf-8")
                chk = subprocess.run(
                    ["xvfb-run", "-a", "node", "tools/capture.mjs", "check"],
                    cwd=str(proj_dir),
                )
                if chk.returncode == 0:
                    print(f"SUKSES fallback langsung via {model_name}!")
                    return True
                print(f"Hasil {model_name} belum lolos capture.mjs check.")
        except Exception as exc:
            print(f"Fallback {model_name} gagal: {exc}")
    return False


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

    gemini_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if gemini_key:
        os.environ["GOOGLE_GENERATIVE_AI_API_KEY"] = gemini_key

    prompt = f"""Baca {skill_dir}/SKILL.md, {proj_dir}/scenes_timeline.json, {proj_dir}/script.json, {proj_dir}/src/core/kit.js, {proj_dir}/src/core/cartoon_kit.js, dan {proj_dir}/tools/mix.py.

KERJAKAN 4 ATURAN WAJIB INI AGAR VISUAL VIDEO 100% SESUAI STORYBOARD KOMIK CHIBI:

1. SINKRONISASI SCRIPT ({proj_dir}/script.json):
  - HAPUS total sisa cerita contoh bawaan jika masih ada!
  - Gunakan 100% shot bahasa Indonesia dari {proj_dir}/scenes_timeline.json (jumlah shot wajib sama persis dengan jumlah elemen di scenes_timeline.json).

2. RAKIT VISUAL 2D CHIBI GAYA STORYBOARD KOMIK ({proj_dir}/src/shots.js):
{VISUAL_STYLE_SPEC}

3. AUDIO NARRATION ({proj_dir}/tools/mix.py):
  - Pastikan `mix.py` memakai `{proj_dir}/voice.mp3` sebagai audio narasi utama.

4. VALIDASI:
  - Jalankan `cd {proj_dir} && node tools/capture.mjs check` sampai menghasilkan `CHECK OK` tanpa error."""

    models = []
    if gemini_key:
        models.extend(["google/gemini-2.5-flash", "google/gemini-2.5-pro"])
    models.append("opencode/big-pickle")

    try:
        out = subprocess.check_output(["opencode", "models"], text=True, stderr=subprocess.DEVNULL)
        for line in out.splitlines():
            m = line.strip()
            if m.startswith("opencode/") and m not in models and "glm-5.3" not in m:
                models.append(m)
                if len(models) >= 4:
                    break
    except Exception:
        pass

    for model in models:
        print(f"=== Mencoba model OpenCode: {model} ===")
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
            print(f"Kode hasil {model} belum lolos capture.mjs check, lanjut ke model berikutnya...")
        else:
            print(f"Model {model} gagal (kemungkinan server error), lanjut ke model berikutnya...")
            time.sleep(3)

    if gemini_key and generate_shots_direct_gemini(proj_dir, gemini_key):
        ensure_utf8_html(proj_dir)
        lock_script_timings(proj_dir)
        return

    print("ERROR: Semua model OpenCode & Gemini fallback gagal menghasilkan kode valid.")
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
