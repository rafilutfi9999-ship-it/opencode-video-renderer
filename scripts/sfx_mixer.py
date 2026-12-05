import json
import os
import subprocess
import sys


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


def ensure_sfx_assets(sfx_dir: str) -> dict:
    """
    Membuat 7 micro-SFX (termasuk koin) + 1 BGM komedi ritmis yang jelas terdengar di speaker mobile.
    """
    os.makedirs(sfx_dir, exist_ok=True)
    files = {
        "whoosh": os.path.join(sfx_dir, "whoosh.wav"),
        "pop": os.path.join(sfx_dir, "pop.wav"),
        "boom": os.path.join(sfx_dir, "boom.wav"),
        "tick": os.path.join(sfx_dir, "tick.wav"),
        "stamp": os.path.join(sfx_dir, "stamp.wav"),
        "ding": os.path.join(sfx_dir, "ding.wav"),
        "coin": os.path.join(sfx_dir, "coin.wav"),
        "bgm": os.path.join(sfx_dir, "bgm_comedy.wav"),
    }

    if not os.path.exists(files["whoosh"]):
        run_cmd([
            "ffmpeg", "-y", "-f", "lavfi",
            "-i", "anoisesrc=d=0.24:c=pink:r=44100:a=0.35",
            "-af", "bandpass=f=950:width_type=h:w=1100,afade=t=in:st=0:d=0.07,afade=t=out:st=0.12:d=0.12",
            files["whoosh"]
        ])

    if not os.path.exists(files["pop"]):
        run_cmd([
            "ffmpeg", "-y", "-f", "lavfi",
            "-i", "sine=frequency=540:duration=0.11:sample_rate=44100",
            "-af", "asetrate=44100*1.38,aresample=44100,afade=t=in:st=0:d=0.01,afade=t=out:st=0.03:d=0.08,volume=0.50",
            files["pop"]
        ])

    if not os.path.exists(files["boom"]):
        run_cmd([
            "ffmpeg", "-y", "-f", "lavfi",
            "-i", "sine=frequency=72:duration=0.55:sample_rate=44100",
            "-af", "lowpass=f=150,afade=t=in:st=0:d=0.03,afade=t=out:st=0.14:d=0.41,volume=0.68",
            files["boom"]
        ])

    if not os.path.exists(files["tick"]):
        run_cmd([
            "ffmpeg", "-y", "-f", "lavfi",
            "-i", "sine=frequency=1400:duration=0.08:sample_rate=44100",
            "-af", "highpass=f=800,afade=t=out:st=0.01:d=0.07,volume=0.36",
            files["tick"]
        ])

    if not os.path.exists(files["stamp"]):
        run_cmd([
            "ffmpeg", "-y", "-f", "lavfi",
            "-i", "sine=frequency=115:duration=0.22:sample_rate=44100",
            "-af", "lowpass=f=260,acompressor=threshold=-12dB:ratio=4,afade=t=out:st=0.04:d=0.18,volume=0.78",
            files["stamp"]
        ])

    if not os.path.exists(files["ding"]):
        run_cmd([
            "ffmpeg", "-y", "-f", "lavfi",
            "-i", "sine=frequency=1760:duration=0.42:sample_rate=44100",
            "-af", "afade=t=in:st=0:d=0.01,afade=t=out:st=0.06:d=0.36,volume=0.42",
            files["ding"]
        ])

    if not os.path.exists(files["coin"]):
        # Dua nada lonceng koin (B5 -> E6)
        run_cmd([
            "ffmpeg", "-y", "-f", "lavfi",
            "-i", "aevalsrc='0.45*sin(2*PI*987.77*t)*lt(t,0.08)+0.55*sin(2*PI*1318.51*t)*gte(t,0.08)*exp(-6*(t-0.08))':s=44100:d=0.38",
            "-af", "volume=0.52",
            files["coin"]
        ])

    if not os.path.exists(files["bgm"]):
        # BGM komedi pizzicato + marimba hangat 4-ketuk (2.4 detik) yang terdengar jelas
        bgm_expr = (
            "aevalsrc='"
            "0.36*sin(2*PI*261.63*t)*exp(-3.5*mod(t,0.6))+"
            "0.28*sin(2*PI*329.63*t)*exp(-3.5*mod(t+0.3,0.6))+"
            "0.26*sin(2*PI*392.00*t)*exp(-3.5*mod(t+0.15,0.6))+"
            "0.22*sin(2*PI*523.25*t)*exp(-4.5*mod(t+0.45,0.6))+"
            "0.34*sin(2*PI*130.81*t)*exp(-2.8*mod(t,1.2))"
            "':s=44100:d=2.4"
        )
        run_cmd([
            "ffmpeg", "-y", "-f", "lavfi",
            "-i", bgm_expr,
            "-af", "lowpass=f=1800,highpass=f=85,volume=0.34",
            files["bgm"]
        ])

    return files


def find_project_audio(proj_dir: str) -> str:
    for candidate in ("audio_mix.mp3", "audio_mix.wav", "final_audio.mp3", "mix.mp3", "voiceover_rvc.mp3", "voice.mp3"):
        p = os.path.join(proj_dir, candidate)
        if os.path.exists(p) and os.path.getsize(p) > 1024:
            return p
    for fn in os.listdir(proj_dir):
        if fn.endswith((".mp3", ".wav")) and "sfx" not in fn:
            return os.path.join(proj_dir, fn)
    return ""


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

    for idx, sc in enumerate(scenes):
        start_sec = float(sc.get("start", 0.0))
        mood = str(sc.get("mood", "curious")).lower()
        sfx_cue = str(sc.get("sfx_cue", "none")).lower()
        is_stage_change = bool(sc.get("is_stage_change", idx == 0))

        if idx > 0 and is_stage_change and (start_sec - last_trans_sec) >= 2.5:
            t_ms = max(0, int((start_sec - 0.05) * 1000))
            if any(k in mood for k in ("danger", "panic", "shock", "climax")):
                events.append((sfx["boom"], t_ms, 0.58))
            else:
                events.append((sfx["whoosh"], t_ms, 0.34))
            last_trans_sec = start_sec

        accent_ms = int((start_sec + 0.12) * 1000)
        if sfx_cue in sfx and sfx_cue not in ("none", "bgm", "whoosh"):
            vol_map = {"stamp": 0.72, "ding": 0.42, "coin": 0.48, "pop": 0.44, "boom": 0.60, "tick": 0.35}
            events.append((sfx[sfx_cue], accent_ms, vol_map.get(sfx_cue, 0.42)))

    # Ducking lembut (ratio 2.4) agar BGM tetap terdengar jelas tanpa menutupi vokal
    cmd = ["ffmpeg", "-y", "-i", base_audio, "-stream_loop", "-1", "-i", sfx["bgm"]]
    filter_parts = [
        "[0:a]aresample=44100,aformat=channel_layouts=stereo,asplit=2[voice_mix][voice_sc]",
        f"[1:a]aresample=44100,aformat=channel_layouts=stereo,atrim=0:{total_dur:.3f},afade=t=in:st=0:d=0.35,afade=t=out:st={max(0.0, total_dur - 0.5):.3f}:d=0.5[bgm_raw]",
        "[bgm_raw][voice_sc]sidechaincompress=threshold=0.04:ratio=2.4:attack=50:release=250:makeup=1.15[bgm_ducked]",
    ]
    mix_labels = ["[voice_mix]", "[bgm_ducked]"]

    for i, (sfx_path, delay_ms, vol) in enumerate(events, start=2):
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

    tmp_out = os.path.join(proj_dir, "tmp_audio_with_sfx.mp3")
    cmd.extend([
        "-filter_complex", ";".join(filter_parts),
        "-map", "[out]",
        "-ar", "44100", "-ac", "2", "-b:a", "192k", tmp_out
    ])

    run_cmd(cmd)
    os.replace(tmp_out, base_audio)
    print(f"[SFX Mixer] Berhasil mencampur BGM komedi + {len(events)} SFX ke {os.path.basename(base_audio)}")


if __name__ == "__main__":
    main()
