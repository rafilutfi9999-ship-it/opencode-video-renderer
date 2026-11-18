import os
import glob
import math
import random
import zipfile
import subprocess

VOICE_AUDIO = "voice.mp3"
ASS_FILE = "subtitles.ass"
FINAL_VIDEO = "video_final.mp4"
SKILL_ZIP = "faceless-shorts-skill.zip"
TAIL_PAD = 0.65       # Jeda penutup 0.65 detik agar akhir kalimat tidak terpotong
SHOT_DURATION = 2.20  # Pergantian shot & gerak kamera baru setiap 2.2 detik


def run_cmd(cmd):
    subprocess.run(cmd, check=True)


def get_duration(path):
    res = subprocess.check_output([
        "ffprobe", "-v", "error", "-show_entries", "format=duration",
        "-of", "default=noprint_wrappers=1:nokey=1", path
    ]).decode().strip()
    return float(res)


def list_assets(patterns):
    files = []
    for pat in patterns:
        files.extend(glob.glob(pat))
    return sorted(set(files))


def extract_fonts_from_zip(zip_path=SKILL_ZIP):
    if not os.path.exists(zip_path):
        return
    with zipfile.ZipFile(zip_path, "r") as zf:
        for member in zf.namelist():
            if member.startswith("__MACOSX") or member.endswith("/"):
                continue
            if member.lower().endswith((".ttf", ".otf")):
                out_path = os.path.join("assets/fonts", os.path.basename(member))
                if not os.path.exists(out_path):
                    with zf.open(member) as src, open(out_path, "wb") as dst:
                        dst.write(src.read())
                    print(f"Font diekstrak dari ZIP: {out_path}")


def ensure_directories():
    os.makedirs("assets/sfx", exist_ok=True)
    os.makedirs("assets/fonts", exist_ok=True)
    os.makedirs("assets/bg_video", exist_ok=True)
    os.makedirs("assets/bg_images", exist_ok=True)
    os.makedirs("assets/characters", exist_ok=True)
    os.makedirs("assets/bgm", exist_ok=True)
    extract_fonts_from_zip()


def ensure_sfx_assets():
    whoosh_files = list_assets(["assets/sfx/*whoosh*.*"])
    if whoosh_files:
        return whoosh_files[0]
    whoosh_path = "assets/sfx/auto_whoosh.wav"
    run_cmd([
        "ffmpeg", "-y", "-f", "lavfi",
        "-i", "anoisesrc=d=0.35:c=pink:r=44100:a=0.28",
        "-af", "bandpass=f=750:w=450,afade=t=in:st=0:d=0.12,afade=t=out:st=0.18:d=0.17,volume=0.42",
        whoosh_path
    ])
    return whoosh_path


def camera_motion_filter(shot_idx, shot_dur):
    mode = shot_idx % 4
    d = max(shot_dur, 0.5)
    if mode == 0:
        # Push-In (Zoom mendekat)
        return (
            f"scale=w='trunc(1080*(1.02+0.12*(t/{d:.3f}))/2)*2':"
            f"h='trunc(1920*(1.02+0.12*(t/{d:.3f}))/2)*2':eval=frame,"
            "crop=1080:1920:x='(iw-1080)/2':y='(ih-1920)/2'"
        )
    elif mode == 1:
        # Pan Kanan
        return (
            "scale=1220:2168,"
            f"crop=1080:1920:x='min(iw-1080,max(0,(iw-1080)*(t/{d:.3f})))':y='(ih-1920)/2'"
        )
    elif mode == 2:
        # Pan Kiri
        return (
            "scale=1220:2168,"
            f"crop=1080:1920:x='min(iw-1080,max(0,(iw-1080)*(1.0-t/{d:.3f})))':y='(ih-1920)/2'"
        )
    else:
        # Pull-Back (Zoom menjauh)
        return (
            f"scale=w='trunc(1080*(1.14-0.12*(t/{d:.3f}))/2)*2':"
            f"h='trunc(1920*(1.14-0.12*(t/{d:.3f}))/2)*2':eval=frame,"
            "crop=1080:1920:x='(iw-1080)/2':y='(ih-1920)/2'"
        )


def build_stylized_world_clip(shot_idx, shot_dur, out_mp4):
    world = shot_idx % 3
    if world == 0:
        # Sunny Main Street
        sky_rgb = "r='115+15*sin(2*PI*T/8)':g='195+15*cos(2*PI*T/9)':b='245'"
        ground_color = "#D99B52"
    elif world == 1:
        # Inside Warm Room
        sky_rgb = "r='155+18*sin(2*PI*T/7)':g='58+12*cos(2*PI*T/8)':b='52'"
        ground_color = "#8C5230"
    else:
        # Sunset Meadow
        sky_rgb = "r='235+12*sin(2*PI*T/8)':g='145+18*cos(2*PI*T/9)':b='175'"
        ground_color = "#4F9D45"

    cam = camera_motion_filter(shot_idx, shot_dur)
    fc = (
        f"color=c=#87CEEB:s=1240x2204:r=30:d={shot_dur:.3f},"
        f"geq={sky_rgb}[sky];"
        f"color=c={ground_color}:s=1240x760:r=30:d={shot_dur:.3f}[gnd];"
        "[sky][gnd]overlay=x=0:y=1444[scene];"
        "[scene]drawbox=x=0:y=1438:w=1240:h=12:color=#1E1E1E@0.85:t=fill,"
        f"{cam},vignette=PI/6[vout]"
    )
    run_cmd([
        "ffmpeg", "-y", "-filter_complex", fc,
        "-map", "[vout]", "-t", f"{shot_dur:.3f}",
        "-r", "30", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
        "-an", out_mp4
    ])


def render_clean_visual(total_dur):
    os.makedirs("tmp_shots", exist_ok=True)
    bg_videos = list_assets(["assets/bg_video/*.mp4", "assets/bg_video/*.mov"])
    bg_images = list_assets(["assets/bg_images/*.png", "assets/bg_images/*.jpg", "assets/bg_images/*.jpeg"])
    char_images = list_assets(["assets/characters/*.png"])

    num_shots = max(1, math.ceil(total_dur / SHOT_DURATION))
    shot_files = []
    bg_vid_dur = get_duration(bg_videos[0]) if bg_videos else 0.0

    for i in range(num_shots):
        start_t = i * SHOT_DURATION
        cur_dur = min(SHOT_DURATION, total_dur - start_t)
        if cur_dur <= 0.05:
            break

        shot_out = f"tmp_shots/shot_{i:03d}.mp4"
        cam = camera_motion_filter(i, cur_dur)

        if bg_videos:
            vid = bg_videos[i % len(bg_videos)]
            seek_t = (i * 3.5) % max(1.0, bg_vid_dur - cur_dur) if bg_vid_dur > cur_dur else 0.0
            vf = (
                "scale=1240:2204:force_original_aspect_ratio=increase,"
                "crop=1240:2204,"
                f"{cam},"
                "eq=brightness=-0.08:contrast=1.08:saturation=1.05,"
                "vignette=PI/5"
            )
            run_cmd([
                "ffmpeg", "-y", "-ss", f"{seek_t:.2f}", "-stream_loop", "-1", "-i", vid,
                "-t", f"{cur_dur:.3f}", "-vf", vf,
                "-r", "30", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
                "-an", shot_out
            ])
        elif bg_images:
            img = bg_images[i % len(bg_images)]
            vf = (
                "scale=1240:2204:force_original_aspect_ratio=increase,"
                "crop=1240:2204,"
                f"{cam},"
                "eq=brightness=-0.05:contrast=1.06:saturation=1.05,"
                "vignette=PI/5"
            )
            run_cmd([
                "ffmpeg", "-y", "-loop", "1", "-i", img,
                "-t", f"{cur_dur:.3f}", "-vf", vf,
                "-r", "30", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
                "-an", shot_out
            ])
        else:
            build_stylized_world_clip(i, cur_dur, shot_out)

        if char_images:
            char_png = char_images[i % len(char_images)]
            shot_with_char = f"tmp_shots/shot_char_{i:03d}.mp4"
            fc_char = (
                "[1:v]scale=-1:940[char];"
                "[0:v][char]overlay=x='(W-w)/2':y='H-h-150+10*sin(2*PI*t/1.6)':shortest=1[vout]"
            )
            run_cmd([
                "ffmpeg", "-y", "-i", shot_out, "-loop", "1", "-i", char_png,
                "-filter_complex", fc_char, "-map", "[vout]",
                "-t", f"{cur_dur:.3f}", "-r", "30",
                "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
                "-an", shot_with_char
            ])
            shot_out = shot_with_char

        shot_files.append(f"file '{os.path.abspath(shot_out)}'")

    concat_txt = "tmp_shots/shots_concat.txt"
    with open(concat_txt, "w", encoding="utf-8") as f:
        f.write("\n".join(shot_files) + "\n")

    stitched_visual = "tmp_shots/stitched_visual.mp4"
    run_cmd([
        "ffmpeg", "-y", "-f", "concat", "-safe", "0",
        "-i", concat_txt, "-c", "copy", stitched_visual
    ])

    run_cmd([
        "ffmpeg", "-y", "-i", stitched_visual,
        "-vf", f"ass={ASS_FILE}:fontsdir=assets/fonts",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
        "-an", "visual_clean.mp4"
    ])


def mix_audio_layers(total_dur, whoosh_path):
    bgm_files = list_assets(["assets/bgm/*.mp3", "assets/bgm/*.wav"])
    bgm_path = random.choice(bgm_files) if bgm_files else None

    t1 = 50
    t2 = int(total_dur * 0.45 * 1000)

    inputs = ["-i", VOICE_AUDIO, "-i", whoosh_path]
    filter_complex = [
        f"[0:a]apad=pad_dur={TAIL_PAD:.2f},aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,asplit=2[voice_main][voice_sc]",
        "[1:a]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,asplit=2[w1][w2]",
        f"[w1]adelay={t1}|{t1}[s1]",
        f"[w2]adelay={t2}|{t2}[s2]",
        "[s1][s2]amix=inputs=2:normalize=0,volume=0.38[sfx_mix]"
    ]

    if bgm_path:
        inputs.extend(["-stream_loop", "-1", "-i", bgm_path])
        filter_complex.extend([
            f"[2:a]atrim=0:{total_dur:.3f},asetpts=PTS-STARTPTS,volume=0.20[bgm_raw]",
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
    ensure_directories()
    voice_dur = get_duration(VOICE_AUDIO)
    total_dur = voice_dur + TAIL_PAD
    whoosh = ensure_sfx_assets()
    render_clean_visual(total_dur)
    mix_audio_layers(total_dur, whoosh)
    run_cmd([
        "ffmpeg", "-y",
        "-i", "visual_clean.mp4", "-i", "audio_final.m4a",
        "-c:v", "copy", "-c:a", "copy", "-shortest", FINAL_VIDEO
    ])
    print(f"Render video bergaya style-sheet selesai! Total durasi: {total_dur:.2f} detik")
