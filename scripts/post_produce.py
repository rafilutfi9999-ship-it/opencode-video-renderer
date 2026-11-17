import os
import glob
import subprocess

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
        run_cmd([
            "ffmpeg", "-y", "-f", "lavfi",
            "-i", "anoisesrc=d=0.40:c=pink:r=44100:a=0.30",
            "-af", "bandpass=f=700:w=450,afade=t=in:st=0:d=0.15,afade=t=out:st=0.20:d=0.20,volume=0.45",
            whoosh_path
        ])
    return whoosh_path

def render_clean_visual(dur):
    bg_video = find_asset("assets/bg_video/*.mp4")

    if bg_video:
        # Gunakan footage latar konsisten dari assets/bg_video/ dengan vignette & slow zoom
        vf = (
            "scale=1080:1920:force_original_aspect_ratio=increase,"
            "crop=1080:1920,"
            "scale=w='trunc(1080*(1.05+0.03*sin(2*PI*t/9.0))/2)*2':h='trunc(1920*(1.05+0.03*sin(2*PI*t/9.0))/2)*2':eval=frame,"
            "crop=1080:1920:x='(iw-ow)/2':y='(ih-oh)/2',"
            "eq=brightness=-0.12:contrast=1.08:saturation=0.90,"
            "vignette=PI/5,"
            f"ass={ASS_FILE}"
        )
        run_cmd([
            "ffmpeg", "-y", "-stream_loop", "-1", "-i", bg_video,
            "-t", f"{dur:.3f}", "-vf", vf,
            "-r", "30", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
            "-an", "visual_clean.mp4"
        ])
    else:
        # Latar gelap bertekstur sinematik (100% bersih tanpa karakter acak) + bingkai safe-zone + audio waveform halus di tengah
        fc = (
            f"color=c=#0D1117:s=1080x1920:r=30:d={dur:.3f},"
            "geq=r='13+10*sin(2*PI*(X/1080+t/14))':g='17+14*cos(2*PI*(Y/1920+t/12))':b='26+22*sin(2*PI*((X+Y)/2400+t/10))',"
            "vignette=PI/4[bg];"
            # Bingkai card area aman tengah (X=80..1000, Y=420..1240)
            "[bg]drawbox=x=80:y=420:w=920:h=820:color=#161B22@0.85:t=fill,"
            "drawbox=x=80:y=420:w=920:h=820:color=#30363D@0.9:t=3[card];"
            # Waveform suara narator halus di dalam area card tengah (Y=830)
            f"[1:a]showwaves=s=820x180:mode=cline:rate=30:colors=#38BDF8@0.85:scale=sqrt[wave];"
            "[card][wave]overlay=x=130:y=740:shortest=1[framed];"
            # Progress bar tipis di bawah card (Y=1234)
            f"[framed]drawbox=x=80:y=1234:w='920*(t/{dur:.3f})':h=6:color=#FACC15@0.95:t=fill,"
            f"ass={ASS_FILE}[vout]"
        )
        run_cmd([
            "ffmpeg", "-y", "-i", VOICE_AUDIO,
            "-filter_complex", fc,
            "-map", "[vout]", "-t", f"{dur:.3f}",
            "-r", "30", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
            "-an", "visual_clean.mp4"
        ])

def mix_audio_layers(dur, whoosh_path):
    bgm_path = find_asset("assets/bgm/*.mp3") or find_asset("assets/bgm/*.wav")

    # SFX whoosh halus di pembukaan (0.05s) dan transisi tengah (~50% durasi)
    t1 = 50
    t2 = int(dur * 0.50 * 1000)

    inputs = ["-i", VOICE_AUDIO, "-i", whoosh_path]
    filter_complex = [
        "[0:a]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,asplit=2[voice_main][voice_sc]",
        "[1:a]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,asplit=2[w1][w2]",
        f"[w1]adelay={t1}|{t1}[s1]",
        f"[w2]adelay={t2}|{t2}[s2]",
        "[s1][s2]amix=inputs=2:normalize=0,volume=0.40[sfx_mix]"
    ]

    if bgm_path:
        inputs.extend(["-stream_loop", "-1", "-i", bgm_path])
        filter_complex.extend([
            f"[2:a]atrim=0:{dur:.3f},asetpts=PTS-STARTPTS,volume=0.20[bgm_raw]",
            "[bgm_raw][voice_sc]sidechaincompress=threshold=0.03:ratio=8:attack=40:release=350[bgm_ducked]",
            "[voice_main][bgm_ducked][sfx_mix]amix=inputs=3:duration=first:normalize=0,loudnorm=I=-14:TP=-1.0:LRA=9[aout]"
        ])
    else:
        filter_complex.extend([
            "[voice_sc]anullsink",
            "[voice_main][sfx_mix]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-14:TP=-1.0:LRA=9[aout]"
        ])

    run_cmd([
        "ffmpeg", "-y", *inputs,
        "-filter_complex", ";".join(filter_complex),
        "-map", "[aout]", "-c:a", "aac", "-b:a", "192k", "audio_final.m4a"
    ])

if __name__ == "__main__":
    dur = get_duration(VOICE_AUDIO)
    whoosh = ensure_sfx_assets()
    render_clean_visual(dur)
    mix_audio_layers(dur, whoosh)
    run_cmd([
        "ffmpeg", "-y",
        "-i", "visual_clean.mp4", "-i", "audio_final.m4a",
        "-c:v", "copy", "-c:a", "copy", "-shortest", FINAL_VIDEO
    ])
    print("Render video bersih & safe-zone selesai!")
