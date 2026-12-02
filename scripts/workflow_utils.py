import json
import os
import re
import subprocess
import sys
import time
import urllib.request
from pathlib import Path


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

    # Bersihkan field banner ("ADEGAN 1", "ADEGAN 2", dst.) agar tidak dirender ke layar
    try:
        data = json.loads(raw)
        if isinstance(data, dict) and isinstance(data.get("scenes"), list):
            for sc in data["scenes"]:
                if isinstance(sc, dict):
                    sc["banner"] = ""
            raw = json.dumps(data, ensure_ascii=False, indent=2)
    except Exception:
        pass

    Path(out_path).write_text(raw, encoding="utf-8")
    print(f"Naskah & storyboard berhasil dinormalisasi ({len(raw)} karakter).")


def lock_script_timings(proj_dir: Path):
    """Mengunci durasi dan narasi di script.json agar 100% identik dengan audio RVC."""
    tl_path = proj_dir / "scenes_timeline.json"
    sc_path = proj_dir / "script.json"
    if not tl_path.exists() or not sc_path.exists():
        return

    timeline = json.loads(tl_path.read_text(encoding="utf-8"))
    script_data = json.loads(sc_path.read_text(encoding="utf-8"))

    target_list = None
    if isinstance(script_data, list):
        target_list = script_data
    elif isinstance(script_data, dict):
        for key in ("shots", "scenes", "segments", "items"):
            if isinstance(script_data.get(key), list):
                target_list = script_data[key]
                break

    if not target_list or len(target_list) != len(timeline):
        return

    for shot, tl in zip(target_list, timeline):
        if not isinstance(shot, dict):
            continue
        shot["start"] = tl["start"]
        shot["end"] = tl["end"]
        if "duration" in shot or "dur" not in shot:
            shot["duration"] = tl["duration"]
        if "dur" in shot:
            shot["dur"] = tl["duration"]
        if "banner" in shot:
            shot["banner"] = ""
        for t_key in ("narration", "text", "voiceover", "caption"):
            if t_key in shot and isinstance(shot[t_key], str):
                shot[t_key] = tl["narration"]

    sc_path.write_text(json.dumps(script_data, ensure_ascii=False, indent=2), encoding="utf-8")
    print("Timing & narasi script.json berhasil dikunci 1:1 dengan audio RVC.")


def run_opencode():
    style_name = os.environ.get("STYLE_NAME", "paper-atlas")
    video_id = os.environ["VIDEO_ID"]
    skill_dir = Path.home() / ".config" / "opencode" / "skills" / "faceless-shorts"
    proj_dir = Path.home() / "faceless-shorts" / f"short_{video_id}"

    prompt = f"""Baca {skill_dir}/SKILL.md, {skill_dir}/styles/{style_name}/STYLE.md, serta contoh referensi asli di {skill_dir}/styles/{style_name}/example/src/shots.js secara lengkap. Baca juga {proj_dir}/scenes_timeline.json, {proj_dir}/raw_script_input.json, {proj_dir}/script.json, {proj_dir}/src/core/kit.js, {proj_dir}/src/core/board.js, {proj_dir}/src/core/paper_kit.js, dan {proj_dir}/tools/mix.py.

KERJAKAN 4 ATURAN WAJIB INI AGAR ANIMASI HIDUP, BERSIH, & KONSISTEN:
1. SINKRONISASI SCRIPT & SUBTITLE ({proj_dir}/script.json): Pastikan jumlah shot persis sama dengan jumlah adegan di {proj_dir}/scenes_timeline.json. Gunakan persis nilai 'start', 'end', 'duration', dan teks bersih bahasa Indonesia dari field 'narration' di scenes_timeline.json. DILARANG memasukkan nomor urut (scene_no / ADEGAN 1) atau metadata ke dalam teks maupun captions.
2. RAKIT VISUAL PAPER-ATLAS MENGGUNAKAN ENGINE RESMI ({proj_dir}/src/shots.js):
  - Impor `* as pkit from './core/paper_kit.js'`. Engine ini HANYA mengekspor `pkit.renderPaperScene(ctx, t, dur, opts)` dan `pkit.drawPaperIcon(ctx, name, cx, cy, size, accent, p)`. JANGAN memanggil fungsi lain dari `pkit` yang tidak ada di `paper_kit.js`.
  - DILARANG MENGGAMBAR PITA JUDUL ATAS / LABEL "ADEGAN 1", "ADEGAN 2", dst.: Biarkan area atas kanvas (y: 80-260) bersih tanpa banner judul adegan.
  - LATAR KERTAS HANGAT PENUH (ANTI LAYAR HITAM POLOS): Gambar latar kertas hangat berlapis (#F3EAD8 dengan garis grid tipis rgba(130,105,75,0.14) atau bingkai kertas berbayang) di setiap adegan.
  - RENDER KARTU UTAMA & PROPERTI CERITA: Di setiap shot, panggil `pkit.renderPaperScene(ctx, t, dur, sceneOpts)` dengan meneruskan persis properti dari `scenes_timeline.json` & `raw_script_input.json` (`layout`, `storyboard`, `icon`, `icon2`, `label`, `label2`, `value`, `percent`). Kamu juga boleh menambahkan lencana ikon pendukung lewat `pkit.drawPaperIcon(...)` di sisi kiri/kanan atas kartu utama (y: 340-430) untuk memperkaya cerita.
  - KONSISTENSI & ZONA AMAN: Jaga area bawah (y > 1360) tetap bersih untuk subtitle, dan bebas `Math.random()`.
3. AUDIO RVC ({proj_dir}/tools/mix.py): Pastikan mix.py memakai {proj_dir}/voiceover_rvc.mp3 sebagai audio narasi utama.
4. VALIDASI: Jalankan 'cd {proj_dir} && node tools/capture.mjs check' sampai menghasilkan 'CHECK OK' tanpa error."""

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


def notify_webhook(tg_response_path: str):
    webhook_url = os.environ.get("N8N_UPLOAD_WEBHOOK", "").strip()
    if not webhook_url:
        return

    resp = json.loads(Path(tg_response_path).read_text(encoding="utf-8"))
    vid = resp.get("result", {}).get("video") or resp.get("result", {}).get("document") or {}
    fid = vid.get("file_id")
    if not fid:
        print("PERINGATAN: file_id Telegram tidak ditemukan.")
        return

    clean_file = Path("/tmp/clean_script.json")
    script_payload = (
        clean_file.read_text(encoding="utf-8")
        if clean_file.exists()
        else os.environ.get("SCRIPT_TEXT", "")
    )

    data = json.dumps(
        {
            "video_id": os.environ["VIDEO_ID"],
            "file_id": fid,
            "script": script_payload,
        }
    ).encode("utf-8")

    for attempt in range(1, 4):
        try:
            req = urllib.request.Request(
                webhook_url,
                data=data,
                headers={
                    "Content-Type": "application/json",
                    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
                },
            )
            with urllib.request.urlopen(req, timeout=20) as res:
                print("Webhook sukses terkirim:", res.status)
                return
        except Exception as exc:
            print(f"Percobaan {attempt} gagal ({exc}), menunggu 15 detik...")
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
