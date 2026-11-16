import os
import re
import json
import subprocess

RAW_VOICE = "voice.mp3"
MASTERED_VOICE = "voice_mastered.mp3"
ASS_OUTPUT = "subtitles.ass"
SCRIPT_TEXT = os.environ.get("SCRIPT_TEXT", "").strip()

EXTREME_WORDS = {
    "mati", "hancur", "meledak", "musnah", "hilang", "panik", "kacau",
    "ekstrem", "mustahil", "gila", "parah", "bahaya", "darurat", "selamanya",
    "detik", "menit", "jam", "hari", "tahun", "juta", "miliar", "triliun",
    "nol", "seratus", "ribu", "bumi", "otak", "jantung", "oksigen", "gravitasi"
}

def run_cmd(cmd):
    subprocess.run(cmd, check=True)

def get_duration(path):
    res = subprocess.check_output([
        "ffprobe", "-v", "error", "-show_entries", "format=duration",
        "-of", "default=noprint_wrappers=1:nokey=1", path
    ]).decode().strip()
    return float(res)

def master_audio():
    # Pangkas jeda hening > 0.35s dan percepat tempo 1.06x agar delivery padat & berenergi
    af = (
        "silenceremove=start_periods=1:start_duration=0.05:start_threshold=-42dB:"
        "stop_periods=-1:stop_duration=0.35:stop_threshold=-42dB,"
        "atempo=1.06,loudnorm=I=-16:TP=-1.5:LRA=11"
    )
    run_cmd(["ffmpeg", "-y", "-i", RAW_VOICE, "-af", af, "-ar", "44100", "-ac", "2", MASTERED_VOICE])
    os.replace(MASTERED_VOICE, RAW_VOICE)

def format_ass_time(seconds):
    h = int(seconds // 3600)
    m = int((seconds % 3600) // 60)
    s = int(seconds % 60)
    cs = int(round((seconds - int(seconds)) * 100))
    if cs >= 100:
        s += 1
        cs = 0
    return f"{h}:{m:02d}:{s:02d}.{cs:02d}"

def style_chunk(words):
    styled = []
    for w in words:
        clean = re.sub(r"[^a-zA-Z0-9]", "", w).lower()
        is_number = bool(re.search(r"\d", w))
        if is_number or clean in EXTREME_WORDS:
            # Highlight kuning emas (&H0000D7FF dalam format BGR ASS)
            styled.append(r"{\c&H0000D7FF&}" + w.upper() + r"{\c&H00FFFFFF&}")
        else:
            styled.append(w.upper())
    return " ".join(styled)

def extract_word_timestamps(audio_path, fallback_text):
    try:
        from faster_whisper import WhisperModel
        model = WhisperModel("base", device="cpu", compute_type="int8")
        segments, _ = model.transcribe(audio_path, language="id", word_timestamps=True)
        words = []
        for seg in segments:
            if seg.words:
                for w in seg.words:
                    words.append((w.word.strip(), w.start, w.end))
        if len(words) >= 5:
            return words
    except Exception as e:
        print(f"Whisper fallback ke estimasi proporsional: {e}")

    # Fallback proporsional berbasis durasi audio
    total_dur = get_duration(audio_path)
    raw_words = [w for w in fallback_text.split() if w.strip()]
    if not raw_words:
        return []
    total_chars = sum(len(w) for w in raw_words)
    cur = 0.15
    usable = max(1.0, total_dur - 0.3)
    words = []
    for w in raw_words:
        dur = usable * (len(w) / max(1, total_chars))
        words.append((w, cur, cur + dur))
        cur += dur
    return words

def build_ass(words, total_dur, hook_text):
    header = """[Script Info]
Title: YouTube Shorts Dynamic Subtitles
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,DejaVu Sans,74,&H00FFFFFF,&H000000FF,&H00000000,&H96000000,-1,0,0,0,100,100,1,0,1,6,3,2,60,60,460,1
Style: HookHeader,DejaVu Sans,54,&H0000D7FF,&H000000FF,&H00000000,&HC8000000,-1,0,0,0,100,100,1,0,3,14,0,8,70,70,220,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    events = []

    # Hook Header di area aman atas (0.0s - 3.6s)
    clean_hook = hook_text.strip().rstrip("?.!") + "?"
    if len(clean_hook) > 52:
        clean_hook = clean_hook[:49].rsplit(" ", 1)[0] + "..."
    events.append(
        f"Dialogue: 1,{format_ass_time(0.0)},{format_ass_time(min(3.6, total_dur))},"
        f"HookHeader,,0,0,0,,{{\\fad(150,200)\\fscx95\\fscy95\\t(0,180,\\fscx100\\fscy100)}}{clean_hook.upper()}"
    )

    # Chunk 3 kata per ketukan dengan efek pop-in
    chunk_size = 3
    for i in range(0, len(words), chunk_size):
        group = words[i:i + chunk_size]
        start_t = group[0][1]
        end_t = group[-1][2]
        if i + chunk_size < len(words):
            next_start = words[i + chunk_size][1]
            end_t = max(end_t, min(next_start, end_t + 0.12))
        text_line = style_chunk([g[0] for g in group])
        anim = r"{\fscx88\fscy88\t(0,90,\fscx103\fscy103)\t(90,160,\fscx100\fscy100)}"
        events.append(
            f"Dialogue: 0,{format_ass_time(start_t)},{format_ass_time(end_t)},Default,,0,0,0,,{anim}{text_line}"
        )

    with open(ASS_OUTPUT, "w", encoding="utf-8") as f:
        f.write(header + "\n".join(events) + "\n")

if __name__ == "__main__":
    master_audio()
    dur = get_duration(RAW_VOICE)
    first_sentence = re.split(r"[.!?]", SCRIPT_TEXT)[0] if SCRIPT_TEXT else "BAGAIMANA JIKA INI TERJADI?"
    word_list = extract_word_timestamps(RAW_VOICE, SCRIPT_TEXT)
    build_ass(word_list, dur, first_sentence)
    print(f"Audio mastering & subtitles.ass selesai (durasi: {dur:.2f}s, {len(word_list)} kata).")
