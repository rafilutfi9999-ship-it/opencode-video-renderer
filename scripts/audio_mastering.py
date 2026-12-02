import asyncio
import glob
import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request
import edge_tts

SCRIPT_TEXT = os.environ.get("SCRIPT_TEXT", "").strip()

# Konfigurasi ElevenLabs (Utama)
ELEVENLABS_API_KEY = os.environ.get("ELEVENLABS_API_KEY", "").strip()
ELEVENLABS_VOICE_ID = os.environ.get("ELEVENLABS_VOICE_ID", "").strip()
ELEVENLABS_MODEL = os.environ.get("ELEVENLABS_MODEL", "eleven_multilingual_v2").strip()

# Konfigurasi Edge-TTS + RVC (Cadangan Otomatis jika kuota ElevenLabs habis)
VOICE_NAME = "id-ID-ArdiNeural"
TTS_RATE = "+8%"
TTS_PITCH = "+0Hz"
FINAL_VOICE = "voice.mp3"
TIMELINE_OUTPUT = "scenes_timeline.json"

RVC_F0_UP_KEY = 0
RVC_F0_METHOD = "rmvpe"
RVC_INDEX_RATE = 0.65
RVC_FILTER_RADIUS = 3
RVC_RMS_MIX_RATE = 0.25
RVC_PROTECT = 0.33

SENTENCE_PAUSE_SEC = 0.16
SCENE_PAUSE_SEC = 0.28
TAIL_SILENCE_SEC = 0.85

PHONETIC_MAP = {
    r"\be-commerce\b": "i komers",
    r"\becommerce\b": "i komers",
    r"\bscroll\b": "skrol",
    r"\bscrolling\b": "skroling",
    r"\bcheckout\b": "cek aut",
    r"\bcheck out\b": "cek aut",
    r"\bpop-up\b": "pop ap",
    r"\bpopup\b": "pop ap",
    r"\binstant\b": "instan",
    r"\btreadmill\b": "tredmil",
    r"\bhipster\b": "hip-ster",
    r"\brubicon\b": "rubikon",
    r"\bstorytelling\b": "storiteling",
    r"\bplot twist\b": "plot twis",
    r"\bhook\b": "huk",
    r"\bsetup\b": "set ap",
    r"\bclimax\b": "klimaks",
    r"\boutro\b": "autro",
    r"\boverthinking\b": "over-tingking",
    r"\bburnout\b": "bern-aut",
    r"\bhealing\b": "hiling",
    r"\breset\b": "riset",
    r"\bupdate\b": "apdet",
    r"\bdownload\b": "daunlod",
    r"\bupload\b": "aplod",
    r"\bonline\b": "onlain",
    r"\boffline\b": "oflain",
}


def run_cmd(cmd):
    subprocess.run(cmd, check=True)


def get_audio_duration(path: str) -> float:
    res = subprocess.check_output([
        "ffprobe", "-v", "error",
        "-show_entries", "format=duration",
        "-of", "default=noprint_wrappers=1:nokey=1",
        path
    ]).decode().strip()
    return float(res)


def make_silence(out_path: str, duration: float):
    run_cmd([
        "ffmpeg", "-y", "-f", "lavfi",
        "-i", "anullsrc=r=44100:cl=mono",
        "-t", f"{duration:.3f}",
        "-c:a", "pcm_s16le", out_path
    ])


def clean_narration_text(text: str) -> str:
    if not text:
        return ""
    text = re.sub(r"\[[^\]]+\]", " ", text)
    text = re.sub(
        r"^(?:adegan|scene|babak|hook|setup|konflik|conflict|klimaks|climax|ending|outro|penutup)\s*\d*\s*[:\-|—.]+\s*",
        "",
        text.strip(),
        flags=re.IGNORECASE
    )
    return re.sub(r"\s+", " ", text).strip()


def clean_text_for_elevenlabs(text: str) -> str:
    spoken = re.sub(r"\bRp\s?([\d.,]+)", r"\1 rupiah", text, flags=re.IGNORECASE)
    spoken = spoken.replace("%", " persen")
    spoken = re.sub(r"[?!]+", "?", spoken)
    spoken = re.sub(r"[.]{2,}", ".", spoken)
    return re.sub(r"\s+", " ", spoken).strip()


def to_tts_phonetic(text: str) -> str:
    spoken = text
    for pattern, repl in PHONETIC_MAP.items():
        spoken = re.sub(pattern, repl, spoken, flags=re.IGNORECASE)
    spoken = re.sub(r"[?!]+", "?", spoken)
    spoken = re.sub(r"[.]{2,}", ".", spoken)
    return re.sub(r"\s+", " ", spoken).strip()


def parse_script_input(raw_text: str) -> list:
    cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw_text.strip(), flags=re.IGNORECASE)
    obj_match = re.search(r"(\{[\s\S]*\}|\[[\s\S]*\])", cleaned)
    if obj_match:
        cleaned = obj_match.group(1)
    cleaned = re.sub(r",\s*([}\]])", r"\1", cleaned)

    raw_scenes = []
    try:
        data = json.loads(cleaned, strict=False)
        if isinstance(data, dict):
            for key in ("scenes", "segments", "parts", "steps", "script", "story"):
                if isinstance(data.get(key), list):
                    raw_scenes = data[key]
                    break
        elif isinstance(data, list):
            raw_scenes = data
    except Exception:
        paragraphs = [p.strip() for p in re.split(r"\n\s*\n+", raw_text) if p.strip()]
        if len(paragraphs) <= 1:
            paragraphs = [s.strip() for s in re.split(r"(?<=[.!?])\s+", raw_text) if s.strip()]
        raw_scenes = [{"narration": p} for p in paragraphs]

    scenes = []
    for idx, item in enumerate(raw_scenes):
        if isinstance(item, str):
            narr = clean_narration_text(item)
            if narr:
                scenes.append({
                    "narration": narr,
                    "banner": "",
                    "layout": "HERO_SPOTLIGHT",
                    "storyboard": {},
                    "label": "",
                    "label2": "",
                    "value": "",
                    "percent": 75,
                    "highlight": []
                })
            continue

        if not isinstance(item, dict):
            continue

        raw_narr = ""
        for n_key in ("narration", "narasi", "text", "voiceover", "vo", "line", "content"):
            if item.get(n_key):
                raw_narr = str(item.get(n_key))
                break

        narr = clean_narration_text(raw_narr)
        if not narr:
            continue

        sb = item.get("storyboard") if isinstance(item.get("storyboard"), dict) else {}
        raw_banner = item.get("banner") if item.get("banner") is not None else ""
        scenes.append({
            "narration": narr,
            "banner": str(raw_banner).upper().strip()[:28],
            "layout": str(item.get("layout") or "HERO_SPOTLIGHT").upper().strip(),
            "storyboard": sb,
            "label": str(item.get("label") or "").upper().strip(),
            "label2": str(item.get("label2") or "").upper().strip(),
            "value": str(item.get("value") or "").upper().strip(),
            "percent": int(item.get("percent", 75)) if str(item.get("percent", "")).isdigit() else 75,
            "highlight": [str(w).lower().strip() for w in item.get("highlight", []) if str(w).strip()]
        })

    return scenes


def synthesize_sentence_elevenlabs(display_text: str, raw_mp3: str) -> bool:
    if not ELEVENLABS_API_KEY or not ELEVENLABS_VOICE_ID:
        return False

    spoken_text = clean_text_for_elevenlabs(display_text)
    if not spoken_text:
        return False

    url = f"https://api.elevenlabs.io/v1/text-to-speech/{ELEVENLABS_VOICE_ID}"
    headers = {
        "xi-api-key": ELEVENLABS_API_KEY,
        "Content-Type": "application/json",
        "Accept": "audio/mpeg",
    }
    payload = json.dumps({
        "text": spoken_text,
        "model_id": ELEVENLABS_MODEL,
        "voice_settings": {
            "stability": 0.45,
            "similarity_boost": 0.75,
            "style": 0.35,
            "use_speaker_boost": True,
        },
    }).encode("utf-8")

    for attempt in range(2):
        try:
            req = urllib.request.Request(url, data=payload, headers=headers, method="POST")
            with urllib.request.urlopen(req, timeout=30) as resp:
                audio_bytes = resp.read()
                if resp.status == 200 and len(audio_bytes) > 512:
                    with open(raw_mp3, "wb") as f:
                        f.write(audio_bytes)
                    return True
        except urllib.error.HTTPError as e:
            err_body = e.read().decode("utf-8", errors="ignore")[:180]
            print(f"[ElevenLabs HTTP {e.code}] {err_body}")
            # Jangan ulangi jika API key salah atau kuota karakter habis
            if e.code in (401, 402, 403):
                return False
            time.sleep(1.5)
        except Exception as e:
            print(f"[ElevenLabs Error percobaan {attempt + 1}/2] {e}")
            time.sleep(1.5)

    return False


async def synthesize_sentence_edgetts(display_text: str, raw_mp3: str) -> list:
    spoken_text = to_tts_phonetic(display_text)
    if not re.search(r"[a-zA-Z0-9]", spoken_text):
        spoken_text = display_text

    word_events = []
    last_err = None

    for attempt in range(4):
        try:
            word_events = []
            if attempt < 2:
                communicate = edge_tts.Communicate(spoken_text, VOICE_NAME, rate=TTS_RATE, pitch=TTS_PITCH)
            else:
                communicate = edge_tts.Communicate(spoken_text, VOICE_NAME)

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

            if os.path.exists(raw_mp3) and os.path.getsize(raw_mp3) > 100:
                last_err = None
                break
        except Exception as exc:
            last_err = exc
            print(f"Retry edge-tts ({attempt + 1}/4) untuk '{spoken_text[:40]}...': {exc}")
            await asyncio.sleep(1.2 * (attempt + 1))

    if last_err is not None or not os.path.exists(raw_mp3) or os.path.getsize(raw_mp3) <= 100:
        raise RuntimeError(f"Gagal sintesis edge-tts setelah 4x percobaan: {last_err}")

    orig_words = [w.strip() for w in display_text.split() if w.strip()]
    if word_events and orig_words:
        total_start = word_events[0][0]
        total_end = word_events[-1][1]
        span = max(0.15, total_end - total_start)
        weights = [max(len(re.sub(r"[^a-zA-Z0-9]", "", w)), 2) for w in orig_words]
        total_w = sum(weights)
        cur = total_start
        mapped = []
        for w, wt in zip(orig_words, weights):
            seg = span * (wt / total_w)
            mapped.append((cur, cur + seg, w))
            cur += seg
        return mapped

    return word_events


def build_proportional_words(text: str, dur: float) -> list:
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
