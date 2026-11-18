import os
import sys
import glob
import json
import math
import random
import zipfile
import subprocess

try:
    from PIL import Image, ImageDraw, ImageFont
except ImportError:
    subprocess.run([sys.executable, "-m", "pip", "install", "-q", "pillow"], check=False)
    from PIL import Image, ImageDraw, ImageFont

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS_DIR = os.path.join(REPO_ROOT, "assets") if os.path.isdir(os.path.join(REPO_ROOT, "assets")) else os.path.abspath("assets")

VOICE_AUDIO = "voice.mp3"
ASS_FILE = "subtitles.ass"
TIMELINE_FILE = "scenes_timeline.json"
FINAL_VIDEO = "video_final.mp4"
SKILL_ZIP = os.path.join(REPO_ROOT, "faceless-shorts-skill.zip")
TAIL_PAD = 0.65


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


def list_assets(subfolder, extensions):
    files = []
    target_dir = os.path.join(ASSETS_DIR, subfolder)
    for ext in extensions:
        files.extend(glob.glob(os.path.join(target_dir, f"*.{ext}")))
        files.extend(glob.glob(os.path.join(target_dir, f"*.{ext.upper()}")))
    return sorted(set(files))


def extract_fonts_from_zip(zip_path=SKILL_ZIP):
    if not os.path.exists(zip_path):
        return
    fonts_dir = os.path.join(ASSETS_DIR, "fonts")
    with zipfile.ZipFile(zip_path, "r") as zf:
        for member in zf.namelist():
            if member.startswith("__MACOSX") or member.endswith("/"):
                continue
            if member.lower().endswith((".ttf", ".otf")):
                out_path = os.path.join(fonts_dir, os.path.basename(member))
                if not os.path.exists(out_path):
                    with zf.open(member) as src, open(out_path, "wb") as dst:
                        dst.write(src.read())


def ensure_directories():
    for sub in ("sfx", "fonts", "bg_video", "bg_images", "characters", "bgm"):
        os.makedirs(os.path.join(ASSETS_DIR, sub), exist_ok=True)
    extract_fonts_from_zip()


def ensure_sfx_assets():
    whoosh_path = os.path.join(ASSETS_DIR, "sfx", "auto_whoosh.wav")
    if not os.path.exists(whoosh_path):
        run_cmd([
            "ffmpeg", "-y", "-f", "lavfi",
            "-i", "anoisesrc=d=0.32:c=pink:r=44100:a=0.28",
            "-af", "bandpass=f=780:w=440,afade=t=in:st=0:d=0.10,afade=t=out:st=0.16:d=0.16,volume=0.42",
            whoosh_path
        ])

    ding_path = os.path.join(ASSETS_DIR, "sfx", "auto_ding.wav")
    if not os.path.exists(ding_path):
        run_cmd([
            "ffmpeg", "-y", "-f", "lavfi",
            "-i", "sine=f=1046:r=44100:d=0.28",
            "-af", "afade=t=in:st=0:d=0.015,afade=t=out:st=0.06:d=0.22,volume=0.30",
            ding_path
        ])
    return whoosh_path, ding_path


def load_font(size):
    font_files = list_assets("fonts", ["otf", "ttf"])
    preferred = [f for f in font_files if "black" in os.path.basename(f).lower() or "bold" in os.path.basename(f).lower()]
    chosen = preferred[0] if preferred else (font_files[0] if font_files else None)
    if chosen:
        try:
            return ImageFont.truetype(chosen, size)
        except Exception:
            pass
    for sys_font in ("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf"):
        if os.path.exists(sys_font):
            return ImageFont.truetype(sys_font, size)
    return ImageFont.load_default()


def build_scene_hud_png(scene, out_png):
    img = Image.new("RGBA", (1080, 1920), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    font_banner = load_font(34)
    font_label = load_font(24)
    font_odds = load_font(54)

    # Banner Babak (Kiri Atas)
    banner_txt = scene.get("banner", "SKENARIO").upper()
    bbox_b = draw.textbbox((0, 0), banner_txt, font=font_banner)
    bw = (bbox_b[2] - bbox_b[0]) + 52
    bh = 68
    draw.rounded_rectangle([48, 95, 48 + bw, 95 + bh], radius=18, fill=(15, 23, 42, 225), outline=(250, 204, 21, 255), width=3)
    draw.text((48 + 26, 95 + 14), banner_txt, font=font_banner, fill=(250, 204, 21, 255))

    # Kotak HUD Peluang Selamat (Kanan Atas)
    odds = int(scene.get("odds", 50))
    delta = int(scene.get("odds_delta", 0))
    if delta > 0:
        accent = (34, 197, 94, 255)
    elif delta < 0 or odds < 35:
        accent = (239, 68, 68, 255)
    else:
        accent = (250, 204, 21, 255)

    hud_x1, hud_y1, hud_x2, hud_y2 = 640, 95, 1032, 222
    draw.rounded_rectangle([hud_x1, hud_y1, hud_x2, hud_y2], radius=22, fill=(15, 23, 42, 230), outline=accent, width=4)
    draw.text((hud_x1 + 24, hud_y1 + 14), "PELUANG SELAMAT", font=font_label, fill=(226, 232, 240, 255))
    draw.text((hud_x1 + 24, hud_y1 + 46), f"{odds}%", font=font_odds, fill=accent)

    tri_x = hud_x2 - 58
    tri_y = hud_y1 + 78
    if delta > 0:
        draw.polygon([(tri_x, tri_y - 18), (tri_x - 18, tri_y + 14), (tri_x + 18, tri_y + 14)], fill=(34, 197, 94, 255))
    elif delta < 0:
        draw.polygon([(tri_x, tri_y + 18), (tri_x - 18, tri_y - 14), (tri_x + 18, tri_y - 14)], fill=(239, 68, 68, 255))

    img.save(out_png)


def build_world_background_png(world, scene_idx, out_png):
    # Render latar atmosferik 1200x2134 super cepat via Pillow (< 0.05 detik/gambar)
    W, H = 1200, 2134
    w = world.lower()

    if any(k in w for k in ("danger", "zombie", "red", "alarm", "fire")):
        top_c, bot_c = (45, 10, 18), (165, 32, 42)
        glow_c = (255, 110, 90)
        hill1_c, hill2_c = (32, 10, 14), (16, 5, 8)
    elif any(k in w for k in ("sunset", "meadow", "warm", "outside")):
        top_c, bot_c = (52, 28, 78), (225, 115, 68)
        glow_c = (255, 215, 130)
        hill1_c, hill2_c = (46, 24, 42), (22, 12, 24)
    elif any(k in w for k in ("bunker", "market", "inside", "room")):
        top_c, bot_c = (10, 32, 40), (28, 115, 105)
        glow_c = (130, 255, 220)
        hill1_c, hill2_c = (12, 34, 34), (6, 18, 20)
    else:
        top_c, bot_c = (12, 20, 48), (36, 78, 148)
        glow_c = (160, 215, 255)
        hill1_c, hill2_c = (14, 24, 46), (8, 12, 26)

    base = Image.new("RGBA", (W, H), (0, 0, 0, 255))
    draw = ImageDraw.Draw(base)
    for y in range(H):
        t = y / (H - 1)
        r = int(top_c[0] + (bot_c[0] - top_c[0]) * t)
        g = int(top_c[1] + (bot_c[1] - top_c[1]) * t)
        b = int(top_c[2] + (bot_c[2] - top_c[2]) * t)
        draw.line([(0, y), (W, y)], fill=(r, g, b, 255))

    # Partikel cahaya bokeh organik (acak non-grid)
    overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    odraw = ImageDraw.Draw(overlay)
    rng = random.Random(scene_idx * 97 + 13)
    for _ in range(36):
        cx = rng.randint(40, W - 40)
        cy = rng.randint(80, int(H * 0.72))
        rad = rng.randint(10, 52)
        alpha = rng.randint(18, 55)
        odraw.ellipse([cx - rad, cy - rad, cx + rad, cy + rad], fill=(glow_c[0], glow_c[1], glow_c[2], alpha))
        core = max(3, rad // 3)
        odraw.ellipse([cx - core, cy - core, cx + core, cy + core], fill=(255, 255, 255, min(140, alpha * 2)))

    base = Image.alpha_composite(base, overlay)
    hdraw = ImageDraw.Draw(base)

    # Siluet lanskap 2 lapis di bagian bawah
    pts1 = [(0, H)]
    for x in range(0, W + 40, 40):
        y = int(H * 0.73 + 55 * math.sin(x * 0.006 + scene_idx * 1.1) + 25 * math.cos(x * 0.014))
        pts1.append((x, y))
    pts1.append((W, H))
    hdraw.polygon(pts1, fill=(hill1_c[0], hill1_c[1], hill1_c[2], 255))

    pts2 = [(0, H)]
    for x in range(0, W + 40, 40):
        y = int(H * 0.81 + 65 * math.cos(x * 0.007 - scene_idx * 0.8) + 20 * math.sin(x * 0.017))
        pts2.append((x, y))
    pts2.append((W, H))
    hdraw.polygon(pts2, fill=(hill2_c[0], hill2_c[1], hill2_c[2], 255))

    base.convert("RGB").save(out_png, "PNG")


def select_character_for_expression(char_files, expression, fallback_idx):
    if not char_files:
        return None
    expr = expression.lower().strip()
    aliases = {
        "neutral": "flat",
        "calm": "flat",
        "smug": "shy",
        "laugh": "happy",
        "smile": "happy",
        "surprised": "shock",
        "scared": "shock",
        "worried": "sick",
        "sad": "sick",
        "mad": "angry",
    }
    target = aliases.get(expr, expr)
    for f in char_files:
        if target in os.path.basename(f).lower():
            return f
    return char_files[fallback_idx % len(char_files)]


def fast_camera_crop(scene_idx, dur, shake=False):
    # Gerak kamera murni via crop pada kanvas 1200x2134 (super ringan, >100 fps di CPU)
    d = max(dur, 0.25)
    if shake:
        return "crop=1080:1920:x='60+18*sin(28*t)':y='107+14*cos(33*t)'"
    mode = scene_idx % 4
    if mode == 0:
        return f"crop=1080:1920:x='120*min(1,t/{d:.3f})':y='107'"
    elif mode == 1:
        return f"crop=1080:1920:x='120*max(0,1-t/{d:.3f})':y='107'"
    elif mode == 2:
        return f"crop=1080:1920:x='20+80*min(1,t/{d:.3f})':y='40+130*min(1,t/{d:.3f})'"
    else:
        return f"crop=1080:1920:x='20+80*max(0,1-t/{d:.3f})':y='40+130*max(0,1-t/{d:.3f})'"


def render_clean_visual(total_dur, scenes):
    os.makedirs("tmp_shots", exist_ok=True)
    bg_videos = list_assets("bg_video", ["mp4", "mov"])
    bg_images = list_assets("bg_images", ["png", "jpg", "jpeg"])
    char_images = list_assets("characters", ["png", "jpg", "jpeg"])
    print(f"ASSETS_DIR: {ASSETS_DIR} | Karakter tersedia: {len(char_images)} file")

    shot_files = []
    bg_vid_dur = get_duration(bg_videos[0]) if bg_videos else 0.0

    for sc_i, sc in enumerate(scenes):
        sc_start = sc["start"]
        sc_end = total_dur if sc_i == len(scenes) - 1 else sc["end"]
        sc_dur = max(0.25, sc_end - sc_start)

        hud_png = f"tmp_shots/hud_{sc_i:03d}.png"
        build_scene_hud_png(sc, hud_png)

        char_file = select_character_for_expression(char_images, sc.get("expression", "flat"), sc_i)
        is_danger = sc.get("odds_delta", 0) < -15 or sc.get("expression") in ("shock", "angry")
        cam_crop = fast_camera_crop(sc_i, sc_dur, shake=is_danger)

        comp_out = f"tmp_shots/scene_{sc_i:03d}.mp4"

        if bg_videos:
            vid = bg_videos[sc_i % len(bg_videos)]
            seek_t = (sc_i * 4.0) % max(1.0, bg_vid_dur - sc_dur) if bg_vid_dur > sc_dur else 0.0
            bg_inputs = ["-ss", f"{seek_t:.2f}", "-stream_loop", "-1", "-i", vid]
            bg_chain = f"[0:v]scale=1200:2134:force_original_aspect_ratio=increase,crop=1200:2134,{cam_crop},eq=brightness=-0.06:contrast=1.06[bg]"
        elif bg_images:
            img = bg_images[sc_i % len(bg_images)]
            bg_inputs = ["-loop", "1", "-framerate", "30", "-i", img]
            bg_chain = f"[0:v]scale=1200:2134:force_original_aspect_ratio=increase,crop=1200:2134,{cam_crop},eq=brightness=-0.05:contrast=1.05[bg]"
        else:
            bg_png = f"tmp_shots/bg_{sc_i:03d}.png"
            build_world_background_png(sc.get("world", "market"), sc_i, bg_png)
            bg_inputs = ["-loop", "1", "-framerate", "30", "-i", bg_png]
            bg_chain = f"[0:v]{cam_crop}[bg]"

        if char_file:
            alpha_chain = "format=rgba" if has_alpha_channel(char_file) else "format=rgba,colorkey=0xFF00FF:0.28:0.08"
            fc = (
                f"{bg_chain};"
                f"[1:v]scale=-1:820,{alpha_chain}[char];"
                "[bg][char]overlay=x='(W-w)/2':y='H-h-35+10*sin(2*PI*t/1.7)':shortest=1[with_char];"
                "[with_char][2:v]overlay=x=0:y=0:shortest=1[vout]"
            )
            run_cmd([
                "ffmpeg", "-y",
                *bg_inputs,
                "-loop", "1", "-framerate", "30", "-i", char_file,
                "-loop", "1", "-framerate", "30", "-i", hud_png,
                "-filter_complex", fc, "-map", "[vout]",
                "-t", f"{sc_dur:.3f}", "-r", "30",
                "-c:v", "libx264", "-preset", "ultrafast", "-crf", "21", "-pix_fmt", "yuv420p",
                "-an", comp_out
            ])
        else:
            fc = (
                f"{bg_chain};"
                "[bg][1:v]overlay=x=0:y=0:shortest=1[vout]"
            )
            run_cmd([
                "ffmpeg", "-y",
                *bg_inputs,
                "-loop", "1", "-framerate", "30", "-i", hud_png,
                "-filter_complex", fc, "-map", "[vout]",
                "-t", f"{sc_dur:.3f}", "-r", "30",
                "-c:v", "libx264", "-preset", "ultrafast", "-crf", "21", "-pix_fmt", "yuv420p",
                "-an", comp_out
            ])

        shot_files.append(f"file '{os.path.abspath(comp_out)}'")

    concat_txt = "tmp_shots/shots_concat.txt"
    with open(concat_txt, "w", encoding="utf-8") as f:
        f.write("\n".join(shot_files) + "\n")

    stitched_visual = "tmp_shots/stitched_visual.mp4"
    run_cmd([
        "ffmpeg", "-y", "-f", "concat", "-safe", "0",
        "-i", concat_txt, "-c", "copy", stitched_visual
    ])

    fonts_dir = os.path.join(ASSETS_DIR, "fonts").replace("\\", "/")
    fc_final = (
        f"color=c=#FACC15:s=1080x10:r=30:d={total_dur:.3f}[bar];"
        f"[0:v][bar]overlay=x='-1080+1080*(t/{total_dur:.3f})':y=0:shortest=1,"
        f"ass={ASS_FILE}:fontsdir='{fonts_dir}'[vout]"
    )
    run_cmd([
        "ffmpeg", "-y", "-i", stitched_visual,
        "-filter_complex", fc_final, "-map", "[vout]",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p",
        "-an", "visual_clean.mp4"
    ])


def mix_audio_layers(total_dur, scenes, whoosh_path, ding_path):
    bgm_files = list_assets("bgm", ["mp3", "wav"])
    bgm_path = random.choice(bgm_files) if bgm_files else None

    inputs = ["-i", VOICE_AUDIO, "-i", whoosh_path, "-i", ding_path]
    filter_complex = [
        f"[0:a]apad=pad_dur={TAIL_PAD:.2f},aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,asplit=2[voice_main][voice_sc]"
    ]

    sfx_delays = []
    for sc in scenes:
        ms = max(40, int(sc["start"] * 1000))
        if sc["index"] == 0 or sc["index"] % 2 == 0:
            sfx_delays.append((1, ms))
        if sc.get("odds_delta", 0) != 0 and sc["index"] > 0:
            sfx_delays.append((2, ms + 80))

    sfx_delays = sfx_delays[:10]
    w_count = sum(1 for src, _ in sfx_delays if src == 1)
    d_count = sum(1 for src, _ in sfx_delays if src == 2)

    if w_count > 0:
        w_labels = "".join(f"[w{i}]" for i in range(w_count))
        filter_complex.append(f"[1:a]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,asplit={w_count}{w_labels}")
    else:
        filter_complex.append("[1:a]anullsink")

    if d_count > 0:
        d_labels = "".join(f"[d{i}]" for i in range(d_count))
        filter_complex.append(f"[2:a]aformat=sample_fmts=fltp:sample_rates=44100:channel_layouts=stereo,asplit={d_count}{d_labels}")
    else:
        filter_complex.append("[2:a]anullsink")

    w_i, d_i = 0, 0
    sfx_out_labels = []
    for idx, (src, ms) in enumerate(sfx_delays):
        lbl = f"[sx{idx}]"
        if src == 1:
            filter_complex.append(f"[w{w_i}]adelay={ms}|{ms}{lbl}")
            w_i += 1
        else:
            filter_complex.append(f"[d{d_i}]adelay={ms}|{ms}{lbl}")
            d_i += 1
        sfx_out_labels.append(lbl)

    if sfx_out_labels:
        filter_complex.append(f"{''.join(sfx_out_labels)}amix=inputs={len(sfx_out_labels)}:normalize=0,volume=0.38[sfx_mix]")
    else:
        filter_complex.append("anullsrc=r=44100:cl=stereo:d=1[sfx_mix]")

    if bgm_path:
        inputs.extend(["-stream_loop", "-1", "-i", bgm_path])
        filter_complex.extend([
            f"[3:a]atrim=0:{total_dur:.3f},asetpts=PTS-STARTPTS,volume=0.20[bgm_raw]",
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

    if os.path.exists(TIMELINE_FILE):
        with open(TIMELINE_FILE, "r", encoding="utf-8") as f:
            scenes = json.load(f)
    else:
        scenes = [{
            "index": 0, "start": 0.0, "end": total_dur,
            "odds": 45, "odds_delta": 0, "banner": "SKENARIO",
            "expression": "flat", "world": "market"
        }]

    whoosh, ding = ensure_sfx_assets()
    render_clean_visual(total_dur, scenes)
    mix_audio_layers(total_dur, scenes, whoosh, ding)
    run_cmd([
        "ffmpeg", "-y",
        "-i", "visual_clean.mp4", "-i", "audio_final.m4a",
        "-c:v", "copy", "-c:a", "copy", "-shortest", FINAL_VIDEO
    ])
    print(f"Render video multi-adegan + HUD selesai! Total durasi: {total_dur:.2f} detik")
