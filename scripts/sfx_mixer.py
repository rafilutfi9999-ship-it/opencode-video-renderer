import json
import os
import re
import subprocess
import sys
from pathlib import Path


def run_cmd(cmd):
    subprocess.run(cmd, check=True)


def get_audio_duration(path: str) -> float:
    res = subprocess.check_output([
        "ffprobe", "-v", "error",
        "-show_entries", "format=duration",
        "-of", "default=noprint_wrappers=1:nokey=1",
        path
    ]).decode().strip()
    return float(res)


def resolve_custom_asset(workspace_dir: Path, name: str) -> str:
    audio_dir = workspace_dir / "assets" / "audio"
    for ext in (".mp3", ".wav", ".ogg"):
        p = audio_dir / f"{name}{ext}"
        if p.exists() and p.stat().st_size > 512:
            return str(p)
    return ""


def ensure_sfx_assets(sfx_dir: str) -> dict:
    """
    Memuat aset audio kustom dari assets/audio/ jika ada,
    atau membuat 8 micro-SFX + BGM harmonik marimba yang seimbang dengan vokal.
    """
    os.makedirs(sfx_dir, exist_ok=True)
    workspace_dir = Path(os.environ.get("GITHUB_WORKSPACE", ".")).resolve()

    keys = ["whoosh", "pop", "boom", "tick", "stamp", "ding", "coin", "lock", "bgm"]
    files = {}
    for k in keys:
        custom = resolve_custom_asset(workspace_dir, k)
        files[k] = custom if custom else os.path.join(sfx_dir, f"{k}.wav")

    if not os.path.exists(files["whoosh"]):
        run_cmd([
            "ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi",
            "-i", "anoisesrc=d=0.22:c=pink:r=44100:a=0.38",
            "-af", "bandpass=f=1100:width_type=h:w=1200,afade=t=in:st=0:d=0.05,afade=t=out:st=0.10:d=0.12",
            files["whoosh"]
        ])

    if not os.path.exists(files["pop"]):
        run_cmd([
            "ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi",
            "-i", "aevalsrc='0.50*sin(2*PI*(520+2400*t)*t)*exp(-28*t)':s=44100:d=0.12",
            files["pop"]
        ])

    if not os.path.exists(files["boom"]):
        run_cmd([
            "ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi",
            "-i", "aevalsrc='(0.60*sin(2*PI*95*t)+0.30*sin(2*PI*190*t))*exp(-6*t)':s=44100:d=0.50",
            files["boom"]
        ])

    if not os.path.exists(files["tick"]):
        run_cmd([
            "ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi",
            "-i", "aevalsrc='0.40*sin(2*PI*1600*t)*exp(-45*t)':s=44100:d=0.08",
            files["tick"]
        ])

    if not os.path.exists(files["stamp"]):
        run_cmd([
            "ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi",
            "-i", "aevalsrc='(0.65*sin(2*PI*135*t)+0.35*sin(2*PI*270*t)+0.18*sin(2*PI*540*t))*exp(-14*t)':s=44100:d=0.24",
            files["stamp"]
        ])

    if not os.path.exists(files["ding"]):
        run_cmd([
            "ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi",
            "-i", "aevalsrc='(0.45*sin(2*PI*1567.98*t)+0.22*sin(2*PI*3135.96*t))*exp(-5*t)':s=44100:d=0.48",
            files["ding"]
        ])

    if not os.path.exists(files["coin"]):
        run_cmd([
            "ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi",
            "-i", "aevalsrc='(0.42*sin(2*PI*987.77*t)+0.18*sin(2*PI*1975.53*t))*lt(t,0.08)+(0.50*sin(2*PI*1318.51*t)+0.22*sin(2*PI*2637.02*t))*gte(t,0.08)*exp(-6*(t-0.08))':s=44100:d=0.40",
            files["coin"]
        ])

    if not os.path.exists(files["lock"]):
        run_cmd([
            "ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi",
            "-i", "aevalsrc='(0.50*sin(2*PI*220*t)+0.30*sin(2*PI*660*t))*exp(-18*t)+(0.45*sin(2*PI*330*t)+0.25*sin(2*PI*990*t))*gte(t,0.11)*exp(-16*(t-0.11))':s=44100:d=0.30",
            files["lock"]
        ])

    if not os.path.exists(files["bgm"]):
        # v5.7: musik latar komedi ringan buatan sendiri (bgm_gen.py); jika gagal, pakai bunyi bel lama sebagai cadangan
        gen = Path(__file__).resolve().parent / "bgm_gen.py"
        made = False
        if gen.exists():
            try:
                r = subprocess.run([sys.executable, str(gen), files["bgm"], "104", "0.15"], capture_output=True, text=True, timeout=120)
                made = r.returncode == 0 and os.path.exists(files["bgm"])
            except Exception:
                made = False
        if not made:
            bgm_expr = (
                "aevalsrc='"
                "0.30*(sin(2*PI*261.63*t)+0.45*sin(2*PI*523.25*t)+0.20*sin(2*PI*784.88*t))*exp(-4.0*mod(t,0.6))+"
                "0.26*(sin(2*PI*329.63*t)+0.40*sin(2*PI*659.25*t))*exp(-4.0*mod(t+0.3,0.6))+"
                "0.24*(sin(2*PI*392.00*t)+0.40*sin(2*PI*784.00*t))*exp(-4.2*mod(t+0.15,0.6))+"
                "0.22*(sin(2*PI*493.88*t)+0.35*sin(2*PI*987.77*t))*exp(-4.8*mod(t+0.45,0.6))+"
                "0.25*(sin(2*PI*196.00*t)+0.50*sin(2*PI*392.00*t))*exp(-3.2*mod(t,1.2))"
                "':s=44100:d=2.4"
            )
            run_cmd([
                "ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi",
                "-i", bgm_expr,
                "-af", "highpass=f=120,lowpass=f=3200,volume=0.18",
                files["bgm"]
            ])

    return files


def find_project_audio(proj_dir: str) -> str:
    candidates = ("audio_mix.wav", "audio_mix.mp3", "final_audio.mp3", "mix.mp3", "elevenlabs_voice.mp3", "voice.mp3")
    for candidate in candidates:
        p = os.path.join(proj_dir, candidate)
        if os.path.exists(p) and os.path.getsize(p) > 1024:
            return p
    for fn in os.listdir(proj_dir):
        if fn.endswith((".mp3", ".wav")) and "sfx" not in fn:
            return os.path.join(proj_dir, fn)
    return ""


def infer_scene_sfx(sc: dict) -> str:
    cue = str(sc.get("sfx_cue", "none")).lower().strip()
    if cue and cue not in ("none", "bgm", "whoosh"):
        return cue

    prop = str(sc.get("prop_type", "none")).lower()
    fx = str(sc.get("visual_effect", "none")).lower()
    expr = str(sc.get("expression", "happy")).lower()
    diag = str(sc.get("diagram_type", "")).lower()
    badge = str(sc.get("step_badge", "")).strip()

    if prop == "stamp":
        return "stamp"
    if prop == "idea_bulb":
        return "ding"
    if prop in ("stat", "counter"):
        return "coin"
    if prop == "padlock":
        return "lock"
    if prop in ("question", "nameplate", "grid_wall", "thought_cloud"):
        return "pop"
    if fx == "shock_lines" or expr in ("shock", "panic"):
        return "boom"
    if fx == "sparkle":
        return "ding"
    if diag in ("ecg", "countdown"):
        return "tick"
    if diag in ("reveal", "bullseye"):
        return "ding"
    if badge:
        return "tick"
    return "none"


def main():
    proj_dir = sys.argv[1] if len(sys.argv) > 1 else "."
    timeline_path = os.path.join(proj_dir, "scenes_timeline.json")
    if not os.path.exists(timeline_path):
        print("[SFX Mixer] scenes_timeline.json tidak ditemukan, melewati micro-SFX & BGM.")
        return

    base_audio = find_project_audio(proj_dir)
    if not base_audio:
        print("[SFX Mixer] Audio dasar tidak ditemukan, melewati micro-SFX & BGM.")
        return

    with open(timeline_path, "r", encoding="utf-8") as f:
        scenes = json.load(f)

    if not scenes:
        return

    total_dur = get_audio_duration(base_audio)
    sfx_dir = os.path.join(proj_dir, "tmp_sfx")
    sfx = ensure_sfx_assets(sfx_dir)

    events = []
    last_trans_sec = -99.0
    last_word_sfx_sec = -99.0

    money_kw = re.compile(r"^(ribu|juta|duit|uang|bayar|gratis|diskon|utang|rupiah|mahal|murah)$")
    twist_kw = re.compile(r"^(ternyata|pucat|kaget|bohong|ketahuan|zonk|panik|bongkar|curang)$")

    vol_map = {
        "stamp": 0.62,
        "ding": 0.42,
        "coin": 0.46,
        "pop": 0.42,
        "boom": 0.54,
        "tick": 0.35,
        "lock": 0.54,
        "whoosh": 0.30,
    }

    for idx, sc in enumerate(scenes):
        start_sec = float(sc.get("start", 0.0))
        mood = str(sc.get("mood", "curious")).lower()

        if idx > 0 and (start_sec - last_trans_sec) >= 1.8:
            t_ms = max(0, int((start_sec - 0.04) * 1000))
            if any(k in mood for k in ("danger", "panic", "shock", "climax")):
                events.append((sfx["boom"], t_ms, vol_map["boom"]))
            else:
                events.append((sfx["whoosh"], t_ms, vol_map["whoosh"]))
            last_trans_sec = start_sec

        accent = infer_scene_sfx(sc)
        if accent in sfx:
            accent_ms = int((start_sec + 0.10) * 1000)
            events.append((sfx[accent], accent_ms, vol_map.get(accent, 0.40)))

        for w_obj in sc.get("words", []) or []:
            w_clean = re.sub(r"[^a-z0-9]", "", str(w_obj.get("word", "")).lower())
            w_start = float(w_obj.get("start", -1))
            if w_start < 0 or (w_start - last_word_sfx_sec) < 1.6:
                continue
            if money_kw.match(w_clean):
                events.append((sfx["coin"], int(w_start * 1000), vol_map["coin"]))
                last_word_sfx_sec = w_start
            elif twist_kw.match(w_clean):
                events.append((sfx["pop"], int(w_start * 1000), vol_map["pop"]))
                last_word_sfx_sec = w_start

    events = events[:28]

    cmd = ["ffmpeg", "-y", "-loglevel", "error", "-i", base_audio, "-stream_loop", "-1", "-i", sfx["bgm"]]
    filter_parts = [
        "[0:a]aresample=44100,aformat=channel_layouts=stereo,asplit=2[voice_mix][voice_sc]",
        f"[1:a]aresample=44100,aformat=channel_layouts=stereo,atrim=0:{total_dur:.3f},afade=t=in:st=0:d=0.35,afade=t=out:st={max(0.0, total_dur - 0.5):.3f}:d=0.5[bgm_raw]",
        "[bgm_raw][voice_sc]sidechaincompress=threshold=0.03:ratio=2.8:attack=40:release=300:makeup=1.0[bgm_ducked]",
    ]
    mix_labels = ["[voice_mix]", "[bgm_ducked]"]
    # lapisan ke-3: ambience ruangan (derau cokelat difilter, sangat pelan) agar jeda tidak senyap total
    cmd.extend(["-f", "lavfi", "-i", f"anoisesrc=d={total_dur:.3f}:c=brown:r=44100:a=0.5"])
    amb_idx = 2
    filter_parts.append(f"[{amb_idx}:a]aresample=44100,aformat=channel_layouts=stereo,lowpass=f=700,highpass=f=60,volume=0.045,afade=t=in:st=0:d=0.5[amb]")
    mix_labels.append("[amb]")

    for i, (sfx_path, delay_ms, vol) in enumerate(events, start=3):
        cmd.extend(["-i", sfx_path])
        lbl = f"[s{i}]"
        filter_parts.append(
            f"[{i}:a]aresample=44100,aformat=channel_layouts=stereo,"
            f"volume={vol:.2f},adelay={delay_ms}|{delay_ms}{lbl}"
        )
        mix_labels.append(lbl)

    total_inputs = len(mix_labels)
    filter_parts.append(
        f"{''.join(mix_labels)}amix=inputs={total_inputs}:duration=first:dropout_transition=0:normalize=0,"
        f"alimiter=limit=0.95[out]"
    )

    tmp_out = os.path.join(proj_dir, "tmp_audio_with_sfx.wav")
    cmd.extend([
        "-filter_complex", ";".join(filter_parts),
        "-map", "[out]",
        "-ar", "44100", "-ac", "2", "-c:a", "pcm_s16le", tmp_out
    ])

    run_cmd(cmd)
    # keluaran SELALU audio_mix.wav (PCM lossless); berkas sumber tidak ditimpa
    final_wav = os.path.join(proj_dir, "audio_mix.wav")
    os.replace(tmp_out, final_wav)
    print(f"[SFX Mixer] Berhasil mencampur BGM + {len(events)} SFX dari {os.path.basename(base_audio)} -> audio_mix.wav (lossless)")


if __name__ == "__main__":
    main()
