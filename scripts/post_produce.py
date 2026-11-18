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
SHOT_DURATION = 2.20  # Pergantian shot, ekspresi & gerak kamera baru setiap 2.2 detik


def run_cmd(cmd):
    subprocess.run(cmd, check=True)


def get_duration(path):
    res = subprocess.check_output([
        "ffprobe", "-v", "error", "-show_entries", "format=duration",
        "-of", "default=noprint_wrappers=1:nokey=1", path
    ]).decode().strip()
    return float(res)


def has_alpha_channel(img_path):
    try:
        out = subprocess.check_output([
            "ffprobe", "-v", "error", "-select_streams", "v:0",
            "-show_entries", "stream=pix_fmt",
            "-of", "default=noprint_wrappers=1:nokey=1", img_path
        ]).decode().strip().lower()
        return any(k in out for k in ("rgba", "yuva", "ya8", "ya16", "argb", "bgra", "abgr", "pal8"))
    except Exception:
        return False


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
        return (
            f"scale=w='trunc(1080*(1.02+0.12*(t/{d:.3f}))/2)*2':"
            f"h='trunc(1920*(1.02+0.12*(t/{d:.3f}))/2)*2':eval=frame,"
            "crop=1080:1920:x='(iw-1080)/2':y='(ih-1920)/2'"
        )
    elif mode == 1:
        return (
            "scale=1220:2168,"
            f"crop=1080:1920:x='min(iw-1080,max(0,(iw-1080)*(t/{d:.3f})))':y='(ih-1920)/2'"
        )
    elif mode == 2:
        return (
            "scale=1220:2168,"
            f"crop=1080:1920:x='min(iw-1080,max(0,(iw-1080)*(1.0-t/{d:.3f})))':y='(ih-1920)/2'"
        )
    else:
        return (
            f"scale=w='trunc(1080*(1.14-0.12*(t/{d:.3f}))/2)*2':"
            f"h='trunc(1920*(1.14-0.12*(t/{d:.3f}))/2)*2':eval=frame,"
            "crop=1080:1920:x='(iw-1080)/2':y='(ih-1920)/2'"
        )


def build_atmospheric_world_clip(shot_idx, shot_dur, out_mp4):
    theme = shot_idx % 3
    bokeh = "exp(-14*(1-sin(X*0.036+T*1.6)*cos(Y*0.036-T*1.2)))"
    ridge1 = "gt(Y,H*(0.73+0.035*sin(X*0.015+0.8)))"
    ridge2 = "gt(Y,H*(0.81+0.045*cos(X*0.019-0.6)))"

    if theme == 0:
        r_expr = f"lte({ridge1},0)*(14+18*(Y/H)+130*{bokeh})+gt({ridge1},0)*lte({ridge2},0)*16+gt({ridge2},0)*8"
        g_expr = f"lte({ridge1},0)*(22+36*(Y/H)+12*sin(2*PI*(X/W+T/8))+190*{bokeh})+gt({ridge1},0)*lte({ridge2},0)*26+gt({ridge2},0)*14"
        b_expr = f"lte({ridge1},0)*(52+64*(Y/H)+18*cos(2*PI*(Y/H+T/10))+230*{bokeh})+gt({ridge1},0)*lte({ridge2},0)*52+gt({ridge2},0)*28"
    elif theme == 1:
        sun = "1/(1+(((X-310)*(X-310)+(Y-730)*(Y-730))/36000))"
        r_expr = f"lte({ridge1},0)*(85+150*(Y/H)+110*{sun}+210*{bokeh})+gt({ridge1},0)*lte({ridge2},0)*54+gt({ridge2},0)*26"
        g_expr = f"lte({ridge1},0)*(38+110*(Y/H)+85*{sun}+165*{bokeh})+gt({ridge1},0)*lte({ridge2},0)*24+gt({ridge2},0)*12"
        b_expr = f"lte({ridge1},0)*(92+36*sin(PI*(Y/H))+35*{sun}+70*{bokeh})+gt({ridge1},0)*lte({ridge2},0)*38+gt({ridge2},0)*22"
    else:
        r_expr = f"lte({ridge1},0)*(10+22*(Y/H)+70*{bokeh})+gt({ridge1},0)*lte({ridge2},0)*12+gt({ridge2},0)*6"
        g_expr = f"lte({ridge1},0)*(38+88*(Y/H)+16*sin(2*PI*(X/W-T/8))+215*{bokeh})+gt({ridge1},0)*lte({ridge2},0)*40+gt({ridge2},0)*22"
        b_expr = f"lte({ridge1},0)*(48+78*(Y/H)+14*cos(2*PI*(Y/H+T/9))+195*{bokeh})+gt({ridge1},0)*lte({ridge2},0)*38+gt({ridge2},0)*24"

    cam = camera_motion_filter(shot_idx, shot_dur)
    vf = (
        f"geq=r='{r_expr}':g='{g_expr}':b='{b_expr}',"
        "scale=1240:2204:flags=bilinear,"
        f"{cam},"
        "vignette=PI/5"
    )
    run_cmd([
        "ffmpeg", "-y", "-f", "lavfi",
        "-i", f"color=c=black:s=620x1102:r=30:d={shot_dur:.3f}",
        "-vf", vf,
        "-t", f"{shot_dur:.3f}", "-r", "30",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
        "-an", out_mp4
    ])


def render_clean_visual(total_dur):
    os.makedirs("tmp_shots", exist_ok=True)
    bg_videos = list_assets(["assets/bg_video/*.mp4", "assets/bg_video/*.mov"])
    bg_images = list_assets(["assets/bg_images/*.png", "assets/bg_images/*.jpg", "assets/bg_images/*.jpeg"])
    char_images = list_assets(["assets/characters/*.png", "assets/characters/*.jpg", "assets/characters/*.jpeg"])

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
            build_atmospheric_world_clip(i, cur_dur, shot_out)

        if char_images:
            char_file = char_images[i % len(char_images)]
            shot_with_char = f"tmp_shots/shot_char_{i:03d}.mp4"
            alpha_chain = "format=rgba" if has_alpha_channel(char_file) else "format=rgba,colorkey=0xFF00FF:0.28:0.08"
            fc_char = (
                f"[1:v]scale=-1:860,{alpha_chain}[char];"
                "[0:v][char]overlay=x='(W-w)/2':y='H-h-60+10*sin(2*PI*t/1.8)':shortest=1[vout]"
            )
            run_cmd([
                "ffmpeg", "-y", "-i", shot_out, "-loop", "1", "-i", char_file,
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

    fc_final = (
        f"color=c=#FACC15:s=1080x8:r=30:d={total_dur:.3f}[bar];"
        f"[0:v][bar]overlay=x='-1080+1080*(t/{total_dur:.3f})':y=0:shortest=1,"
        f"ass={ASS_FILE}:fontsdir=assets/fonts[vout]"
    )
    run_cmd([
        "ffmpeg", "-y", "-i", stitched_visual,
        "-filter_complex", fc_final, "-map", "[vout]",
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
    print(f"Render video karakter + latar atmosferik selesai! Total durasi: {total_dur:.2f} detik")
