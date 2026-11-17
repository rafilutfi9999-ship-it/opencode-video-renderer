import os
import re
import asyncio
import textwrap
import subprocess
import edge_tts

SCRIPT_TEXT = os.environ.get("SCRIPT_TEXT", "").strip()
VOICE_NAME = "id-ID-ArdiNeural"
FINAL_VOICE = "voice.mp3"
ASS_OUTPUT = "subtitles.ass"

SENTENCE_PAUSE_SEC = 0.45   # Jeda hening antar-kalimat
PARAGRAPH_PAUSE_SEC = 0.85  # Jeda hening antar-paragraf/babak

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

def make_silence(duration_sec, out_wav):
    run_cmd([
        "ffmpeg", "-y", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=mono",
        "-t", f"{duration_sec:.3f}", "-c:a", "pcm_s16le", out_wav
    ])

async def synth_tts(text, out_mp3):
    communicate = edge_tts.Communicate(text, VOICE_NAME, rate="+2%")
    await communicate.save(out_mp3)

def split_paragraphs_and_sentences(script):
    paragraphs = [p.strip() for p in re.split(r"\n\s*\n", script) if p.strip()]
    if len(paragraphs) <= 1 and len(script) > 300:
        # Fallback jika naskah masuk sebagai satu blok tanpa \n\n: bagi per 2 kalimat
        all_sents = [s.strip() for s in re.split(r"(?<=[.!?])\s+", script) if s.strip()]
        paragraphs = [" ".join(all_sents[i:i+2]) for i in range(0, len(all_sents), 2)]

    structured = []
    for p in paragraphs:
        sents = [s.strip() for s in re.split(r"(?<=[.!?])\s+", p) if s.strip()]
        if sents:
            structured.append(sents)
    return structured

def build_paced_audio_and_timeline(structured_paragraphs):
    os.makedirs("/tmp/tts_parts", exist_ok=True)
    concat_files = []
    timeline_words = []
    cursor_time = 0.25  # Lead-in hening awal 0.25s

    lead_wav = "/tmp/tts_parts/lead.wav"
    make_silence(0.25, lead_wav)
    concat_files.append(lead_wav)

    sent_pause_wav = "/tmp/tts_parts/pause_sent.wav"
    para_pause_wav = "/tmp/tts_parts/pause_para.wav"
    make_silence(SENTENCE_PAUSE_SEC, sent_pause_wav)
    make_silence(PARAGRAPH_PAUSE_SEC, para_pause_wav)

    idx = 0
    for p_idx, sentences in enumerate(structured_paragraphs):
        for s_idx, sentence in enumerate(sentences):
            raw_mp3 = f"/tmp/tts_parts/s_{idx}.mp3"
            clean_wav = f"/tmp/tts_parts/s_{idx}.wav"
            asyncio.run(synth_tts(sentence, raw_mp3))

            # Pangkas ujung kosong bawaan edge-tts agar jeda kita presisi
            run_cmd([
                "ffmpeg", "-y", "-i", raw_mp3,
                "-af", "silenceremove=start_periods=1:start_duration=0.02:start_threshold=-45dB:stop_periods=1:stop_duration=0.05:stop_threshold=-45dB",
                "-ar", "44100", "-ac", "1", "-c:a", "pcm_s16le", clean_wav
            ])

            dur = get_duration(clean_wav)
            words = [w for w in sentence.split() if w.strip()]
            total_chars = max(1, sum(len(w) for w in words))

            w_cursor = cursor_time
            for w in words:
                w_dur = dur * (len(w) / total_chars)
                timeline_words.append((w, w_cursor, w_cursor + w_dur))
                w_cursor += w_dur

            cursor_time += dur
            concat_files.append(clean_wav)
            idx += 1

            # Tambahkan jeda antar-kalimat jika bukan kalimat terakhir dalam paragraf
            if s_idx < len(sentences) - 1:
                concat_files.append(sent_pause_wav)
                cursor_time += SENTENCE_PAUSE_SEC

        # Tambahkan jeda lebih panjang antar-paragraf/babak
        if p_idx < len(structured_paragraphs) - 1:
            concat_files.append(para_pause_wav)
            cursor_time += PARAGRAPH_PAUSE_SEC

    tail_wav = "/tmp/tts_parts/tail.wav"
    make_silence(0.35, tail_wav)
    concat_files.append(tail_wav)
    cursor_time += 0.35

    list_txt = "/tmp/tts_parts/concat.txt"
    with open(list_txt, "w", encoding="utf-8") as f:
        for path in concat_files:
            f.write(f"file '{path}'\n")

    raw_combined_wav = "raw_voice_paced.wav"
    run_cmd(["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", list_txt, "-c", "copy", raw_combined_wav])

    # Konversi ke RVC jika model tersedia
    if os.path.exists("rvc-model/model.pth"):
        cmd_rvc = [
            os.path.expanduser("~/.rvc-venv/bin/python"), "-m", "rvc_python", "cli",
            "-i", raw_combined_wav, "-o", "voice_rvc.wav",
            "-mp", "rvc-model/model.pth", "-de", "cpu", "-me", "rmvpe",
            "-pi", "0", "-ir", "0.5", "-pr", "0.33"
        ]
        if os.path.exists("rvc-model/model.index"):
            cmd_rvc.extend(["-ip", "rvc-model/model.index"])
        try:
            run_cmd(cmd_rvc)
        except Exception as e:
            print(f"Peringatan RVC fallback ke TTS standar: {e}")

    source_audio = "voice_rvc.wav" if os.path.exists("voice_rvc.wav") else raw_combined_wav
    run_cmd([
        "ffmpeg", "-y", "-i", source_audio,
        "-af", "loudnorm=I=-16:TP=-1.5:LRA=11",
        "-ar", "44100", "-ac", "2", "-codec:a", "libmp3lame", "-qscale:a", "2", FINAL_VOICE
    ])
    return timeline_words, get_duration(FINAL_VOICE)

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
        if re.search(r"\d", w) or clean in EXTREME_WORDS:
            styled.append(r"{\c&H0000D7FF&}" + w.upper() + r"{\c&H00FFFFFF&}")
        else:
            styled.append(w.upper())
    return " ".join(styled)

def build_safe_zone_ass(words, total_dur, hook_sentence):
    # Safe Zone 1080x1920: MarginL=100, MarginR=100 -> Lebar area teks efektif = 880px
    # Header di Y=240 (MarginV=240 Alignment=8), Subtitle di Y=1360 (MarginV=560 Alignment=2)
    header = """[Script Info]
Title: Clean Safe-Zone Shorts Subtitles
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: SubtitleSafe,DejaVu Sans,66,&H00FFFFFF,&H000000FF,&H00000000,&HAA000000,-1,0,0,0,100,100,0,0,1,5,2,2,100,100,560,1
Style: HeaderSafe,DejaVu Sans,46,&H0000D7FF,&H000000FF,&H00000000,&HCC000000,-1,0,0,0,100,100,0,0,1,4,2,8,110,110,230,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    events = []

    # Wrap header maksimal 24 karakter per baris (maksimal 2 baris) agar tidak pernah terpotong di tepi
    clean_hook = hook_sentence.strip()
    wrapped_lines = textwrap.wrap(clean_hook.upper(), width=24)[:2]
    formatted_header = r"\N".join(wrapped_lines)
    events.append(
        f"Dialogue: 1,{format_ass_time(0.0)},{format_ass_time(min(4.2, total_dur))},"
        f"HeaderSafe,,0,0,0,,{{\\fad(180,250)}}{formatted_header}"
    )

    # Subtitle maksimal 3 kata per ketukan (atau maksimal 22 karakter) agar selalu 1-2 baris rapi
    i = 0
    while i < len(words):
        chunk = [words[i]]
        char_count = len(words[i][0])
        j = i + 1
        while j < len(words) and len(chunk) < 3 and (char_count + 1 + len(words[j][0])) <= 22:
            chunk.append(words[j])
            char_count += 1 + len(words[j][0])
            j += 1

        start_t = chunk[0][1]
        end_t = chunk[-1][2]
        if j < len(words):
            next_start = words[j][1]
            # Hanya sambung jika bukan jeda antar-kalimat/paragraf
            if (next_start - end_t) < 0.25:
                end_t = next_start

        text_line = style_chunk([c[0] for c in chunk])
        anim = r"{\fscx92\fscy92\t(0,80,\fscx100\fscy100)}"
        events.append(
            f"Dialogue: 0,{format_ass_time(start_t)},{format_ass_time(end_t)},SubtitleSafe,,0,0,0,,{anim}{text_line}"
        )
        i = j

    with open(ASS_OUTPUT, "w", encoding="utf-8") as f:
        f.write(header + "\n".join(events) + "\n")

if __name__ == "__main__":
    structured = split_paragraphs_and_sentences(SCRIPT_TEXT)
    words, total_dur = build_paced_audio_and_timeline(structured)
    first_sent = structured[0][0] if structured else "BAGAIMANA JIKA INI TERJADI?"
    build_safe_zone_ass(words, total_dur, first_sent)
    print(f"Audio berjeda & safe-zone subtitles selesai (durasi total: {total_dur:.2f}s).")
