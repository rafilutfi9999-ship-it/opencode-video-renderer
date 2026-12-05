#!/usr/bin/env python3
# scripts/audio_mastering.py
# Membaca /tmp/clean_script.json -> validasi ketat JSON storyboard ->
# sintesis ElevenLabs 1 paragraf utuh + timestamps per kata & adegan ->
# output voice.mp3 & scenes_timeline.json

import argparse
import base64
import json
import os
import re
import subprocess
import tempfile
import urllib.error
import urllib.request
from pathlib import Path

TAIL_SILENCE_SEC = 0.60
DEFAULT_MODEL_ID = "eleven_multilingual_v2"
DEFAULT_VOICE_ID = "pNInz6obpgDQGcFmaJgB"
DEFAULT_MAX_CHARS = 1800

VALID_THEMES = {
    "minimarket",
    "minimarket_exterior",
    "cafe_room",
    "restaurant_room",
    "hospital_clinic",
    "bank_atm",
    "bedroom",
    "office_room",
    "teras_kos",
    "bengkel_motor",
    "warung_kelontong",
    "barbershop",
    "classroom",
    "gym_room",
    "street_road",
    "day_city",
    "sunset_city",
    "night_city",
    "spotlight_stage",
}

VALID_ACTORS = {"main", "npc", "both"}
VALID_SPEAKERS = {"main", "npc", "both"}

VALID_COSTUMES = {
    "parkir",
    "kasir",
    "satpam",
    "bos",
    "teman",
    "pelayan",
    "kurir",
    "dokter",
    "teller",
    "ibu_kos",
    "montir",
    "barber",
    "dosen",
    "warga",
}

VALID_HELD_ITEMS = {
    "none",
    "shopping_bag",
    "money",
    "phone",
    "ticket",
    "files",
    "document",
    "coffee_cup",
    "food_box",
    "clipboard",
    "card",
    "key",
    "gift_box",
    "helmet",
    "laptop",
    "es_teh",
    "buku",
    "payung",
}

VALID_CAMERA_ANGLES = {"wide_shot", "medium_shot", "close_up", "dutch_tilt"}
VALID_EXPRESSIONS = {
    "happy",
    "scheming",
    "shock",
    "panic",
    "angry",
    "sad",
    "dollar",
    "eyes_closed",
    "sweat_smile",
}
VALID_POSES = {
    "idle",
    "point",
    "wave",
    "crossed",
    "panic",
    "hands_up",
    "celebrate",
    "pray",
    "offer",
}
VALID_VISUAL_EFFECTS = {
    "none",
    "sweat_drop",
    "anger_vein",
    "sparkle",
    "shock_lines",
    "smoke_puff",
}
VALID_PROP_TYPES = {
    "none",
    "stamp",
    "nameplate",
    "idea_bulb",
    "question",
    "stat",
    "padlock",
}
VALID_STAGES = {"HOOK", "SETUP", "KONFLIK", "KLIMAKS", "ENDING"}

COSTUME_ALIASES = {
    "tukang parkir": "parkir",
    "tukang_parkir": "parkir",
    "jukir": "parkir",
    "barista": "pelayan",
    "waiter": "pelayan",
    "ojol": "kurir",
    "paket": "kurir",
    "perawat": "dokter",
    "suster": "dokter",
    "cs": "teller",
    "bank": "teller",
    "ibu kos": "ibu_kos",
    "pemilik kos": "ibu_kos",
    "mekanik": "montir",
    "tukang cukur": "barber",
    "guru": "dosen",
    "orang": "warga",
}

PROP_TEXT_TRANSLATIONS = {
    "DEADLINE": "BATAS WAKTU",
    "SPLIT BILL": "BAGI DUA",
    "LOCKED": "TERKUNCI",
    "FORM": "FORMULIR",
    "SCAM": "JEBAKAN",
    "FAKE": "PALSU",
    "APPROVED": "DISETUJUI",
    "REJECTED": "DITOLAK",
    "WARNING": "AWAS",
    "ERROR": "GAGAL",
}


def clean_key(val, default: str) -> str:
    if val is None:
        return default
    s = str(val).strip().lower().replace("-", "_")
    return s if s else default


def normalize_prop_text(prop_type: str, raw_val) -> str:
    if prop_type in {"none", "question"}:
        return ""
    text = str(raw_val or "").strip().upper()
    if not text:
        return ""
    # Pencocokan substring agar frasa seperti "DEADLINE 17.00" ikut diterjemahkan
    for eng_word, id_word in PROP_TEXT_TRANSLATIONS.items():
        if eng_word in text:
            text = id_word
            break
    return text[:14].strip()


def load_raw_scenes(input_path: str | None = None) -> list[dict]:
    raw_text = ""
    candidates = []
    if input_path:
        candidates.append(Path(input_path))
    candidates.extend([Path("/tmp/clean_script.json"), Path("scenes_timeline.json")])

    for p in candidates:
        if p.exists() and p.stat().st_size > 0:
            raw_text = p.read_text(encoding="utf-8").strip()
            break

    if not raw_text:
        raw_text = (
            os.environ.get("SCRIPT_TEXT") or os.environ.get("RAW_SCRIPT_TEXT") or ""
        ).strip()

    if not raw_text:
        raise RuntimeError(
            "Naskah kosong: /tmp/clean_script.json maupun SCRIPT_TEXT tidak ditemukan."
        )

    raw_text = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw_text, flags=re.IGNORECASE).strip()

    try:
        parsed = json.loads(raw_text)
        if isinstance(parsed, list):
            scenes = [x for x in parsed if isinstance(x, dict)]
            if scenes:
                return scenes
        if isinstance(parsed, dict) and isinstance(parsed.get("scenes"), list):
            scenes = [x for x in parsed["scenes"] if isinstance(x, dict)]
            if scenes:
                return scenes
    except Exception as exc:
        raise ValueError(
            f"Input dari n8n bukan JSON storyboard valid (mungkin balasan teks AI): {raw_text[:160]}"
        ) from exc

    raise ValueError("Struktur JSON tidak memiliki array 'scenes' yang valid.")


def normalize_scene_metadata(raw_scenes: list[dict]) -> list[dict]:
    normalized = []
    prev_stage = ""

    for idx, sc in enumerate(raw_scenes):
        narration = ""
        for key in ("narration", "text", "voiceover", "audio_text", "script"):
            val = sc.get(key)
            if isinstance(val, str) and val.strip():
                narration = re.sub(r"\s+", " ", val).strip()
                break

        if not narration:
            continue

        stage = str(sc.get("stage") or ("HOOK" if idx == 0 else "SETUP")).strip().upper()
        if stage not in VALID_STAGES:
            stage = "SETUP"

        is_stage_change = bool(idx == 0 or stage != prev_stage)
        prev_stage = stage

        theme = clean_key(sc.get("backdrop_theme"), "day_city")
        if theme not in VALID_THEMES:
            theme = "day_city"

        actor = clean_key(sc.get("actor_role"), "main")
        if actor not in VALID_ACTORS:
            actor = "main"

        speaker = clean_key(sc.get("active_speaker"), "main")
        if speaker not in VALID_SPEAKERS:
            speaker = "main"

        raw_costume = clean_key(sc.get("npc_costume"), "warga")
        raw_costume = COSTUME_ALIASES.get(raw_costume, raw_costume)
        npc_costume = raw_costume if raw_costume in VALID_COSTUMES else "warga"

        held = clean_key(sc.get("held_item"), "none")
        if held == "document":
            held = "files"
        if held not in VALID_HELD_ITEMS:
            held = "none"

        cam = clean_key(sc.get("camera_angle"), "medium_shot")
        if cam not in VALID_CAMERA_ANGLES:
            cam = "medium_shot"

        expr = clean_key(sc.get("expression"), "happy")
        if expr not in VALID_EXPRESSIONS:
            expr = "happy"

        npc_expr = clean_key(sc.get("npc_expression"), "happy")
        if npc_expr not in VALID_EXPRESSIONS:
            npc_expr = "happy"

        pose = clean_key(sc.get("pose"), "idle")
        if pose not in VALID_POSES:
            pose = "idle"

        npc_pose = clean_key(sc.get("npc_pose"), "idle")
        if npc_pose not in VALID_POSES:
            npc_pose = "idle"

        vfx = clean_key(sc.get("visual_effect"), "none")
        if vfx not in VALID_VISUAL_EFFECTS:
            vfx = "none"

        prop_type = clean_key(sc.get("prop_type"), "none")
        if prop_type not in VALID_PROP_TYPES:
            prop_type = "none"

        prop_text = normalize_prop_text(prop_type, sc.get("prop_text"))

        normalized.append(
            {
                "index": len(normalized),
                "stage": stage,
                "is_stage_change": is_stage_change,
                "narration": narration,
                "mood": str(sc.get("mood") or "curious").strip().lower(),
                "backdrop_theme": theme,
                "actor_role": actor,
                "active_speaker": speaker,
                "npc_costume": npc_costume,
                "npc_expression": npc_expr,
                "npc_pose": npc_pose,
                "held_item": held,
                "camera_angle": cam,
                "expression": expr,
                "pose": pose,
                "visual_effect": vfx,
                "prop_type": prop_type,
                "prop_text": prop_text,
                "sfx_cue": clean_key(sc.get("sfx_cue"), "none"),
            }
        )

    if not normalized:
        raise ValueError("Tidak ada kalimat narasi valid di dalam naskah.")
    return normalized


def get_audio_duration(audio_path: Path) -> float:
    cmd = [
        "ffprobe",
        "-v",
        "error",
        "-show_entries",
        "format=duration",
        "-of",
        "default=noprint_wrappers=1:nokey=1",
        str(audio_path),
    ]
    res = subprocess.run(cmd, capture_output=True, text=True, check=True)
    return float(res.stdout.strip())


def characters_to_words(alignment: dict) -> list[dict]:
    chars = alignment.get("characters") or []
    starts = alignment.get("character_start_times_seconds") or []
    ends = alignment.get("character_end_times_seconds") or []

    if not chars or len(chars) != len(starts) or len(chars) != len(ends):
        return []

    words = []
    cur_chars = []
    cur_start = None
    cur_end = None

    for ch, st, en in zip(chars, starts, ends):
        if str(ch).isspace():
            if cur_chars:
                token = "".join(cur_chars).strip()
                if re.search(r"[A-Za-z0-9À-ÿ]", token):
                    words.append(
                        {
                            "word": token,
                            "start": round(float(cur_start), 4),
                            "end": round(float(cur_end), 4),
                        }
                    )
                cur_chars = []
                cur_start = None
                cur_end = None
        else:
            if cur_start is None:
                cur_start = float(st)
            cur_end = float(en)
            cur_chars.append(str(ch))

    if cur_chars:
        token = "".join(cur_chars).strip()
        if re.search(r"[A-Za-z0-9À-ÿ]", token):
            words.append(
                {
                    "word": token,
                    "start": round(float(cur_start), 4),
                    "end": round(float(cur_end), 4),
                }
            )

    return words


def fallback_word_timestamps(text: str, start_offset: float, duration: float) -> list[dict]:
    tokens = [t for t in str(text or "").strip().split() if t]
    if not tokens:
        return []
    total_chars = sum(max(1, len(t)) for t in tokens)
    cursor = start_offset
    words = []
    for tok in tokens:
        slice_dur = (max(1, len(tok)) / total_chars) * max(0.2, duration)
        words.append(
            {
                "word": tok,
                "start": round(cursor, 4),
                "end": round(cursor + slice_dur, 4),
            }
        )
        cursor += slice_dur
    return words


def _norm_alnum_len(text: str) -> int:
    cleaned = re.sub(r"[^A-Za-z0-9À-ÿ]", "", text)
    return max(1, len(cleaned))


def assign_continuous_timestamps(
    scenes: list[dict],
    all_words: list[dict],
    raw_audio_duration: float,
) -> None:
    """Memetakan timestamp kata & batas pergantian tiap adegan dari 1 audio paragraf utuh."""
    num_scenes = len(scenes)
    scene_char_weights = [_norm_alnum_len(s["narration"]) for s in scenes]
    total_scene_chars = sum(scene_char_weights)

    if not all_words:
        cursor = 0.0
        for idx, sc in enumerate(scenes):
            dur = (scene_char_weights[idx] / total_scene_chars) * raw_audio_duration
            sc["start"] = round(cursor, 4)
            sc["end"] = round(cursor + dur, 4)
            sc["duration"] = round(dur, 4)
            sc["words"] = fallback_word_timestamps(sc["narration"], cursor, dur)
            cursor += dur
        return

    word_char_weights = [_norm_alnum_len(w["word"]) for w in all_words]
    total_word_chars = sum(word_char_weights)

    scene_word_groups: list[list[dict]] = []
    word_cursor = 0
    cum_scene_chars = 0
    cum_word_chars = 0

    for idx in range(num_scenes):
        cum_scene_chars += scene_char_weights[idx]
        if idx == num_scenes - 1:
            group = all_words[word_cursor:]
            word_cursor = len(all_words)
        else:
            target_word_chars = (cum_scene_chars / total_scene_chars) * total_word_chars
            remaining_scenes = num_scenes - idx - 1
            max_allowed_idx = max(word_cursor + 1, len(all_words) - remaining_scenes)

            group = []
            while word_cursor < max_allowed_idx:
                w = all_words[word_cursor]
                w_len = word_char_weights[word_cursor]
                if (
                    group
                    and cum_word_chars >= target_word_chars
                    and (cum_word_chars + w_len - target_word_chars)
                    > (target_word_chars - cum_word_chars)
                ):
                    break
                group.append(w)
                cum_word_chars += w_len
                word_cursor += 1

        scene_word_groups.append(group)

    # Tentukan titik potong visual tepat di tengah jeda napas alami antar kalimat
    boundaries = [0.0]
    for idx in range(num_scenes - 1):
        curr_group = scene_word_groups[idx]
        next_group = scene_word_groups[idx + 1]
        if curr_group and next_group:
            cut_time = (curr_group[-1]["end"] + next_group[0]["start"]) / 2.0
        elif curr_group:
            cut_time = curr_group[-1]["end"]
        elif next_group:
            cut_time = next_group[0]["start"]
        else:
            cut_time = boundaries[-1] + 0.3

        cut_time = max(boundaries[-1] + 0.15, min(raw_audio_duration, cut_time))
        boundaries.append(round(cut_time, 4))

    boundaries.append(round(raw_audio_duration, 4))

    for idx, sc in enumerate(scenes):
        st = boundaries[idx]
        en = boundaries[idx + 1]
        sc["start"] = st
        sc["end"] = en
        sc["duration"] = round(max(0.15, en - st), 4)
        sc["words"] = scene_word_groups[idx] or fallback_word_timestamps(
            sc["narration"], st, max(0.15, en - st)
        )


def build_silence_mp3(duration_sec: float, out_mp3: Path) -> None:
    dur = max(0.05, float(duration_sec))
    cmd = [
        "ffmpeg",
        "-y",
        "-f",
        "lavfi",
        "-i",
        "anullsrc=r=44100:cl=mono",
        "-t",
        f"{dur:.3f}",
        "-c:a",
        "libmp3lame",
        "-b:a",
        "128k",
        str(out_mp3),
    ]
    subprocess.run(cmd, capture_output=True, check=True)


def synthesize_paragraph_elevenlabs(
    full_text: str,
    voice_id: str,
    api_key: str,
    model_id: str,
    out_mp3: Path,
) -> tuple[float, list[dict]]:
    clean_text = re.sub(r"\s+", " ", str(full_text or "")).strip()
    if not clean_text:
        build_silence_mp3(0.5, out_mp3)
        return 0.5, []

    url = f"https://api.elevenlabs.io/v1/text-to-speech/{voice_id}/with-timestamps"
    payload = {
        "text": clean_text,
        "model_id": model_id,
        "voice_settings": {
            "stability": 0.48,
            "similarity_boost": 0.75,
            "style": 0.25,
            "use_speaker_boost": True,
        },
    }

    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Accept": "application/json",
            "Content-Type": "application/json",
            "xi-api-key": api_key,
        },
        method="POST",
    )

    try:
        with urllib.request.urlopen(req, timeout=120) as resp:
            body = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        err_detail = e.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"ElevenLabs API error ({e.code}): {err_detail}") from e

    audio_b64 = body.get("audio_base64")
    if not audio_b64:
        raise RuntimeError("Respons ElevenLabs tidak menyertakan audio_base64.")

    out_mp3.write_bytes(base64.b64decode(audio_b64))
    duration = get_audio_duration(out_mp3)

    alignment = body.get("alignment") or body.get("normalized_alignment") or {}
    words = characters_to_words(alignment)
    return duration, words


def concat_and_master_audio(segment_files: list[Path], final_audio: Path) -> float:
    final_audio.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmpdir:
        tmp_path = Path(tmpdir)
        concat_list = tmp_path / "concat.txt"
        lines = [f"file '{seg.resolve().as_posix()}'" for seg in segment_files]
        concat_list.write_text("\n".join(lines), encoding="utf-8")

        raw_merged = tmp_path / "merged.wav"
        cmd_concat = [
            "ffmpeg",
            "-y",
            "-f",
            "concat",
            "-safe",
            "0",
            "-i",
            str(concat_list),
            "-ar",
            "44100",
            "-ac",
            "2",
            str(raw_merged),
        ]
        subprocess.run(cmd_concat, capture_output=True, check=True)

        cmd_master = [
            "ffmpeg",
            "-y",
            "-i",
            str(raw_merged),
            "-af",
            "loudnorm=I=-16:TP=-1.5:LRA=11",
            "-ar",
            "44100",
            "-ac",
            "2",
            "-c:a",
            "libmp3lame",
            "-b:a",
            "192k",
            str(final_audio),
        ]
        subprocess.run(cmd_master, capture_output=True, check=True)

    return get_audio_duration(final_audio)


def main() -> None:
    parser = argparse.ArgumentParser(description="Sintesis & mastering audio ElevenLabs")
    parser.add_argument("--input", "-i", dest="input_path", default=None)
    parser.add_argument("--output", "-o", dest="output_audio", default="voice.mp3")
    parser.add_argument("--timeline", "-t", dest="output_timeline", default="scenes_timeline.json")
    args, _ = parser.parse_known_args()

    api_key = (os.getenv("ELEVENLABS_API_KEY") or "").strip()
    if not api_key:
        raise EnvironmentError("Environment variable ELEVENLABS_API_KEY belum diatur.")

    voice_id = (os.getenv("ELEVENLABS_VOICE_ID") or "").strip() or DEFAULT_VOICE_ID
    model_id = (os.getenv("ELEVENLABS_MODEL_ID") or "").strip() or DEFAULT_MODEL_ID
    max_chars = int(os.getenv("MAX_ELEVENLABS_CHARS") or DEFAULT_MAX_CHARS)

    raw_scenes = load_raw_scenes(args.input_path)
    scenes = normalize_scene_metadata(raw_scenes)

    full_paragraph = " ".join(sc["narration"] for sc in scenes)
    if len(full_paragraph) > max_chars:
        raise ValueError(
            f"Pengaman kuota aktif: total {len(full_paragraph)} karakter melebihi batas {max_chars}."
        )

    output_audio = Path(args.output_audio)
    output_timeline = Path(args.output_timeline)

    with tempfile.TemporaryDirectory() as tmpdir:
        tmp_path = Path(tmpdir)
        raw_voice_mp3 = tmp_path / "paragraph_raw.mp3"

        raw_duration, all_words = synthesize_paragraph_elevenlabs(
            full_text=full_paragraph,
            voice_id=voice_id,
            api_key=api_key,
            model_id=model_id,
            out_mp3=raw_voice_mp3,
        )

        assign_continuous_timestamps(scenes, all_words, raw_duration)

        tail_file = tmp_path / "tail_silence.mp3"
        build_silence_mp3(TAIL_SILENCE_SEC, tail_file)

        total_duration = concat_and_master_audio([raw_voice_mp3, tail_file], output_audio)
        scenes[-1]["end"] = round(total_duration, 4)
        scenes[-1]["duration"] = round(total_duration - scenes[-1]["start"], 4)

    output_timeline.write_text(
        json.dumps(scenes, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    print(
        f"[audio_mastering] Sukses (1x continuous request, {len(full_paragraph)} karakter): "
        f"{len(scenes)} adegan, total durasi {total_duration:.2f}s -> {output_audio} & {output_timeline}"
    )


if __name__ == "__main__":
    main()
