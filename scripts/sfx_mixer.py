import json
import os
import subprocess
import sys


def run_cmd(cmd):
    subprocess.run(cmd, check=True)


def ensure_sfx_assets(sfx_dir: str) -> dict:
    """
    Membuat 6 micro-SFX bersih via FFmpeg (whoosh, pop, boom, tick, stamp, ding).
    """
    os.makedirs(sfx_dir, exist_ok=True)
    files = {
        "whoosh": os.path.join(sfx_dir, "whoosh.wav"),
        "pop": os.path.join(sfx_dir, "pop.wav"),
        "boom": os.path.join(sfx_dir, "boom.wav"),
        "tick": os.path.join(sfx_dir, "tick.wav"),
        "stamp": os.path.join(sfx_dir, "stamp.wav"),
        "ding": os.path.join(sfx_dir, "ding.wav"),
    }

    if not os.path.exists(files["whoosh"]):
        run_cmd([
            "ffmpeg", "-y", "-f", "lavfi",
            "-i", "anoisesrc=d=0.26:c=pink:r=44100:a=0.35",
            "-af", "bandpass=f=950:width_type=h:w=1100,afade=t=in:st=0:d=0.08,afade=t=out:st=0.13:d=0.13",
            files["whoosh"]
        ])

    if not os.path.exists(files["pop"]):
        run_cmd([
            "ffmpeg", "-y", "-f", "lavfi",
            "-i", "sine=frequency=540:duration=0.12:sample_rate=44100",
            "-af", "asetrate=44100*1.38,aresample=44100,afade=t=in:st=0:d=0.01,afade=t=out:st=0.03:d=0.09,volume=0.48",
            files["pop"]
        ])

    if not os.path.exists(files["boom"]):
        run_cmd([
            "ffmpeg", "-y", "-f", "lavfi",
            "-i", "sine=frequency=72:duration=0.60:sample_rate=44100",
            "-af", "lowpass=f=140,afade=t=in:st=0:d=0.03,afade=t=out:st=0.14:d=0.46,volume=0.72",
            files["boom"]
        ])

    if not os.path.exists(files["tick"]):
        run_cmd([
            "ffmpeg", "-y", "-f", "lavfi",
            "-i", "sine=frequency=1400:duration=0.08:sample_rate=44100",
            "-af", "highpass=f=800,afade=t=out:st=0.01:d=0.07,volume=0.32",
            files["tick"]
        ])

    if not os.path.exists(files["stamp"]):
        run_cmd([
            "ffmpeg", "-y", "-f", "lavfi",
            "-i", "sine=frequency=115:duration=0.22:sample_rate=44100",
            "-af", "lowpass=f=260,acompressor=threshold=-12dB:ratio=4,afade=t=out:st=0.04:d=0.18,volume=0.80",
            files["stamp"]
        ])

    if not os.path.exists(files["ding"]):
        run_cmd([
            "ffmpeg", "-y", "-f", "lavfi",
            "-i", "sine=frequency=1760:duration=0.45:sample_rate=44100",
            "-af", "afade=t=in:st=0:d=0.01,afade=t=out:st=0.06:d=0.39,volume=0.35",
            files["ding"]
        ])

    return files


def find_project_audio(proj_dir: str) -> str:
    for candidate in ("voice.mp3", "audio_mix.mp3", "audio_mix.wav", "final_audio.mp3", "mix.mp3", "voiceover_rvc.mp3"):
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
        print("[SFX Mixer] scenes_timeline.json tidak ditemukan, melewati micro-SFX.")
        return

    base_audio = find_project_audio(proj_dir)
    if not base_audio:
        print("[SFX Mixer] Audio dasar tidak ditemukan, melewati micro-SFX.")
        return

    with open(timeline_path, "r", encoding="utf-8") as f:
        scenes = json.load(f)

    if not scenes:
        return

    sfx_dir = os.path.join(proj_dir, "tmp_sfx")
    sfx = ensure_sfx_assets(sfx_dir)

    events = []
    last_whoosh_sec = -99.0

    for idx, sc in enumerate(scenes):
        start_sec = float(sc.get("start", 0.0))
        mood = str(sc.get("mood", "curious")).lower()
        sfx_cue = str(sc.get("sfx_cue", "")).lower()

        if idx > 0:
            t_ms = max(0, int((start_sec - 0.05) * 1000))
            if any(k in mood for k in ("danger", "panic", "shock", "climax")):
                events.append((sfx["boom"], t_ms, 0.62))
            elif (start_sec - last_whoosh_sec) >= 1.8:
                events.append((sfx["whoosh"], t_ms, 0.34))
                last_whoosh_sec = start_sec

        accent_ms = int((start_sec + 0.14) * 1000)
        if sfx_cue in sfx and sfx_cue != "whoosh":
            vol_map = {"stamp": 0.78, "ding": 0.42, "pop": 0.45, "boom": 0.68, "tick": 0.35}
            events.append((sfx[sfx_cue], accent_ms, vol_map.get(sfx_cue, 0.45)))

    if not events:
        return

    cmd = ["ffmpeg", "-y", "-i", base_audio]
    filter_parts = ["[0:a]aresample=44100,aformat=channel_layouts=stereo[base]"]
    mix_labels = ["[base]"]

    for i, (sfx_path, delay_ms, vol) in enumerate(events, start=1):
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
    print(f"[SFX Mixer] Berhasil menyisipkan {len(events)} micro-SFX ke {os.path.basename(base_audio)}")


if __name__ == "__main__":
    main()
