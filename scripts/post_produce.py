import os
import glob
import math
import subprocess

RAW_VIDEO = "raw_visual.mp4"
VOICE_AUDIO = "voice.mp3"
ASS_FILE = "subtitles.ass"
FINAL_VIDEO = "video_final.mp4"

def run_cmd(cmd):
    subprocess.run(cmd, check=True)

def get_duration(path):
    res = subprocess.check_output([
        "ffprobe", "-v", "error", "-show_entries", "format=duration",
        "-of", "default=noprint_wrappers=1:nokey=1", path
    ]).decode().strip()
    return float(res)

def find_asset(pattern):
    matches = sorted(glob.glob(pattern))
    return matches[0] if matches else None

def ensure_sfx_assets():
    os.makedirs("assets/sfx", exist_ok=True)
    whoosh_path = find_asset("assets/sfx/*whoosh*.*")
    if not whoosh_path:
        whoosh_path = "assets/sfx/auto_whoosh.wav"
        # Generate efek whoosh halus sintetis via FFmpeg pink noise + bandpass sweep
        run_cmd([
            "ffmpeg", "-y", "-f", "lavfi",
            "-i", "anoisesrc=d=0.45:c=pink:r=44100:a=0.35",
            "-af", "bandpass=f=750:w=500,afade=t=in:st=0:d=0.18,afade=t=out:st=0.22:d=0.23,volume=0.55",
            whoosh_path
        ])
    return whoosh_path

def build_dynamic_visual_and_subtitles(dur):
    # Variasi kamera dinamis (zoom-in halus, zoom-out, pan kiri/kanan, micro-shake di 45%-80% durasi twist)
    # Menggunakan ekspresi periodik berbasis waktu 't' pada scale+crop 1080x1920 sehingga 100% stabil di semua durasi
    zoom_expr = (
        "1.06 + 0.045*sin(2*PI*t/6.5) + "
        "if(between(t,{t_twist_start},{t_twist_end}), 0.03*abs(sin(2*PI*t*3.5)), 0)"
    ).format(t_twist_start=dur * 0.42, t_twist_end=dur * 0.82)

    pan_x = (
        "(iw-ow)/2 + ((iw-ow)*0.38)*sin(2*PI*t/7.5) + "
        "if(between(t,{t_twist_start},{t_twist_end}), 14*sin(2*PI*t*14), 0)"
    ).format(t_twist_start=dur * 0.42, t_twist_end=dur * 0.82)

    pan_y = (
        "(ih-oh)/2 + ((ih-oh)*0.35)*cos(2*PI*t/8.5) + "
        "if(between(t,{t_twist_start},{t_twist_end}), 10*cos(2*PI*t*16), 0)"
    ).format(t_twist_start=dur * 0.42, t_twist_end=dur * 0.82)

    vf_parts = [
        "scale=1080:1920:force_original_aspect_ratio=increase",
        "crop=1080:1920",
        f"scale=w='trunc(1080*({zoom_expr})/2)*2':h='trunc(1920*({zoom_expr})/2)*2':eval=frame",
        f"crop=1080:1920:x='{pan_x}':y='{pan_y}'",
        "vignette=PI/6",
        "eq=contrast=1.04:saturation=1.08"
    ]

    if os.path.exists(ASS_FILE):
        vf_parts.append(f"ass={ASS_FILE}")

    vf_chain = ",".join(vf_parts)

    run_cmd([
        "ffmpeg", "-y", "-i", RAW_VIDEO,
        "-vf", vf_chain,
        "-r", "30", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
        "-an", "visual_styled.mp4"
    ])

def mix_audio_layers(dur, whoosh_path):
    bgm_path = find_asset("assets/bgm/*.mp3") or find_asset("assets/bgm/*.wav")

    # Titik SFX whoosh: awal hook (0.05s), masuk babak 2 (~22% durasi), dan masuk plot twist (~52% durasi)
    t1 = 50
    t2 = int(dur * 0.22 * 1000)
    t3 = int(dur * 0.52 * 1000)

    inputs = ["-i", VOICE_AUDIO, "-i", whoosh_path]
    filter_complex = [
        "[0:a]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,asplit=2[voice_main][voice_sc]",
        f"[1:a]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,asplit=3[w1][w2][w3]",
        f"[w1]adelay={t1}|{t1}[s1]",
        f"[w2]adelay={t2}|{t2}[s2]",
        f"[w3]adelay={t3}|{t3}[s3]",
        "[s1][s2][s3]amix=inputs=3:normalize=0,volume=0.45[sfx_mix]"
    ]

    if bgm_path:
        inputs.extend(["-stream_loop", "-1", "-i", bgm_path])
        # Auto-ducking BGM memakai sidechaincompress dari suara narator
        filter_complex.extend([
            f"[2:a]atrim=0:{dur:.3f},asetpts=PTS-STARTPTS,volume=0.22[bgm_raw]",
            "[bgm_raw][voice_sc]sidechaincompress=threshold=0.03:ratio=8:attack=40:release=350[bgm_ducked]",
            "[voice_main][bgm_ducked][sfx_mix]amix=inputs=3:duration=first:normalize=0,loudnorm=I=-14:TP=-1.0:LRA=9[aout]"
        ])
    else:
        filter_complex.extend([
            "[voice_sc]anullsink",
            "[voice_main][sfx_mix]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-14:TP=-1.0:LRA=9[aout]"
        ])

    cmd = ["ffmpeg", "-y"] + inputs + [
        "-filter_complex", ";".join(filter_complex),
        "-map", "[aout]", "-c:a", "aac", "-b:a", "192k", "audio_final.m4a"
    ]
    run_cmd(cmd)

if __name__ == "__main__":
    dur = get_duration(VOICE_AUDIO)
    whoosh = ensure_sfx_assets()
    build_dynamic_visual_and_subtitles(dur)
    mix_audio_layers(dur, whoosh)
    run_cmd([
        "ffmpeg", "-y",
        "-i", "visual_styled.mp4", "-i", "audio_final.m4a",
        "-c:v", "copy", "-c:a", "copy", "-shortest", FINAL_VIDEO
    ])
    print("Post-production video_final.mp4 selesai!")
