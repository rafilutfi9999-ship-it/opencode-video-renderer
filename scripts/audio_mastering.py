import os
import re
import sys
import json
import glob
import asyncio
import subprocess
import edge_tts

SCRIPT_TEXT = os.environ.get("SCRIPT_TEXT", "").strip()
VOICE_NAME = "id-ID-ArdiNeural"
FINAL_VOICE = "voice.mp3"
ASS_OUTPUT = "subtitles.ass"
TIMELINE_OUTPUT = "scenes_timeline.json"

SENTENCE_PAUSE_SEC = 0.24   # jeda antar-kalimat dalam satu adegan
SCENE_PAUSE_SEC = 0.42      # jeda transisi antar-adegan

STOPWORDS_ID = {
    "yang", "dan", "di", "ke", "dari", "ini", "itu", "untuk", "pada", "dengan",
    "atau", "juga", "akan", "bisa", "ada", "tidak", "saat", "jika", "kamu",
    "aku", "kita", "mereka", "dia", "dalam", "agar", "karena", "oleh", "jadi"
}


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


def clean_narration_text(text: str) -> str:
    """Membersihkan teks narasi dari label metadata agar tidak terbaca suara maupun subtitle."""
    if not text:
        return ""
    # Hapus tag metadata di dalam kurung siku/biasa seperti [SKENARIO | Peluang 75% | shock]
    text = re.sub(
        r"\[[^\]]*(?:peluang|odds|shock|happy|angry|shy|sick|flat|skenario|babak)[^\]]*\]",
        " ",
        text,
        flags=re.IGNORECASE
    )
    text = re.sub(
        r"\([^\)]*(?:peluang|odds|shock|happy|angry|shy|sick|flat|skenario|babak)[^\)]*\)",
        " ",
        text,
        flags=re.IGNORECASE
    )
    # Hapus awalan metadata seperti "Skenario peluang 75% shock." atau "Strategi: Peluang 88% happy -"
    text = re.sub(
        r"^(?:skenario|aturan\s*\d*|bahaya|strategi|kritis|solusi|babak\s*\d*|hook|ending|penutup)?\s*[:\-|—,]?\s*"
        r"(?:peluang\s*\d+\s*%?)?\s*[:\-|—,]?\s*"
        r"(?:shock|happy|angry|shy|sick|flat|neutral|sad|serious)?\s*[:\-|—,.]+\s*",
        "",
        text.strip(),
        flags=re.IGNORECASE
    )
    # Hapus sisa kata label emosi Inggris yang berdiri sendiri di awal/akhir kalimat
    text = re.sub(r"^(?:shock|happy|angry|shy|sick|flat)\b\s*[:\-|—,.]*\s*", "", text.strip(), flags=re.IGNORECASE)
    text = re.sub(r"\s*[:\-|—,.]*\s*\b(?:shock|happy|angry|shy|sick|flat)\b\.?$", "", text.strip(), flags=re.IGNORECASE)
    return re.sub(r"\s+", " ", text).strip()


def fallback_text_to_scenes(raw_text):
    paragraphs = [p.strip() for p in re.split(r"\n\s*\n+", raw_text) if p.strip()]
    if len(paragraphs) <= 1:
        paragraphs = [s.strip() for s in re.split(r"(?<=[.!?])\s+", raw_text) if s.strip()]

    presets = [
        {"odds": 41, "delta": 0,   "banner": "SKENARIO",   "expression": "shock", "world": "market"},
        {"odds": 58, "delta": 17,  "banner": "ATURAN 1",   "expression": "flat",  "world": "bunker"},
        {"odds": 32, "delta": -26, "banner": "BAHAYA",     "expression": "angry", "world": "danger"},
        {"odds": 74, "delta": 42,  "banner": "STRATEGI",   "expression": "happy", "world": "sunset"},
        {"odds": 19, "delta": -55, "banner": "KRITIS",     "expression": "sick",  "world": "night"},
        {"odds": 88, "delta": 69,  "banner": "SOLUSI",     "expression": "shy",   "world": "city"},
    ]
    scenes = []
    for idx, text in enumerate(paragraphs):
        clean_t = clean_narration_text(text)
        if not clean_t:
            continue
        p = presets[len(scenes) % len(presets)]
        scenes.append({
            "narration": clean_t,
            "odds": p["odds"],
            "odds_delta": p["delta"],
            "banner": p["banner"],
            "expression": p["expression"],
            "world": p["world"],
            "highlight": []
        })
    return scenes


def parse_script_input(raw_text):
    cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw_text.strip(), flags=re.IGNORECASE)
    # Ambil blok JSON terluar jika ada teks pengantar dari LLM
    obj_match = re.search(r"(\{[\s\S]*\}|\[[\s\S]*\])", cleaned)
    if obj_match:
        cleaned = obj_match.group(1)
    # Hapus trailing comma sebelum } atau ]
    cleaned = re.sub(r",\s*([}\]])", r"\1", cleaned)

    try:
        data = json.loads(cleaned, strict=False)
        raw_scenes = None
        if isinstance(data, dict):
            for key in ("scenes", "segments", "parts", "steps", "blocks", "items", "script", "story"):
                if isinstance(data.get(key), list):
                    raw_scenes = data[key]
                    break
        elif isinstance(data, list):
            raw_scenes = data

        if not raw_scenes:
            return fallback_text_to_scenes(raw_text)

        scenes = []
        prev_odds = 45
        for idx, item in enumerate(raw_scenes):
            if isinstance(item, str):
                narr = clean_narration_text(item)
                if not narr:
                    continue
                scenes.append({
                    "narration": narr,
                    "odds": prev_odds,
                    "odds_delta": 0,
                    "banner": f"BABAK {idx + 1}",
                    "expression": "flat",
                    "world": "market",
                    "highlight": []
                })
                continue

            if not isinstance(item, dict):
                continue

            raw_narr = ""
            for n_key in ("narration", "narasi", "text", "voiceover", "vo", "line", "content", "script"):
                if item.get(n_key):
                    raw_narr = str(item.get(n_key))
                    break

            narr = clean_narration_text(raw_narr)
            if not narr:
                continue

            odds = int(item.get("odds", prev_odds))
            delta = int(item.get("odds_delta", odds - prev_odds if idx > 0 else 0))
            prev_odds = odds
            scenes.append({
                "narration": narr,
                "odds": max(1, min(99, odds)),
                "odds_delta": delta,
                "banner": str(item.get("banner") or f"BABAK {idx + 1}").upper()[:24],
                "expression": str(item.get("expression") or "flat").lower().strip(),
                "world": str(item.get("world") or "market").lower().strip(),
                "highlight": [str(w).lower().strip() for w in item.get("highlight", []) if str(w).strip()]
            })
        return scenes if scenes else fallback_text_to_scenes(raw_text)
    except Exception:
        return fallback_text_to_scenes(raw_text)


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


def group_words_into_chunks(word_events, highlight_hints):
    chunks = []
    cur = []
    for ev in word_events:
        cur.append(ev)
        word_str = ev[2]
        ends_punct = bool(re.search(r"[.!?,:;]$", word_str))
        if len(cur) >= 3 or (len(cur) >= 2 and ends_punct) or (ends_punct and len(word_str) > 5):
            chunks.append(cur)
            cur = []
    if cur:
        if len(cur) == 1 and chunks and len(chunks[-1]) == 2:
            chunks[-1].extend(cur)
        else:
            chunks.append(cur)

    formatted = []
    for ch in chunks:
        st = ch[0][0]
        en = ch[-1][1]
        words = [x[2] for x in ch]

        hi_idx = -1
        for i, w in enumerate(words):
            clean = re.sub(r"[^a-zA-Z0-9%]", "", w).lower()
            if clean in highlight_hints or any(c.isdigit() for c in clean):
                hi_idx = i
                break
        if hi_idx == -1:
            best_len = 0
            for i, w in enumerate(words):
                clean = re.sub(r"[^a-zA-Z0-9]", "", w).lower()
                if clean not in STOPWORDS_ID and len(clean) > best_len:
                    best_len = len(clean)
                    hi_idx = i

        styled_parts = []
        for i, w in enumerate(words):
            safe_w = w.replace("{", "").replace("}", "").replace("\\", "")
            if i == hi_idx:
                styled_parts.append(r"{\c&H15CCFA&}" + safe_w + r"{\c&HFFFFFF&}")
            else:
                styled_parts.append(safe_w)
        formatted.append((st, en, " ".join(styled_parts)))
    return formatted


def generate_ass_subtitles(all_chunks, out_ass):
    header = """[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: ViralChunk,Inter Black,84,&H00FFFFFF,&H0015CCFA,&H00000000,&H64000000,-1,0,0,0,100,100,1,0,1,8,3,5,60,60,80,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    lines = [header.strip()]
    for idx, (st, en, rich_text) in enumerate(all_chunks):
        if idx + 1 < len(all_chunks):
            next_st = all_chunks[idx + 1][0]
            if next_st > st:
                en = min(en, next_st)
        if en - st < 0.12:
            en = st + 0.12

        anim = r"{\pos(540,860)\fscx108\fscy108\t(0,70,\fscx100\fscy100)}"
        lines.append(
            f"Dialogue: 0,{format_ass_time(st)},{format_ass_time(en)},ViralChunk,,0,0,0,,{anim}{rich_text}"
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
    scenes = parse_script_input(SCRIPT_TEXT)

    concat_list = []
    all_chunks = []
    scenes_timeline = []
    cursor = 0.0
    part_idx = 0

    sent_pause_wav = "tmp_audio/pause_sent.wav"
    scene_pause_wav = "tmp_audio/pause_scene.wav"
    make_silence(sent_pause_wav, SENTENCE_PAUSE_SEC)
    make_silence(scene_pause_wav, SCENE_PAUSE_SEC)

    for sc_i, sc in enumerate(scenes):
        sc_start = cursor
        sc_words = []
        sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", sc["narration"]) if s.strip()]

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
                sc_words.append((cursor + st, cursor + min(en, dur), w))

            concat_list.append(f"file '{os.path.abspath(raw_wav)}'")
            cursor += dur

            if s_i < len(sentences) - 1:
                concat_list.append(f"file '{os.path.abspath(sent_pause_wav)}'")
                cursor += SENTENCE_PAUSE_SEC

        if sc_i < len(scenes) - 1:
            concat_list.append(f"file '{os.path.abspath(scene_pause_wav)}'")
            cursor += SCENE_PAUSE_SEC

        sc_chunks = group_words_into_chunks(sc_words, sc["highlight"])
        all_chunks.extend(sc_chunks)

        scenes_timeline.append({
            "index": sc_i,
            "start": round(sc_start, 3),
            "end": round(cursor, 3),
            "narration": sc["narration"],
            "odds": sc["odds"],
            "odds_delta": sc["odds_delta"],
            "banner": sc["banner"],
            "expression": sc["expression"],
            "world": sc["world"]
        })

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

    generate_ass_subtitles(all_chunks, ASS_OUTPUT)
    with open(TIMELINE_OUTPUT, "w", encoding="utf-8") as f:
        json.dump(scenes_timeline, f, ensure_ascii=False, indent=2)

    print(f"Selesai! Adegan: {len(scenes_timeline)}, Potongan Subtitle: {len(all_chunks)}, Durasi: {cursor:.2f}s")


if __name__ == "__main__":
    asyncio.run(main())
