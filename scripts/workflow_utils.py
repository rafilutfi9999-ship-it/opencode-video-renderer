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

    prompt = (
        f"Baca {skill_dir}/SKILL.md, {skill_dir}/styles/{style_name}/STYLE.md
