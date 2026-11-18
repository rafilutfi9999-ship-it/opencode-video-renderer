import os
import re
import sys
import glob
import asyncio
import subprocess
import edge_tts

SCRIPT_TEXT = os.environ.get("SCRIPT_TEXT", "").strip()
VOICE_NAME = "id-ID-ArdiNeural"
FINAL_VOICE = "voice.mp3"
ASS_OUTPUT = "subtitles.ass"

SENTENCE_PAUSE_SEC = 0.30   # jeda hening antar-kalimat
PARAGRAPH_PAUSE_SEC = 0.60  # jeda hening antar-paragraf/babak


def run_cmd(cmd):
    subprocess.run(cmd, check=True)


def get_audio_duration(path):
    res = subprocess.check_output([
        "ffprobe", "-v", "error", "-show_entries", "format=duration",
        "-of", "default=noprint_wrappers=1:nokey=1", path
    ]).decode().strip()
    return float(res)


def make_silence(out_path, duration):
    run_cmd([
        "ffmpeg", "-y", "-f", "lavfi",
        "-i", "anullsrc=r=44100:cl=mono",
        "-t", f"{duration:.3f}",
        "-c:a", "pcm_s16le", out_path
    ])


def split_paragraphs_and_sentences(text):
    paragraphs = [p.strip() for p in re.split(r"\n\s*\n+", text) if p.strip()]
    structured = []
    for p in paragraphs:
        sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", p) if s.strip()]
        if sentences:
            structured.append(sentences)
    return structured


async def synthesize_sentence(text, raw_mp3):
    communicate = edge_tts.Communicate(text, VOICE_NAME)
    word_events = []
    with open(raw_mp3, "wb") as f:
        async for chunk in communicate.stream():
            if chunk["type"] == "audio":
                f.write(chunk["data"])
            elif chunk["type"] == "WordBoundary":
                start_s = chunk["offset"] / 10_000_000.0
                dur_s = chunk["duration"] / 10_000_000.0
                w = chunk["text"].strip()
                if w:
                    word_events.append((start_s, start_s + max(dur_s, 0.08), w))
    return word_events


def build_proportional_words(text, dur):
    words = [w.strip() for w in text.split() if w.strip()]
    if not words:
        return []
    weights = [max(len(re.sub(r"[^a-zA-Z0-9]", "", w)), 2) for w in words]
    total_w = sum(weights)
    cur = 0.0
    events = []
    for w, wt in zip(words, weights):
        seg = dur * (wt / total_w)
        events.append((cur, cur + seg, w))
        cur += seg
    return events


def format_ass_time(seconds):
    seconds = max(0.0, seconds)
    h = int(seconds // 3600)
    m = int((seconds % 3600) // 60)
    s = seconds % 60
    return f"{h}:{m:02d}:{s:05.2f}"


def generate_one_word_ass(word_timeline, out_ass):
    # Gaya 5. CAPTIONS dari style-sheet.png:
    # One word at a time, Putih (#FFFFFF), Outline Hitam Tebal, Posisi Tengah Layar (Alignment=5)
    header = """[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: HeroWord,Inter Black,112,&H00FFFFFF,&H00FFFFFF,&H00000000,&H64000000,-1,0,0,0,100,100,1,0,1,9,3,5,70,70,80,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    lines = [header.strip()]
    for idx, (st, en, word) in enumerate(word_timeline):
        if idx + 1 < len(word_timeline):
            next_st = word_timeline[idx + 1][0]
            if next_st > st:
                en = min(en, next_st)
        if en - st < 0.07:
            en = st + 0.07

        clean_word = word.replace("{", "").replace("}", "").replace("\\", "")
        anim = r"{\fscx114\fscy114\t(0,75,\fscx100\fscy100)}"
        lines.append(
            f"Dialogue: 0,{format_ass_time(st)},{format_ass_time(en)},HeroWord,,0,0,0,,{anim}{clean_word}"
        )

    with open(out_ass, "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")


def apply_rvc_if_available(in_wav, out_wav):
    pth_files = sorted(glob.glob("rvc-model/*.pth"))
    idx_files = sorted(glob.glob("rvc-model/*.index"))
    if not pth_files:
        print("Model .pth tidak ditemukan di rvc-model/, memakai audio TTS langsung.")
        return in_wav

    model_pth = pth_files[0]
    cmd = [
        sys.executable, "-m", "rvc_python", "cli",
        "-i", in_wav,
        "-o", out_wav,
        "-mp", model_pth,
        "-de", "cpu",
        "-me", "rmvpe",
        "-ir", "0.75",
        "-pi", "0"
    ]
    if idx_files and os.path.getsize(idx_files[0]) > 0:
        cmd.extend(["-ip", idx_files[0]])

    try:
        run_cmd(cmd)
        if os.path.exists(out_wav) and os.path.getsize(out_wav) > 0:
            print(f"Konversi RVC berhasil menggunakan {model_pth}")
            return out_wav
    except Exception as e:
        print(f"Peringatan RVC gagal ({e}), fallback ke audio TTS.")
    return in_wav


async def main():
    if not SCRIPT_TEXT:
        raise ValueError("SCRIPT_TEXT kosong! Pastikan n8n mengirim naskah.")

    os.makedirs("tmp_audio", exist_ok=True)
    structured = split_paragraphs_and_sentences(SCRIPT_TEXT)

    concat_list = []
    word_timeline = []
    cursor = 0.0
    part_idx = 0

    sent_pause_wav = "tmp_audio/pause_sent.wav"
    para_pause_wav = "tmp_audio/pause_para.wav"
    make_silence(sent_pause_wav, SENTENCE_PAUSE_SEC)
    make_silence(para_pause_wav, PARAGRAPH_PAUSE_SEC)

    for p_i, sentences in enumerate(structured):
        for s_i, sentence in enumerate(sentences):
            raw_mp3 = f"tmp_audio/seg_{part_idx:03d}.mp3"
            raw_wav = f"tmp_audio/seg_{part_idx:03d}.wav"
            part_idx += 1

            events = await synthesize_sentence(sentence, raw_mp3)
            run_cmd([
                "ffmpeg", "-y", "-i", raw_mp3,
                "-ar", "44100", "-ac", "1", "-c:a", "pcm_s16le", raw_wav
            ])
            dur = get_audio_duration(raw_wav)

            if not events:
                events = build_proportional_words(sentence, dur)

            for st, en, w in events:
                word_timeline.append((cursor + st, cursor + min(en, dur), w))

            concat_list.append(f"file '{os.path.abspath(raw_wav)}'")
            cursor += dur

            if s_i < len(sentences) - 1:
                concat_list.append(f"file '{os.path.abspath(sent_pause_wav)}'")
                cursor += SENTENCE_PAUSE_SEC

        if p_i < len(structured) - 1:
            concat_list.append(f"file '{os.path.abspath(para_pause_wav)}'")
            cursor += PARAGRAPH_PAUSE_SEC

    concat_txt = "tmp_audio/concat.txt"
    with open(concat_txt, "w", encoding="utf-8") as f:
        f.write("\n".join(concat_list) + "\n")

    stitched_wav = "tmp_audio/stitched.wav"
    run_cmd([
        "ffmpeg", "-y", "-f", "concat", "-safe", "0",
        "-i", concat_txt, "-c", "copy", stitched_wav
    ])

    rvc_wav = apply_rvc_if_available(stitched_wav, "tmp_audio/rvc_out.wav")
    run_cmd([
        "ffmpeg", "-y", "-i", rvc_wav,
        "-ar", "44100", "-ac", "2", "-b:a", "192k", FINAL_VOICE
    ])

    generate_one_word_ass(word_timeline, ASS_OUTPUT)
    print(f"Audio & One-Word Subtitles selesai! Total kata: {len(word_timeline)}, Durasi: {cursor:.2f}s")


if __name__ == "__main__":
    asyncio.run(main())
