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

ELEVENLABS_API_KEY = os.environ.get("ELEVENLABS_API_KEY", "").strip()
ELEVENLABS_VOICE_ID = os.environ.get("ELEVENLABS_VOICE_ID", "").strip()
ELEVENLABS_MODEL = os.environ.get("ELEVENLABS_MODEL", "eleven_multilingual_v2").strip()

# Tempo +6% dengan jeda napas natural agar setiap suku kata jelas dan tidak menumpuk
VOICE_NAME = "id-ID-ArdiNeural"
TTS_RATE = "+6%"
TTS_PITCH = "+2Hz"
FINAL_VOICE = "voice.mp3"
TIMELINE_OUTPUT = "scenes_timeline.json"

RVC_F0_UP_KEY = 0
RVC_F0_METHOD = "rmvpe"
RVC_INDEX_RATE = 0.65
RVC_FILTER_RADIUS = 3
RVC_RMS_MIX_RATE = 0.25
RVC_PROTECT = 0.33

SENTENCE_PAUSE_SEC = 0.16
SCENE_PAUSE_SEC = 0.22
TAIL_SILENCE_SEC = 0.45

TYPO_FIX_MAP = {
    r"\binget\b": "ingat",
    r"\btian\b": "tiang",
    r"\bihlas\b": "ikhlas",
    r"\bkarna\b": "karena",
    r"\bgimana\b": "bagaimana",
}

# Pemisahan spasi agar mesin TTS melafalkan vokal rangkap & konsonan bahasa Indonesia secara jernih
PHONETIC_MAP = {
    r"\buang\b": "u ang",
    r"\bdua ribuan\b": "dua ribu an",
    r"\bikhlas\b": "iklas",
    r"\bkhawatir\b": "kawatir",
    r"\bakhirnya\b": "akirnya",
    r"\bmeraung\b": "me raung",
    r"\bmakanya\b": "maka nya",
    r"\be-commerce\b": "i komers",
    r"\becommerce\b": "i komers",
    r"\be-wallet\b": "i wolet",
    r"\bewallet\b": "i wolet",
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
    for pattern, repl in TYPO_FIX_MAP.items():
        text = re.sub(pattern, repl, text, flags=re.IGNORECASE)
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
    looks_like_json = cleaned.startswith("{") or cleaned.startswith("[") or '"scenes"' in cleaned

    if looks_like_json:
        cleaned_json = re.sub(r",\s*([}\]])", r"\1", cleaned)
        try:
            data = json.loads(cleaned_json, strict=False)
        except Exception as exc:
            raise ValueError(
                f"JSON Storyboard dari n8n terpotong/rusak ({exc}). "
                "Setel Thinking Budget = 0 dan Maximum Number of Tokens = 8192 di node Sutradara Storyboard!"
            ) from exc

        raw_scenes = []
        if isinstance(data, dict):
            for key in ("scenes", "segments", "parts", "steps", "script", "story"):
                if isinstance(data.get(key), list):
                    raw_scenes = data[key]
                    break
        elif isinstance(data, list):
            raw_scenes = data

        if len(raw_scenes) < 6:
            raise ValueError(
                f"Jumlah adegan JSON storyboard terlalu sedikit ({len(raw_scenes)} adegan). "
                "Pastikan Sutradara Storyboard memecah 5 babak menjadi 12–15 scene!"
            )
    else:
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
                    "stage": f"SCENE_{idx+1}",
                    "narration": narr,
                    "layout": "CARTOON_SCENE",
                    "mood": "curious",
                    "backdrop_theme": "day_city",
                    "actor_role": "main",
                    "active_speaker": "main",
                    "npc_costume": "warga",
                    "npc_expression": "happy",
                    "npc_pose": "idle",
                    "held_item": "none",
                    "camera_angle": "medium_shot",
                    "expression": "happy",
                    "pose": "idle",
                    "visual_effect": "none",
                    "prop_type": "none",
                    "prop_text": "",
                    "motion": "zoom_in",
                    "transition": "cut_zoom",
                    "visual": "",
                    "highlight": [],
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
        scenes.append({
            "stage": str(item.get("stage") or f"SCENE_{idx+1}").upper().strip(),
            "narration": narr,
            "layout": "CARTOON_SCENE",
            "mood": str(item.get("mood") or sb.get("mood") or "curious").lower().strip(),
            "backdrop_theme": str(item.get("backdrop_theme") or "day_city").lower().strip(),
            "actor_role": str(item.get("actor_role") or "main").lower().strip(),
            "active_speaker": str(item.get("active_speaker") or "main").lower().strip(),
            "npc_costume": str(item.get("npc_costume") or "warga").lower().strip(),
            "npc_expression": str(item.get("npc_expression") or "happy").lower().strip(),
            "npc_pose": str(item.get("npc_pose") or "idle").lower().strip(),
            "held_item": str(item.get("held_item") or "none").lower().strip(),
            "camera_angle": str(item.get("camera_angle") or "medium_shot").lower().strip(),
            "expression": str(item.get("expression") or "happy").lower().strip(),
            "pose": str(item.get("pose") or "idle").lower().strip(),
            "visual_effect": str(item.get("visual_effect") or "none").lower().strip(),
            "prop_type": str(item.get("prop_type") or "none").lower().strip(),
            "prop_text": str(item.get("prop_text") or "").upper().strip(),
            "motion": str(item.get("motion") or sb.get("motion") or "zoom_in").lower().strip(),
            "transition": str(item.get("transition") or sb.get("transition") or "cut_zoom").lower().strip(),
            "visual": str(item.get("visual") or "").strip(),
            "highlight": [str(w).lower().strip() for w in item.get("highlight", []) if str(w).strip()],
        })

    if scenes:
        scenes[-1]["narration"] = re.sub(r"[.]+$", "", scenes[-1]["narration"]).strip()

    return scenes


def build_timeline_entry(sc_i: int, sc_start: float, sc_end: float, sc: dict, scaled_words: list) -> dict:
    return {
        "index": sc_i,
        "stage": sc.get("stage", f"SCENE_{sc_i+1}"),
        "start": round(sc_start, 3),
        "end": round(sc_end, 3),
        "duration": round(sc_end - sc_start, 3),
        "narration": sc["narration"],
        "layout": "CARTOON_SCENE",
        "mood": sc.get("mood", "curious"),
        "backdrop_theme": sc.get("backdrop_theme", "day_city"),
        "actor_role": sc.get("actor_role", "main"),
        "active_speaker": sc.get("active_speaker", "main"),
        "npc_costume": sc.get("npc_costume", "warga"),
        "npc_expression": sc.get("npc_expression", "happy"),
        "npc_pose": sc.get("npc_pose", "idle"),
        "held_item": sc.get("held_item", "none"),
        "camera_angle": sc.get("camera_angle", "medium_shot"),
        "expression": sc.get("expression", "happy"),
        "pose": sc.get("pose", "idle"),
        "visual_effect": sc.get("visual_effect", "none"),
        "prop_type": sc.get("prop_type", "none"),
        "prop_text": sc.get("prop_text", ""),
        "motion": sc.get("motion", "zoom_in"),
        "transition": sc.get("transition", "cut_zoom"),
        "visual": sc.get("visual", ""),
        "highlight": sc.get("highlight", []),
        "words": scaled_words,
    }


def synthesize_sentence_elevenlabs(display_text: str, raw_mp3: str) -> bool:
    if not ELEVENLABS_API_KEY or not ELEVENLABS_VOICE_ID:
        return False

    spoken_text = clean_text_for_elevenlabs(display_text)
    if not spoken_text:
        return False

    url = f"[https://api.elevenlabs.io/v1/text-to-speech/](https://api.elevenlabs.io/v1/text-to-speech/){ELEVENLABS_VOICE_ID}"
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


def apply_vocal_mastering(in_wav: str, out_mp3: str):
    af_chain = (
        "highpass=f=85,"
        "equalizer=f=280:t=q:w=1.2:g=-2.0,"
        "equalizer=f=3200:t=q:w=1.5:g=2.5,"
        "acompressor=threshold=-18dB:ratio=2.5:attack=15:release=120:makeup=2,"
        "loudnorm=I=-15:TP=-1.5:LRA=7"
    )
    run_cmd([
        "ffmpeg", "-y", "-i", in_wav,
        "-af", af_chain,
        "-ar", "44100", "-ac", "2", "-b:a", "192k", out_mp3
    ])


def convert_rvc_per_scene(scene_wavs: list) -> list:
    pth_files = sorted(glob.glob("rvc-model/*.pth"))
    idx_files = sorted(glob.glob("rvc-model/*.index"))
    if not pth_files:
        print("Model .pth tidak ditemukan di rvc-model/, memakai audio TTS langsung.")
        return scene_wavs

    model_pth = pth_files[0]
    index_path = idx_files[0] if (idx_files and os.path.getsize(idx_files[0]) > 0) else ""

    try:
        from rvc_python.infer import RVCInference
        rvc = RVCInference(device="cpu")
        if index_path:
            rvc.load_model(model_pth, index_path=index_path)
        else:
            rvc.load_model(model_pth)

        try:
            rvc.set_params(
                f0up_key=RVC_F0_UP_KEY,
                f0method=RVC_F0_METHOD,
                index_rate=RVC_INDEX_RATE if index_path else 0.0,
                filter_radius=RVC_FILTER_RADIUS,
                rms_mix_rate=RVC_RMS_MIX_RATE,
                protect=RVC_PROTECT
            )
        except Exception:
            for attr, val in (
                ("f0up_key", RVC_F0_UP_KEY),
                ("f0method", RVC_F0_METHOD),
                ("index_rate", RVC_INDEX_RATE if index_path else 0.0),
                ("filter_radius", RVC_FILTER_RADIUS),
                ("rms_mix_rate", RVC_RMS_MIX_RATE),
                ("protect", RVC_PROTECT),
            ):
                if hasattr(rvc, attr):
                    setattr(rvc, attr, val)

        out_wavs = []
        for idx, in_wav in enumerate(scene_wavs):
            raw_rvc = f"tmp_audio/scene_rvc_raw_{idx:03d}.wav"
            norm_rvc = f"tmp_audio/scene_rvc_{idx:03d}.wav"
            rvc.infer_file(in_wav, raw_rvc)
            run_cmd([
                "ffmpeg", "-y", "-i", raw_rvc,
                "-ar", "44100", "-ac", "1", "-c:a", "pcm_s16le", norm_rvc
            ])
            out_wavs.append(norm_rvc)
        print(
            f"Konversi RVC per adegan berhasil ({len(out_wavs)} adegan) | "
            f"pitch={RVC_F0_UP_KEY}, index_rate={RVC_INDEX_RATE}, method={RVC_F0_METHOD}"
        )
        return out_wavs
    except Exception as exc:
        print(f"Info RVCInference ({exc}), beralih ke mode CLI + kalibrasi rasio durasi.")
        return []


def convert_rvc_cli_fallback(stitched_wav: str, out_wav: str) -> str:
    pth_files = sorted(glob.glob("rvc-model/*.pth"))
    idx_files = sorted(glob.glob("rvc-model/*.index"))
    if not pth_files:
        return stitched_wav

    cmd = [
        sys.executable, "-m", "rvc_python", "cli",
        "-i", stitched_wav,
        "-o", out_wav,
        "-mp", pth_files[0],
        "-de", "cpu",
        "-me", RVC_F0_METHOD,
        "-ir", str(RVC_INDEX_RATE),
        "-pi", str(RVC_F0_UP_KEY),
        "-fr", str(RVC_FILTER_RADIUS),
        "-rmr", str(RVC_RMS_MIX_RATE),
        "-pr", str(RVC_PROTECT)
    ]
    if idx_files and os.path.getsize(idx_files[0]) > 0:
        cmd.extend(["-ip", idx_files[0]])

    try:
        run_cmd(cmd)
        if os.path.exists(out_wav) and os.path.getsize(out_wav) > 0:
            return out_wav
    except Exception as exc:
        print(f"Peringatan RVC CLI gagal ({exc}), fallback ke audio TTS.")
    return stitched_wav


async def main():
    if not SCRIPT_TEXT:
        raise ValueError("SCRIPT_TEXT kosong! Pastikan n8n mengirim naskah & storyboard.")

    os.makedirs("tmp_audio", exist_ok=True)
    scenes = parse_script_input(SCRIPT_TEXT)
    if not scenes:
        raise ValueError("Tidak ada adegan valid yang berhasil diparsing dari SCRIPT_TEXT.")

    sent_pause_wav = "tmp_audio/pause_sent.wav"
    scene_pause_wav = "tmp_audio/pause_scene.wav"
    tail_pause_wav = "tmp_audio/pause_tail.wav"
    make_silence(sent_pause_wav, SENTENCE_PAUSE_SEC)
    make_silence(scene_pause_wav, SCENE_PAUSE_SEC)
    make_silence(tail_pause_wav, TAIL_SILENCE_SEC)

    scene_tts_wavs = []
    scene_tts_durs = []
    scene_raw_words = []
    part_idx = 0
    elevenlabs_hits = 0

    for sc_i, sc in enumerate(scenes):
        sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", sc["narration"]) if s.strip()]
        sc_concat = []
        sc_cur = 0.0
        sc_words = []

        for s_i, sentence in enumerate(sentences):
            raw_mp3 = f"tmp_audio/seg_{part_idx:03d}.mp3"
            raw_wav = f"tmp_audio/seg_{part_idx:03d}.wav"
            part_idx += 1

            events = []
            if synthesize_sentence_elevenlabs(sentence, raw_mp3):
                elevenlabs_hits += 1
            else:
                events = await synthesize_sentence_edgetts(sentence, raw_mp3)

            run_cmd([
                "ffmpeg", "-y", "-i", raw_mp3,
                "-ar", "44100", "-ac", "1", "-c:a", "pcm_s16le", raw_wav
            ])
            dur = get_audio_duration(raw_wav)
            if not events:
                events = build_proportional_words(sentence, dur)

            for st, en, w in events:
                sc_words.append((sc_cur + st, sc_cur + min(en, dur), w))

            sc_concat.append(f"file '{os.path.abspath(raw_wav)}'")
            sc_cur += dur

            if s_i < len(sentences) - 1:
                sc_concat.append(f"file '{os.path.abspath(sent_pause_wav)}'")
                sc_cur += SENTENCE_PAUSE_SEC

        sc_list_txt = f"tmp_audio/sc_list_{sc_i:03d}.txt"
        sc_wav = f"tmp_audio/scene_tts_{sc_i:03d}.wav"
        with open(sc_list_txt, "w", encoding="utf-8") as f:
            f.write("\n".join(sc_concat) + "\n")
        run_cmd([
            "ffmpeg", "-y", "-f", "concat", "-safe", "0",
            "-i", sc_list_txt, "-c", "copy", sc_wav
        ])

        scene_tts_wavs.append(sc_wav)
        scene_tts_durs.append(get_audio_duration(sc_wav))
        scene_raw_words.append(sc_words)

    using_elevenlabs = (part_idx > 0 and elevenlabs_hits == part_idx)
    master_concat = []
    scenes_timeline = []
    cursor = 0.0

    if using_elevenlabs:
        print(f"Menggunakan suara ElevenLabs ({ELEVENLABS_MODEL}) untuk {part_idx} kalimat (RVC dilewati).")
        for sc_i, (sc, sc_wav, speech_dur, raw_words) in enumerate(
            zip(scenes, scene_tts_wavs, scene_tts_durs, scene_raw_words)
        ):
            sc_start = cursor
            master_concat.append(f"file '{os.path.abspath(sc_wav)}'")
            cursor += speech_dur

            if sc_i < len(scenes) - 1:
                master_concat.append(f"file '{os.path.abspath(scene_pause_wav)}'")
                cursor += SCENE_PAUSE_SEC
            else:
                master_concat.append(f"file '{os.path.abspath(tail_pause_wav)}'")
                cursor += TAIL_SILENCE_SEC

            scaled_words = [
                {
                    "word": w,
                    "start": round(sc_start + st, 3),
                    "end": round(sc_start + en, 3)
                }
                for st, en, w in raw_words
            ]
            scenes_timeline.append(build_timeline_entry(sc_i, sc_start, cursor, sc, scaled_words))

        master_txt = "tmp_audio/master_concat.txt"
        stitched_final = "tmp_audio/stitched_elevenlabs.wav"
        with open(master_txt, "w", encoding="utf-8") as f:
            f.write("\n".join(master_concat) + "\n")
        run_cmd([
            "ffmpeg", "-y", "-f", "concat", "-safe", "0",
            "-i", master_txt, "-c", "copy", stitched_final
        ])
        apply_vocal_mastering(stitched_final, FINAL_VOICE)
    else:
        print("Beralih ke mode cadangan edge-tts + RVC.")
        rvc_scene_wavs = convert_rvc_per_scene(scene_tts_wavs)

        if rvc_scene_wavs:
            for sc_i, (sc, rvc_wav, tts_dur, raw_words) in enumerate(
                zip(scenes, rvc_scene_wavs, scene_tts_durs, scene_raw_words)
            ):
                sc_start = cursor
                actual_speech_dur = get_audio_duration(rvc_wav)
                ratio = (actual_speech_dur / tts_dur) if tts_dur > 0 else 1.0

                master_concat.append(f"file '{os.path.abspath(rvc_wav)}'")
                cursor += actual_speech_dur

                if sc_i < len(scenes) - 1:
                    master_concat.append(f"file '{os.path.abspath(scene_pause_wav)}'")
                    cursor += SCENE_PAUSE_SEC
                else:
                    master_concat.append(f"file '{os.path.abspath(tail_pause_wav)}'")
                    cursor += TAIL_SILENCE_SEC

                scaled_words = [
                    {
                        "word": w,
                        "start": round(sc_start + st * ratio, 3),
                        "end": round(sc_start + en * ratio, 3)
                    }
                    for st, en, w in raw_words
                ]
                scenes_timeline.append(build_timeline_entry(sc_i, sc_start, cursor, sc, scaled_words))

            master_txt = "tmp_audio/master_concat.txt"
            stitched_final = "tmp_audio/stitched_rvc.wav"
            with open(master_txt, "w", encoding="utf-8") as f:
                f.write("\n".join(master_concat) + "\n")
            run_cmd([
                "ffmpeg", "-y", "-f", "concat", "-safe", "0",
                "-i", master_txt, "-c", "copy", stitched_final
            ])
            apply_vocal_mastering(stitched_final, FINAL_VOICE)
        else:
            tts_cursor = 0.0
            raw_timings = []
            for sc_i, (sc_wav, tts_dur) in enumerate(zip(scene_tts_wavs, scene_tts_durs)):
                st = tts_cursor
                master_concat.append(f"file '{os.path.abspath(sc_wav)}'")
                tts_cursor += tts_dur
                if sc_i < len(scenes) - 1:
                    master_concat.append(f"file '{os.path.abspath(scene_pause_wav)}'")
                    tts_cursor += SCENE_PAUSE_SEC
                else:
                    master_concat.append(f"file '{os.path.abspath(tail_pause_wav)}'")
                    tts_cursor += TAIL_SILENCE_SEC
                raw_timings.append((st, tts_cursor, tts_dur))

            master_txt = "tmp_audio/master_concat.txt"
            stitched_tts = "tmp_audio/stitched_tts.wav"
            with open(master_txt, "w", encoding="utf-8") as f:
                f.write("\n".join(master_concat) + "\n")
            run_cmd([
                "ffmpeg", "-y", "-f", "concat", "-safe", "0",
                "-i", master_txt, "-c", "copy", stitched_tts
            ])

            rvc_out = convert_rvc_cli_fallback(stitched_tts, "tmp_audio/rvc_cli_out.wav")
            apply_vocal_mastering(rvc_out, FINAL_VOICE)
            final_dur = get_audio_duration(FINAL_VOICE)
            global_ratio = (final_dur / tts_cursor) if tts_cursor > 0 else 1.0

            for sc_i, (sc, (st, en, tts_dur), raw_words) in enumerate(
                zip(scenes, raw_timings, scene_raw_words)
            ):
                sc_start = round(st * global_ratio, 3)
                sc_end = round(final_dur if sc_i == len(scenes) - 1 else en * global_ratio, 3)
                scaled_words = [
                    {
                        "word": w,
                        "start": round(sc_start + wst * global_ratio, 3),
                        "end": round(sc_start + wen * global_ratio, 3)
                    }
                    for wst, wen, w in raw_words
                ]
                scenes_timeline.append(build_timeline_entry(sc_i, sc_start, sc_end, sc, scaled_words))

    with open(TIMELINE_OUTPUT, "w", encoding="utf-8") as f:
        json.dump(scenes_timeline, f, ensure_ascii=False, indent=2)

    total_final = get_audio_duration(FINAL_VOICE)
    engine_label = "ElevenLabs" if using_elevenlabs else "Edge-TTS + RVC"
    print(f"Selesai! Engine: {engine_label}, Adegan: {len(scenes_timeline)}, Durasi Final: {total_final:.3f}s")


if __name__ == "__main__":
    asyncio.run(main())
