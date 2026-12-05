#!/usr/bin/env python3
# scripts/audio_mastering.py
# Sintesis suara ElevenLabs + word-level timestamps + mastering audio + jeda akhir 0.60 detik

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
INTER_SCENE_PAUSE_SEC = 0.16
DEFAULT_MODEL_ID = "eleven_multilingual_v2"
DEFAULT_VOICE_ID = "pNInz6obpgDQGcFmaJgB"


def resolve_timeline_path(raw_path: str) -> Path:
    p_raw = Path(raw_path)
    if p_raw.exists():
        return p_raw

    common_names = [
        "scenes_timeline.json",
        "storyboard.json",
        "scenes.json",
        "timeline.json",
        "normalized_storyboard.json",
        "script_normalized.json",
    ]
    for name in common_names:
        for base in [Path("."), Path("output"), Path("data"), Path("temp"), Path("work")]:
            cand = base / name
            if cand.exists():
                return cand

    ignored = {"package.json", "package-lock.json", "tsconfig.json", "opencode.json"}
    json_files = [
        f
        for f in Path(".").rglob("*.json")
        if f.name.lower() not in ignored and "node_modules" not in f.parts
    ]
    json_files.sort(key=lambda f: f.stat().st_mtime, reverse=True)

    for jf in json_files:
        try:
            data = json.loads(jf.read_text(encoding="utf-8"))
            if isinstance(data, list) and len(data) > 0 and isinstance(data[0], dict):
                return jf
            if isinstance(data, dict) and isinstance(data.get("scenes"), list):
                return jf
        except Exception:
            continue

    raise FileNotFoundError(
        f"File timeline JSON tidak ditemukan. File JSON yang ada di workspace: {[str(x) for x in json_files]}"
    )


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


def fallback_word_timestamps(text: str, duration: float) -> list[dict]:
    tokens = [t for t in str(text or "").strip().split() if t]
    if not tokens:
        return []
    total_chars = sum(max(1, len(t)) for t in tokens)
    cursor = 0.0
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


def synthesize_sentence_elevenlabs(
    text: str,
    voice_id: str,
    api_key: str,
    model_id: str,
    out_mp3: Path,
) -> tuple[float, list[dict]]:
    clean_text = re.sub(r"\s+", " ", str(text or "")).strip()
    if not clean_text:
        build_silence_mp3(0.4, out_mp3)
        return 0.4, []

    url = f"https://api.elevenlabs.io/v1/text-to-speech/{voice_id}/with-timestamps"
    payload = {
        "text": clean_text,
        "model_id": model_id,
        "voice_settings": {
            "stability": 0.55,
            "similarity_boost": 0.75,
            "style": 0.20,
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
        with urllib.request.urlopen(req, timeout=90) as resp:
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
    if not words:
        words = fallback_word_timestamps(clean_text, duration)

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

        codec_args = ["-c:a", "libmp3lame", "-b:a", "192k"]
        if final_audio.suffix.lower() == ".wav":
            codec_args = ["-c:a", "pcm_s16le"]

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
            *codec_args,
            str(final_audio),
        ]
        subprocess.run(cmd_master, capture_output=True, check=True)

    return get_audio_duration(final_audio)


def extract_narration_text(scene: dict) -> str:
    for key in ("narration", "text", "voiceover", "audio_text", "script"):
        val = scene.get(key)
        if isinstance(val, str) and val.strip():
            return val.strip()
    return ""


def process_timeline(
    timeline_path: Path,
    output_audio: Path,
    api_key: str,
    voice_id: str,
    model_id: str,
) -> None:
    if not timeline_path.exists():
        raise FileNotFoundError(f"Timeline tidak ditemukan: {timeline_path}")

    raw_data = json.loads(timeline_path.read_text(encoding="utf-8"))
    is_list_root = isinstance(raw_data, list)
    scenes = raw_data if is_list_root else raw_data.get("scenes", [])

    if not isinstance(scenes, list) or not scenes:
        raise ValueError("Daftar adegan (scenes) di scenes_timeline.json kosong.")

    if not is_list_root:
        voice_id = str(raw_data.get("voice_id") or voice_id).strip()
        model_id = str(raw_data.get("model_id") or model_id).strip()

    with tempfile.TemporaryDirectory() as tmpdir:
        tmp_path = Path(tmpdir)
        segment_files: list[Path] = []
        cursor = 0.0

        pause_file = tmp_path / "pause.mp3"
        build_silence_mp3(INTER_SCENE_PAUSE_SEC, pause_file)

        for idx, scene in enumerate(scenes):
            narration = extract_narration_text(scene)
            seg_mp3 = tmp_path / f"scene_{idx:03d}.mp3"

            dur, rel_words = synthesize_sentence_elevenlabs(
                text=narration,
                voice_id=voice_id,
                api_key=api_key,
                model_id=model_id,
                out_mp3=seg_mp3,
            )

            shifted_words = [
                {
                    "word": w["word"],
                    "start": round(cursor + float(w["start"]), 4),
                    "end": round(cursor + float(w["end"]), 4),
                }
                for w in rel_words
            ]

            scene_start = round(cursor, 4)
            scene_end = round(cursor + dur, 4)
            if idx < len(scenes) - 1:
                scene_end = round(scene_end + INTER_SCENE_PAUSE_SEC, 4)
            else:
                scene_end = round(scene_end + TAIL_SILENCE_SEC, 4)

            scene["start"] = scene_start
            scene["end"] = scene_end
            scene["duration"] = round(scene_end - scene_start, 4)
            scene["words"] = shifted_words

            segment_files.append(seg_mp3)
            cursor += dur

            if idx < len(scenes) - 1:
                segment_files.append(pause_file)
                cursor += INTER_SCENE_PAUSE_SEC

        tail_file = tmp_path / "tail_silence.mp3"
        build_silence_mp3(TAIL_SILENCE_SEC, tail_file)
        segment_files.append(tail_file)

        total_duration = concat_and_master_audio(segment_files, output_audio)
        scenes[-1]["end"] = round(total_duration, 4)
        scenes[-1]["duration"] = round(total_duration - scenes[-1]["start"], 4)

    if is_list_root:
        updated_payload = scenes
    else:
        raw_data["scenes"] = scenes
        raw_data["audio_file"] = str(output_audio)
        raw_data["total_duration"] = round(total_duration, 4)
        updated_payload = raw_data

    timeline_path.write_text(
        json.dumps(updated_payload, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    print(
        f"[audio_mastering] Selesai: {len(scenes)} adegan, "
        f"total durasi {total_duration:.2f}s -> {output_audio}"
    )


def main() -> None:
    parser = argparse.ArgumentParser(description="Sintesis & mastering audio ElevenLabs")
    parser.add_argument(
        "pos_timeline",
        nargs="?",
        default=None,
        help="Path posisional ke scenes_timeline.json (opsional)",
    )
    parser.add_argument(
        "--timeline",
        "--input",
        "-i",
        dest="timeline",
        default="scenes_timeline.json",
        help="Path ke file scenes_timeline.json",
    )
    parser.add_argument(
        "--output",
        "--out",
        "-o",
        dest="output",
        default=None,
        help="Path file audio output",
    )
    parser.add_argument(
        "--voice-id",
        default=os.getenv("ELEVENLABS_VOICE_ID", DEFAULT_VOICE_ID),
        help="Voice ID ElevenLabs",
    )
    parser.add_argument(
        "--model-id",
        default=os.getenv("ELEVENLABS_MODEL_ID", DEFAULT_MODEL_ID),
        help="Model ID ElevenLabs",
    )
    args, _ = parser.parse_known_args()

    chosen_timeline = args.pos_timeline if args.pos_timeline else args.timeline
    timeline_path = resolve_timeline_path(chosen_timeline)

    if args.output:
        output_audio = Path(args.output)
    else:
        output_audio = timeline_path.parent / "narration.mp3"

    api_key = os.getenv("ELEVENLABS_API_KEY", "").strip()
    if not api_key:
        raise EnvironmentError("Environment variable ELEVENLABS_API_KEY belum diatur.")

    process_timeline(
        timeline_path=timeline_path,
        output_audio=output_audio,
        api_key=api_key,
        voice_id=args.voice_id,
        model_id=args.model_id,
    )


if __name__ == "__main__":
    main()
