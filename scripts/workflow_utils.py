import base64
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.parse
import urllib.request
import zipfile
from pathlib import Path

GEMINI_HOST = "generativelanguage.googleapis.com"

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


def validate_https_url(url: str, allowed_hosts=None) -> str:
    """Tolak URL yang bukan https, berformat Markdown ([url](url)), atau host di luar daftar izin."""
    u = str(url or "").strip()
    if not u or any(ch in u for ch in "[]() \n\r\t"):
        raise ValueError(f"URL tidak valid (kosong / berformat Markdown / mengandung spasi): {u[:80]!r}")
    parsed = urllib.parse.urlparse(u)
    if parsed.scheme != "https" or not parsed.netloc:
        raise ValueError(f"URL harus https: {u[:80]!r}")
    host = (parsed.hostname or "").lower()
    if allowed_hosts and host not in allowed_hosts:
        raise ValueError(f"Host {host!r} tidak diizinkan.")
    return u


def gemini_generate_url(model_name: str) -> str:
    if not re.fullmatch(r"[A-Za-z0-9._-]+", model_name or ""):
        raise ValueError(f"Nama model Gemini tidak valid: {model_name!r}")
    return validate_https_url(
        f"https://{GEMINI_HOST}/v1beta/models/{model_name}:generateContent", {GEMINI_HOST}
    )


def gemini_post(model_name: str, payload: dict, api_key: str, timeout: int = 90) -> dict:
    """POST ke Gemini. Kunci dikirim lewat header (bukan query string) agar tidak bocor ke log."""
    req = urllib.request.Request(
        gemini_generate_url(model_name),
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json", "x-goog-api-key": api_key},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def safe_extract_zip(zip_path: str, dest_dir: str, max_members: int = 2000, max_total_bytes: int = 200 * 1024 * 1024) -> int:
    """Ekstrak ZIP dengan aman: tolak path absolut, '..', symlink, dan member yang realpath-nya keluar dari dest_dir."""
    dest = Path(dest_dir).resolve()
    dest.mkdir(parents=True, exist_ok=True)
    total = 0
    count = 0
    with zipfile.ZipFile(zip_path) as zf:
        infos = zf.infolist()
        if len(infos) > max_members:
            raise ValueError(f"ZIP berisi terlalu banyak berkas ({len(infos)}).")
        for info in infos:
            name = info.filename
            if not name or name.startswith(("/", "\\")) or re.match(r"^[A-Za-z]:", name):
                raise ValueError(f"ZIP ditolak: path absolut {name!r}")
            if ".." in Path(name.replace("\\", "/")).parts:
                raise ValueError(f"ZIP ditolak: path traversal {name!r}")
            if (info.external_attr >> 16) & 0o170000 == 0o120000:
                raise ValueError(f"ZIP ditolak: symlink {name!r}")
            target = (dest / name).resolve()
            if target != dest and dest not in target.parents:
                raise ValueError(f"ZIP ditolak: {name!r} keluar dari {dest}")
            total += info.file_size
            if total > max_total_bytes:
                raise ValueError("ZIP ditolak: ukuran terekstrak terlalu besar.")
            if info.is_dir():
                target.mkdir(parents=True, exist_ok=True)
                continue
            target.parent.mkdir(parents=True, exist_ok=True)
            with zf.open(info) as src, open(target, "wb") as out:
                shutil.copyfileobj(src, out)
            count += 1
    print(f"[safe-extract] {count} berkas diekstrak ke {dest}")
    return count


def install_skill(zip_path: str):
    """Ekstrak skill faceless-shorts dengan aman lalu salin ke ~/.config/opencode/skills/faceless-shorts."""
    tmp = Path(tempfile.mkdtemp(prefix="skill_extract_"))
    safe_extract_zip(zip_path, str(tmp))
    md = next(iter(sorted(tmp.rglob("SKILL.md"))), None)
    if md is None:
        raise FileNotFoundError("SKILL.md tidak ditemukan di dalam ZIP skill.")
    dest = Path.home() / ".config" / "opencode" / "skills" / "faceless-shorts"
    dest.mkdir(parents=True, exist_ok=True)
    shutil.copytree(md.parent, dest, dirs_exist_ok=True)
    for pattern in ("scripts/*.sh", "scripts/py"):
        for f in dest.glob(pattern):
            try:
                f.chmod(f.stat().st_mode | 0o111)
            except OSError:
                pass
    print(f"[install-skill] skill terpasang di {dest}")


def check_telegram_response(path: str) -> int:
    """Kode keluar 0 hanya jika JSON respons Telegram valid dan field 'ok' bernilai true."""
    try:
        data = json.loads(Path(path).read_text(encoding="utf-8"))
    except Exception as exc:
        print(f"ERROR: respons Telegram bukan JSON valid: {exc}")
        return 1
    if data.get("ok") is True:
        mid = (data.get("result") or {}).get("message_id")
        print(f"Telegram OK (message_id={mid}).")
        return 0
    print(f"ERROR: Telegram menolak: error_code={data.get('error_code')} description={data.get('description')}")
    return 1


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


def _get_mean_volume_db(audio_path: Path) -> float:
    if not audio_path.exists() or audio_path.stat().st_size == 0:
        return -99.0
    res = subprocess.run(
        ["ffmpeg", "-i", str(audio_path), "-af", "volumedetect", "-f", "null", "-"],
        capture_output=True,
        text=True,
    )
    m = re.search(r"mean_volume:\s*([-\d.]+)\s*dB", res.stderr or "")
    return float(m.group(1)) if m else -99.0


def lock_elevenlabs_in_mix_py(proj_dir: Path):
    """Kunci tools/mix.py: selalu ElevenLabs (tanpa edge-tts), semua pengolahan di WAV (PCM) lossless.
    Keluaran: audio_mix.wav saja. Encode lossy hanya SEKALI, saat mux akhir ke video."""
    mix_file = proj_dir / "tools" / "mix.py"
    if not mix_file.exists():
        return
    safe_mix = """#!/usr/bin/env python3
import shutil
import subprocess
import sys
from pathlib import Path

proj = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(".")
el_voice = proj / "elevenlabs_voice.mp3"
if el_voice.exists() and el_voice.stat().st_size > 0:
    shutil.copyfile(el_voice, proj / "voice.mp3")
voice = proj / "voice.mp3"
out_wav = proj / "audio_mix.wav"
if not voice.exists() or voice.stat().st_size == 0:
    sys.exit("ERROR: voice.mp3 (ElevenLabs) tidak ada")

BGM_EXT = ("*.wav", "*.mp3", "*.ogg", "*.m4a")
bgm_files = []
for pat in ("bgm" + "*", "music" + "*"):
    for ext in BGM_EXT:
        bgm_files += [p for p in proj.glob("**/" + pat + ext[1:]) if p.is_file() and p.stat().st_size > 1024]
bgm_files = sorted(set(bgm_files))

if bgm_files:
    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-i", str(voice), "-stream_loop", "-1", "-i", str(bgm_files[0]),
           "-filter_complex", "[0:a]aresample=44100,aformat=channel_layouts=stereo[v];[1:a]aresample=44100,aformat=channel_layouts=stereo,volume=0.11[bg];[v][bg]amix=inputs=2:duration=first:normalize=0[out]",
           "-map", "[out]", "-c:a", "pcm_s16le", str(out_wav)]
else:
    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-i", str(voice), "-ar", "44100", "-ac", "2", "-c:a", "pcm_s16le", str(out_wav)]
res = subprocess.run(cmd, capture_output=True, text=True)
if res.returncode != 0 or not out_wav.exists():
    sys.exit("ERROR mix.py: " + (res.stderr or "")[-400:])
print("mix.py: audio_mix.wav siap (ElevenLabs" + (" + BGM " + bgm_files[0].name if bgm_files else "") + ")")
"""
    mix_file.write_text(safe_mix, encoding="utf-8")
    print("[workflow_utils] tools/mix.py dikunci: ElevenLabs saja, WAV lossless, BGM .wav/.mp3 ikut terdeteksi.")


def ensure_voice_mix(proj_dir_str: str):
    """Pastikan audio_mix.wav final memuat vokal ElevenLabs dan tidak kehilangan SFX/BGM.
    Tidak pernah menimpa campuran yang sudah benar dengan berkas lama (akar masalah BGM senyap sebelumnya)."""
    proj = Path(proj_dir_str)
    el_voice = proj / "elevenlabs_voice.mp3"
    if not el_voice.exists() or el_voice.stat().st_size == 0:
        raise SystemExit("ERROR: elevenlabs_voice.mp3 tidak ada, audio ElevenLabs hilang.")
    out_wav = proj / "audio_mix.wav"
    voice_db = _get_mean_volume_db(el_voice)
    mix_db = _get_mean_volume_db(out_wav) if out_wav.exists() else -99.0

    if out_wav.exists() and out_wav.stat().st_size > 1024 and mix_db >= voice_db - 8.0:
        print(f"[ensure-voice-mix] audio_mix.wav OK (campuran {mix_db} dB, vokal {voice_db} dB). Tidak ada yang ditimpa.")
        return

    print(f"[ensure-voice-mix] PERINGATAN: campuran hilang/terlalu pelan ({mix_db} dB vs vokal {voice_db} dB). Membangun ulang dari vokal ElevenLabs.")
    tmp_wav = proj / "_verified_mix.wav"
    res = subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-i", str(el_voice), "-ar", "44100", "-ac", "2", "-c:a", "pcm_s16le", str(tmp_wav)],
        capture_output=True, text=True,
    )
    if res.returncode != 0 or not tmp_wav.exists() or tmp_wav.stat().st_size == 0:
        raise SystemExit("ERROR: gagal membangun ulang audio dari vokal ElevenLabs: " + (res.stderr or "")[-300:])
    shutil.move(str(tmp_wav), str(out_wav))
    print(f"[ensure-voice-mix] audio_mix.wav dibangun ulang dari vokal saja ({_get_mean_volume_db(out_wav)} dB).")


def repair_truncated_json(raw: str):
    """Tutup JSON yang terpotong memakai stack kurung yang sadar string dan escape.
    Kembalikan (data, berhasil); hasil selalu divalidasi ulang dengan json.loads()."""
    stack, in_str, esc = [], False, False
    last_safe = 0  # posisi terakhir di luar string setelah nilai lengkap
    for i, ch in enumerate(raw):
        if in_str:
            if esc:
                esc = False
            elif ch == "\\":
                esc = True
            elif ch == '"':
                in_str = False
            continue
        if ch == '"':
            in_str = True
        elif ch in "{[":
            stack.append("}" if ch == "{" else "]")
        elif ch in "}]":
            if stack and stack[-1] == ch:
                stack.pop()
            elif stack:  # penutup tidak cocok: JSON rusak, bukan sekadar terpotong
                return None, False
    fixed = raw
    if in_str:
        if esc and fixed.endswith("\\"):
            fixed = fixed[:-1]  # buang backslash menggantung
        fixed += '"'
    fixed = fixed.rstrip()
    while fixed.endswith(","):
        fixed = fixed[:-1].rstrip()
    if fixed.endswith(":"):
        fixed += " null"
    fixed += "".join(reversed(stack))
    try:
        return json.loads(fixed), True
    except Exception:
        # percobaan terakhir: potong pada koma/penutup terakhir lalu tutup ulang
        for cut in range(len(raw) - 1, max(0, len(raw) - 4000), -1):
            if raw[cut] in ",}]":
                cand = raw[:cut + 1] if raw[cut] != "," else raw[:cut]
                sub_stack, s_in, s_esc = [], False, False
                for ch in cand:
                    if s_in:
                        if s_esc: s_esc = False
                        elif ch == "\\": s_esc = True
                        elif ch == '"': s_in = False
                        continue
                    if ch == '"': s_in = True
                    elif ch in "{[": sub_stack.append("}" if ch == "{" else "]")
                    elif ch in "}]" and sub_stack and sub_stack[-1] == ch: sub_stack.pop()
                if s_in:
                    continue
                try:
                    return json.loads(cand + "".join(reversed(sub_stack))), True
                except Exception:
                    continue
        return None, False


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
            head = raw.lstrip()[:300].replace("\n", " ")
            if "[SCENE_" in raw[:400] or raw.lstrip().startswith("[VISUAL_"):
                raise ValueError(
                    "ERROR: Yang diterima GitHub adalah naskah Penulis Skenario ([SCENE_X]), BUKAN JSON dari Sutradara Storyboard. "
                    "Cek di n8n: (1) node Sutradara Storyboard harus berisi prompt Sutradara v4.4 (bukan prompt Penulis), "
                    "(2) node HTTP Request ke GitHub harus mengirim output node Sutradara, bukan output Penulis. "
                    f"Awal teks yang diterima: {head!r}"
                ) from exc
            data, ok = repair_truncated_json(raw)
            scenes_ok = ok and isinstance(data, dict) and isinstance(data.get("scenes"), list) and len(data["scenes"]) >= 7
            if not scenes_ok:
                raise ValueError(
                    f"ERROR: JSON Storyboard terpotong di tengah jalan ({exc})! "
                    "Pastikan Thinking Budget = 0 dan Maximum Number of Tokens = 16384 di node Sutradara Storyboard. "
                    f"Awal teks yang diterima: {head!r}"
                ) from exc
            dropped = data["scenes"].pop()  # adegan terakhir hampir pasti tidak utuh
            print(
                "PERINGATAN: JSON Storyboard terpotong, berhasil diperbaiki otomatis dan adegan terakhir "
                f"yang tidak utuh dibuang ({str(dropped.get('narration', ''))[:40]!r}). "
                "Naikkan Maximum Number of Tokens di node Sutradara agar naskah utuh."
            )

        if isinstance(data, dict) and isinstance(data.get("scenes"), list):
            if len(data["scenes"]) < 6:
                raise ValueError(
                    f"ERROR: Storyboard hanya memiliki {len(data['scenes'])} adegan (minimal 6)."
                )
            for sc in data["scenes"]:
                if isinstance(sc, dict):
                    if isinstance(sc.get("narration"), str):
                        sc["narration"] = re.sub(r"[*_`#]", "", sc["narration"]).strip()
                    sc["layout"] = "CARTOON_SCENE"
                    if not isinstance(sc.get("diagram_data"), dict):
                        sc["diagram_data"] = {}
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
        src_sc = (
            clean_scenes[idx]
            if idx < len(clean_scenes) and isinstance(clean_scenes[idx], dict)
            else {}
        )
        narration = tl["narration"]
        diag_data = (
            src_sc.get("diagram_data")
            if isinstance(src_sc.get("diagram_data"), dict)
            else tl.get("diagram_data", {})
        )
        shots_payload.append({
            "id": f"shot_{tl['index'] + 1}",
            "index": tl["index"],
            "stage": src_sc.get("stage") or tl.get("stage", ""),
            "is_stage_change": tl.get("is_stage_change", False),
            "start": tl["start"],
            "end": tl["end"],
            "duration": tl["duration"],
            "dur": tl["duration"],
            "total_duration": total_duration,
            "narration": narration,
            "text": narration,
            "voiceover": narration,
            "caption": narration,
            "words": tl.get("words", []),
            "layout": "CARTOON_SCENE",
            "mood": src_sc.get("mood") or tl.get("mood", "curious"),
            "backdrop_theme": src_sc.get("backdrop_theme") or tl.get("backdrop_theme", "day_city"),
            "visual_plan": src_sc.get("visual_plan") or tl.get("visual_plan", ""),
            "actor_role": src_sc.get("actor_role") or tl.get("actor_role", "main"),
            "active_speaker": src_sc.get("active_speaker") or tl.get("active_speaker", "main"),
            "focus_actor": src_sc.get("focus_actor") or tl.get("focus_actor", "auto"),
            "enter_from": src_sc.get("enter_from") or tl.get("enter_from", "none"),
            "npc_costume": src_sc.get("npc_costume") or tl.get("npc_costume", "warga"),
            "npc_expression": src_sc.get("npc_expression") or tl.get("npc_expression", "happy"),
            "npc_pose": src_sc.get("npc_pose") or tl.get("npc_pose", "idle"),
            "held_item": src_sc.get("held_item") or tl.get("held_item", "none"),
            "camera_angle": src_sc.get("camera_angle") or tl.get("camera_angle", "medium_shot"),
            "expression": src_sc.get("expression") or tl.get("expression", "happy"),
            "pose": src_sc.get("pose") or tl.get("pose", "idle"),
            "visual_effect": src_sc.get("visual_effect") or tl.get("visual_effect", "none"),
            "prop_type": src_sc.get("prop_type") or tl.get("prop_type", "none"),
            "prop_text": src_sc.get("prop_text") or tl.get("prop_text", ""),
            "diagram_type": src_sc.get("diagram_type") or tl.get("diagram_type", "none"),
            "diagram_data": diag_data,
            "trigger_keyword": src_sc.get("trigger_keyword") or tl.get("trigger_keyword", ""),
            "sfx_cue": src_sc.get("sfx_cue") or tl.get("sfx_cue", "none"),
            "beats": src_sc.get("beats") or tl.get("beats", []),
            "camera_move": src_sc.get("camera_move") or tl.get("camera_move", "none"),
            "transition": src_sc.get("transition") or tl.get("transition", "cut"),
            "punch_keyword": src_sc.get("punch_keyword") or tl.get("punch_keyword", ""),
            "visual_metaphor": src_sc.get("visual_metaphor") or tl.get("visual_metaphor", ""),
            "action": src_sc.get("action") or tl.get("action", "none"),
            "hook_text": src_sc.get("hook_text") or tl.get("hook_text", ""),
            "hook_icon": src_sc.get("hook_icon") or tl.get("hook_icon", "question"),
            "visuals": src_sc.get("visuals") or tl.get("visuals", []),
            "chat": src_sc.get("chat") or tl.get("chat", []),
            "chat_title": src_sc.get("chat_title") or tl.get("chat_title", ""),
            "panel": src_sc.get("panel") or tl.get("panel", {}),
            "headline": src_sc.get("headline") or tl.get("headline", ""),
            "headlines": src_sc.get("headlines") or tl.get("headlines", []),
            "shot": src_sc.get("shot") or tl.get("shot", ""),
            "hero": tl.get("hero") or src_sc.get("hero") or [],  # v12: utamakan hero yang sudah dinormalisasi (punya emoji_hex)
            "fx": src_sc.get("fx") or tl.get("fx", ""),
            "depth": tl.get("depth") or src_sc.get("depth") or "",
            "cta": src_sc.get("cta") or tl.get("cta", ""),
            "bg_mode": src_sc.get("bg_mode") or tl.get("bg_mode", ""),
            "bg_palette": src_sc.get("bg_palette") or tl.get("bg_palette", ""),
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

    print(f"script.json & raw_script_input.json berhasil ditimpa penuh dengan {len(shots_payload)} shot v4.2.")


CARTOON_ENGINE_SPEC = """
STANDAR VISUAL WAJIB "CERITA SI CHIBI" (GUNAKAN FUNGSI GLOBAL DARI `cartoon_kit.js` v4.2):
1. Semua fungsi berikut SUDAH dimuat di `window` (JANGAN pakai `import ... from './core/cartoon_kit.js'`):
   - `drawCartoonBackdrop(ctx, W, H, t, scene.backdrop_theme)`
   - `resolveBeat(scene, t)` -> WAJIB dipanggil tiap frame. Mengembalikan { expression, pose, visualEffect, cameraAngle, heldItem, npcExpression, npcPose, beatStart }. PAKAI nilai ini (bukan scene.expression langsung) agar ekspresi/pose berganti di tengah adegan sesuai `scene.beats`.
   - `drawChibiCharacter(ctx, { x: 540, y: 1090, scale: 1.18, sceneIndex: idx, sceneStart: scene.start, sceneEnd: scene.end, prevCameraAngle: idx > 0 ? scenes[idx-1].camera_angle : null, cameraAngle: B.cameraAngle, cameraMove: scene.camera_move, punchAt: P, shakeAt: P, visualEffect: B.visualEffect, expression: B.expression, pose: B.pose, actorRole: scene.actor_role, activeSpeaker: scene.active_speaker, npcCostume: scene.npc_costume, npcExpression: B.npcExpression, npcPose: B.npcPose, heldItem: B.heldItem, words: scene.words, focusActor: scene.focus_actor, enterFrom: scene.enter_from, t })`
     dengan `B = resolveBeat(scene, t)` dan `P` = waktu mulai (detik) kata `scene.punch_keyword` di `scene.words` (cari kata yang mengandung punch_keyword setelah dibersihkan non-alfanumerik; jika tidak ketemu atau kosong, P = -1).
   - `getWordTriggerProgress(scene.words, scene.trigger_keyword ? [scene.trigger_keyword] : [], t, 0.35)` (gunakan untuk animasi prop/diagram; jika `trigger_keyword` kosong atau return 0 setelah 0.3s dari `scene.start`, fallback ke `Math.min(1, (t - scene.start) / 0.35)` agar tidak pernah macet)
   - `drawRubberStamp(ctx, scene.prop_text, 560, 430, -9, prog)` (jika `scene.prop_type === 'stamp'`)
   - `drawNameplate(ctx, scene.prop_text, 540, 440, prog)` (jika `scene.prop_type === 'nameplate'`)
   - `drawIdeaBulb(ctx, 420, 560, t, prog)` (jika `scene.prop_type === 'idea_bulb'`)
   - `drawQuestionMarks(ctx, 540, 520, t)` (jika `scene.prop_type === 'question'`)
   - `drawSpotlightStat(ctx, scene.prop_text, '', prog)` (jika `scene.prop_type === 'stat'`)
   - `drawPadlock(ctx, scene.prop_text, 540, 490, prog)` (jika `scene.prop_type === 'padlock'`)
   - `drawGridWall(ctx, d.label, d.count, prog, d.color)` (jika `scene.diagram_type === 'grid_wall'`)
   - `drawAnimatedCounter(ctx, d.start, d.end, d.unit, d.stack, prog)` (jika `scene.diagram_type === 'counter'`)
   - `drawSplitScreen(ctx, d.top, d.bottom, d.top_color, d.bottom_color, prog)` (jika `scene.diagram_type === 'split_screen'`)
   - `drawThoughtCloud(ctx, d.label, d.icon, 540, 430, t, prog)` (jika `scene.diagram_type === 'thought_cloud'`)
   - `drawSceneVisuals(ctx, scene, t)` -> menggambar `scene.visuals` (ikon kontekstual yang muncul tepat saat katanya diucapkan). WAJIB dipanggil tiap frame di area atas karakter; JANGAN menggambar ikon/emoji/bentuk sendiri.
   - `drawSceneTransition(ctx, scene.transition, t, scene.start, W, H)` (digambar setelah karakter & prop, SEBELUM subtitle)
   - `drawTornPaperSubtitle(ctx, scene.words, t, W, 1510)`
   - `drawProgressBar(ctx, t, totalDuration, W, H)`
2. DILARANG menggambar anatomi karakter atau latar secara manual pakai `ctx.arc`/`ctx.bezierCurveTo`—WAJIB panggil `drawCartoonBackdrop` dan `drawChibiCharacter` agar proporsi, lip-sync, dan kedipan mata selalu konsisten!
3. Urutan render setiap frame:
   (1) `drawCartoonBackdrop` -> (2) `resolveBeat` + `drawChibiCharacter` -> (3) `drawSceneVisuals` lalu (hanya jika `diagram_type`/`prop_type` bukan 'none') `diagram_type` ATAU `prop_type` -> (4) `drawSceneTransition` -> (5) `drawTornPaperSubtitle` -> (6) `drawProgressBar`.
"""


def generate_shots_direct_gemini(proj_dir: Path, api_key: str) -> bool:
    """Fallback langsung ke Google Gemini API jika model OpenCode gagal."""
    shots_file = proj_dir / "src" / "shots.js"
    script_file = proj_dir / "script.json"
    if not shots_file.exists() or not script_file.exists():
        return False

    existing_shots = shots_file.read_text(encoding="utf-8", errors="ignore")
    script_json = script_file.read_text(encoding="utf-8", errors="ignore")

    direct_prompt = f"""Kamu adalah engineer Canvas 2D JavaScript senior untuk animasi kartun 2D Chibi (`1080x1920`).
Tulis ulang seluruh isi file `src/shots.js` di bawah ini agar merender `script.json` memakai `cartoon_kit.js` v4.2.

ATURAN TEKNIS:
1. Pertahankan persis signature fungsi/global yang dipanggil engine dari `src/shots.js` lama agar `node tools/capture.mjs check` lulus 100%.
2. Ikuti standar visual berikut secara presisi:
{CARTOON_ENGINE_SPEC}
3. KELUARKAN HANYA KODE JAVASCRIPT LENGKAP UNTUK `src/shots.js` (tanpa markdown ```javascript).

--- CONTOH STRUKTUR `src/shots.js` LAMA ---
{existing_shots[:4500]}

--- DATA `script.json` YANG HARUS DIRENDER ---
{script_json}
"""

    for model_name in ("gemini-2.5-flash", "gemini-2.5-pro"):
        print(f"=== Mencoba fallback langsung ke Google Gemini API ({model_name}) ===")
        payload = {
            "contents": [{"parts": [{"text": direct_prompt}]}],
            "generationConfig": {"temperature": 0.2, "maxOutputTokens": 16384},
        }
        try:
            body = gemini_post(model_name, payload, api_key, timeout=90)
            code_text = body["candidates"][0]["content"]["parts"][0]["text"].strip()
            code_text = re.sub(r"^```(?:javascript|js)?\s*|\s*```$", "", code_text, flags=re.IGNORECASE).strip()
            if len(code_text) > 400:
                shots_file.write_text(code_text, encoding="utf-8")
                chk = subprocess.run(
                    ["xvfb-run", "-a", "node", "tools/capture.mjs", "check"],
                    cwd=str(proj_dir),
                )
                if chk.returncode == 0:
                    print(f"SUKSES fallback langsung via {model_name}!")
                    return True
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

    lock_elevenlabs_in_mix_py(proj_dir)
    lock_script_timings(proj_dir)

    # v4.3: renderer 2D deterministik. Tidak ada kode buatan LLM, jadi OpenCode/Gemini dilewati.
    if (workspace_dir / "scripts" / "chibi_main.js").exists():
        print("[run-opencode] chibi_main.js terdeteksi: renderer deterministik aktif, langkah LLM dilewati.")
        if patch_script.exists():
            subprocess.run([sys.executable, str(patch_script), "post", str(proj_dir)], check=False)
        return

    gemini_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if gemini_key:
        os.environ["GOOGLE_GENERATIVE_AI_API_KEY"] = gemini_key

    prompt = f"""Baca {skill_dir}/SKILL.md, {proj_dir}/VISUAL_DIRECTOR_NOTE.md, {proj_dir}/scenes_timeline.json, dan {proj_dir}/script.json.

KERJAKAN 3 ATURAN WAJIB INI AGAR VISUAL VIDEO SEMPURNA DAN PRESISI:

1. SINKRONISASI SCRIPT ({proj_dir}/script.json):
  - Pastikan 100% shot berasal dari {proj_dir}/scenes_timeline.json tanpa sisa cerita contoh lama.

2. RAKIT ANIMASI DI {proj_dir}/src/shots.js MENGGUNAKAN `cartoon_kit.js` v4.2:
{CARTOON_ENGINE_SPEC}

3. VALIDASI:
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
            if patch_script.exists():
                subprocess.run([sys.executable, str(patch_script), "post", str(proj_dir)], check=False)
            lock_elevenlabs_in_mix_py(proj_dir)
            lock_script_timings(proj_dir)
            chk = subprocess.run(
                ["xvfb-run", "-a", "node", "tools/capture.mjs", "check"],
                cwd=str(proj_dir),
            )
            if chk.returncode == 0:
                print(f"SUKSES dengan model {model}!")
                return
            print(f"Kode hasil {model} belum lolos capture.mjs check, lanjut ke model berikutnya...")
        else:
            print(f"Model {model} gagal, lanjut ke model berikutnya...")
            time.sleep(3)

    if gemini_key and generate_shots_direct_gemini(proj_dir, gemini_key):
        if patch_script.exists():
            subprocess.run([sys.executable, str(patch_script), "post", str(proj_dir)], check=False)
        lock_elevenlabs_in_mix_py(proj_dir)
        lock_script_timings(proj_dir)
        return

    print("ERROR: Semua model OpenCode & Gemini fallback gagal menghasilkan kode valid.")
    sys.exit(1)


def run_visual_qa(proj_dir_str: str, video_path_str: str):
    """Memotret 4 frame kunci dari video & mengaudit kualitas visualnya lewat Gemini Vision."""
    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    proj_dir = Path(proj_dir_str)
    video_path = Path(video_path_str)
    shots_file = proj_dir / "src" / "shots.js"
    tl_file = proj_dir / "scenes_timeline.json"
    workspace_dir = Path(os.environ.get("GITHUB_WORKSPACE", "."))
    patch_script = workspace_dir / "scripts" / "patch_tall_tale.py"

    if (workspace_dir / "scripts" / "chibi_main.js").exists():
        print("[visual-qa] Renderer deterministik aktif: tidak ada kode LLM untuk diperbaiki, audit dilewati.")
        return

    if not api_key or not video_path.exists() or not shots_file.exists() or not tl_file.exists():
        print("[visual-qa] Lewati audit visual (API key atau file render tidak tersedia).")
        return

    try:
        timeline = json.loads(tl_file.read_text(encoding="utf-8"))
        if not timeline:
            return
        sample_indices = sorted({0, len(timeline) // 3, (2 * len(timeline)) // 3, len(timeline) - 1})
        parts = []

        with tempfile.TemporaryDirectory() as tmpdir:
            tmp_path = Path(tmpdir)
            for idx in sample_indices:
                sc = timeline[idx]
                mid_t = (float(sc.get("start", 0.0)) + float(sc.get("end", 1.0))) / 2.0
                img_out = tmp_path / f"frame_{idx}.jpg"
                subprocess.run(
                    [
                        "ffmpeg", "-y", "-ss", f"{mid_t:.2f}",
                        "-i", str(video_path),
                        "-frames:v", "1", "-q:v", "4", str(img_out),
                    ],
                    capture_output=True,
                )
                if img_out.exists() and img_out.stat().st_size > 0:
                    b64 = base64.b64encode(img_out.read_bytes()).decode("ascii")
                    parts.append({"inline_data": {"mime_type": "image/jpeg", "data": b64}})

        if not parts:
            return

        current_shots_js = shots_file.read_text(encoding="utf-8", errors="ignore")
        audit_prompt = f"""Kamu adalah Art Director Animasi 2D YouTube Shorts. Periksa 4 screenshot hasil render video ini.
Cek apakah ada CACAT VISUAL NYATA berikut:
1. Karakter kartun hilang/tidak muncul, atau anatomi/posisi karakter kacau balau (tidak memakai `drawChibiCharacter`).
2. Elemen infografis/stempel bertumpuk menutupi wajah karakter atau terpotong keluar batas layar.
3. Subtitle kata-per-kata (`drawTornPaperSubtitle`) tidak muncul di bawah layar.

Jika semua sudah rapi dan layak tayang, balas HANYA JSON:
{{"needs_fix": false, "reason": "Visual bersih dan layak tayang"}}

Jika ada cacat visual nyata di atas, perbaiki kode `src/shots.js` di bawah ini agar memakai `cartoon_kit.js` v4.2 secara presisi, lalu balas HANYA JSON:
{{"needs_fix": true, "reason": "penjelasan singkat", "fixed_shots_js": "KODE JAVASCRIPT LENGKAP src/shots.js"}}

--- KODE `src/shots.js` SAAT INI ---
{current_shots_js}
"""
        parts.append({"text": audit_prompt})
        body = gemini_post("gemini-2.5-flash", {
            "contents": [{"parts": parts}],
            "generationConfig": {"temperature": 0.15, "maxOutputTokens": 16384},
        }, api_key, timeout=75)

        raw_reply = body["candidates"][0]["content"]["parts"][0]["text"].strip()
        raw_reply = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw_reply, flags=re.IGNORECASE).strip()
        verdict = json.loads(raw_reply)

        print(f"[visual-qa] Hasil audit Gemini Vision: needs_fix={verdict.get('needs_fix')} | {verdict.get('reason')}")
        fixed_code = str(verdict.get("fixed_shots_js") or "").strip()
        if verdict.get("needs_fix") and len(fixed_code) > 400:
            backup_js = current_shots_js
            shots_file.write_text(fixed_code, encoding="utf-8")
            if patch_script.exists():
                subprocess.run([sys.executable, str(patch_script), "post", str(proj_dir)], check=False)
            chk = subprocess.run(
                ["xvfb-run", "-a", "node", "tools/capture.mjs", "check"],
                cwd=str(proj_dir),
            )
            if chk.returncode == 0:
                Path("/tmp/rerender_needed").write_text("1", encoding="utf-8")
                print("[visual-qa] Perbaikan visual lolos capture.mjs check! Siap render ulang.")
            else:
                shots_file.write_text(backup_js, encoding="utf-8")
                print("[visual-qa] Kode hasil perbaikan gagal check, mempertahankan render awal.")
    except Exception as exc:
        print(f"[visual-qa] Audit visual dilewati karena kendala teknis: {exc}")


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
    """Kirim video + metadata ke webhook n8n (upload YouTube). Tidak pernah menggagalkan job:
    video sudah aman di Telegram, jadi semua kegagalan di sini hanya dicatat sebagai peringatan."""
    webhook_url = os.environ.get("N8N_UPLOAD_WEBHOOK", "").strip()
    if not webhook_url:
        print("[notify-webhook] N8N_UPLOAD_WEBHOOK kosong, dilewati.")
        return
    try:
        webhook_url = validate_https_url(webhook_url)
    except ValueError as exc:
        print(f"PERINGATAN [notify-webhook]: {exc}")
        return

    fid = ""
    try:
        resp = json.loads(Path(tg_response_path).read_text(encoding="utf-8"))
        if resp.get("ok") is not True:
            print("PERINGATAN [notify-webhook]: respons Telegram tidak ok, webhook tidak dikirim.")
            return
        result = resp.get("result") or {}
        vid = result.get("video") or result.get("document") or {}
        fid = str(vid.get("file_id", ""))
    except Exception as exc:
        print(f"PERINGATAN [notify-webhook]: respons Telegram tidak terbaca ({exc}); lanjut tanpa file_id.")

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
            "--connect-timeout",
            "15",
            "--max-time",
            "110",
            "--http1.1",
            "-w",
            "\n%{http_code}",
            "-X",
            "POST",
            webhook_url,
            "-H",
            "User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
        ] + (["-H", f"X-Webhook-Token: {os.environ['N8N_WEBHOOK_TOKEN'].strip()}"] if os.environ.get("N8N_WEBHOOK_TOKEN", "").strip() else []) + [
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
        try:
            res = subprocess.run(cmd, capture_output=True, text=True, timeout=130)
        except subprocess.TimeoutExpired:
            # v12: berkas sudah terkirim tapi n8n belum menjawab. Jangan kirim ulang (bisa mengunggah video ganda ke YouTube).
            print(f"Percobaan {attempt} timeout; webhook kemungkinan sudah menerima video. Tidak dikirim ulang agar tidak ganda. Cek n8n Executions dan YouTube Studio.")
            return
        lines = (res.stdout or "").strip().splitlines()
        http_code = lines[-1] if lines else "000"
        if res.returncode == 0 and http_code.startswith("2"):
            print(
                f"Webhook + video binary sukses terkirim ({http_code}) | "
                f"Title: {title} | Tags ({len(tags_list)}): {tags_csv}"
            )
            return

        print(f"Percobaan {attempt} gagal (HTTP {http_code} | {res.stderr.strip()}), menunggu 15 detik...")
        # v12: hanya ulangi bila koneksi memang tidak tersambung (curl 6/7). Selain itu berkas mungkin sudah diterima n8n.
        if res.returncode not in (6, 7):
            print("Kegagalan terjadi setelah koneksi tersambung; tidak dikirim ulang agar tidak ganda. Cek n8n Executions dan YouTube Studio.")
            return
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
    elif cmd == "ensure-voice-mix":
        ensure_voice_mix(sys.argv[2])
    elif cmd == "visual-qa":
        run_visual_qa(sys.argv[2], sys.argv[3])
    elif cmd == "notify-webhook":
        try:
            notify_webhook(sys.argv[2])
        except Exception as exc:  # jangan pernah gagalkan job setelah video terkirim
            print(f"PERINGATAN [notify-webhook]: kegagalan tak terduga diabaikan: {exc}")
    elif cmd == "check-telegram":
        sys.exit(check_telegram_response(sys.argv[2]))
    elif cmd == "install-skill":
        install_skill(sys.argv[2])
    elif cmd == "safe-extract":
        safe_extract_zip(sys.argv[2], sys.argv[3])
