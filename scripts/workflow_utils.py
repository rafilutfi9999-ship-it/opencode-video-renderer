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
    Path(out_path).write_text(raw, encoding="utf-8")
    print(f"Naskah & storyboard berhasil dinormalisasi ({len(raw)} karakter).")


def run_opencode():
    style_name = os.environ.get("STYLE_NAME", "paper-atlas")
    video_id = os.environ["VIDEO_ID"]
    skill_dir = Path.home() / ".config" / "opencode" / "skills" / "faceless-shorts"
    proj_dir = Path.home() / "faceless-shorts" / f"short_{video_id}"

    prompt = (
        f"Baca {skill_dir}/SKILL.md, {skill_dir}/styles/{style_name}/STYLE.md, serta contoh referensi asli di "
        f"{skill_dir}/styles/{style_name}/example/src/shots.js secara lengkap. Baca juga "
        f"{proj_dir}/scenes_timeline.json, {proj_dir}/raw_script_input.json, {proj_dir}/script.json, "
        f"{proj_dir}/src/core/kit.js, {proj_dir}/src/core/board.js, {proj_dir}/src/core/paper_kit.js, dan {proj_dir}/tools/mix.py.\n\n"
        "KERJAKAN 4 ATURAN WAJIB INI:\n"
        f"1. BERSIHKAN SUBTITLE ({proj_dir}/script.json): Gunakan HANYA teks bersih bahasa Indonesia dari field 'narration' "
        f"di {proj_dir}/scenes_timeline.json. DILARANG memasukkan nomor urut atau metadata ke dalam teks maupun captions.\n"
        f"2. EKSEKUSI STORYBOARD DENGAN PAPER_KIT ({proj_dir}/src/shots.js):\n"
        f"   - Impor * as pkit from './core/paper_kit.js' di {proj_dir}/src/shots.js.\n"
        "   - DILARANG KERAS menggambar bentuk mentah manual (ctx.fillRect, ctx.arc, garis pembatas tengah, atau titik berulang) di dalam shots.js.\n"
        "   - Untuk setiap adegan di scenes_timeline.json & raw_script_input.json, gambar latar kertas perkamen dan pita judul emas ('banner') "
        "memakai helper bawaan kit.js/board.js, lalu panggil pkit.renderPaperScene(ctx, t, dur, sceneOpts) dengan meneruskan seluruh objek adegan "
        "(storyboard, layout, icon, icon2, label, label2, value, dan percent) dari raw_script_input.json.\n"
        "   - Pastikan tidak ada Math.random() atau getaran kamera manual di shots.js, dan area bawah tetap bersih untuk subtitle.\n"
        f"3. AUDIO RVC ({proj_dir}/tools/mix.py): Pastikan mix.py memakai {proj_dir}/voiceover_rvc.mp3 sebagai audio narasi utama.\n"
        f"4. VALIDASI: Jalankan 'cd {proj_dir} && node tools/capture.mjs check' sampai menghasilkan 'CHECK OK' tanpa error."
    )

    models = ["opencode/glm-5.3-flash-free"]
    try:
        out = subprocess.check_output(["opencode", "models"], text=True, stderr=subprocess.DEVNULL)
        for line in out.splitlines():
            m = line.strip()
            if m.startswith("opencode/") and m != "opencode/glm-5.3-flash-free":
                models.append(m)
                if len(models) >= 4:
                    break
    except Exception:
        pass

    for model in models:
        print(f"=== Mencoba model: {model} ===")
        for attempt in (1, 2):
            res = subprocess.run(["xvfb-run", "-a", "opencode", "run", "--model", model, prompt])
            if res.returncode == 0:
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
