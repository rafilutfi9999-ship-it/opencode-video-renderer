import argparse
import json
import os
import re
import sys
import time
from pathlib import Path
from typing import Any, Dict, List

import requests

CORE_CHANNEL_TAGS = [
    "shorts",
    "youtube shorts",
    "animasi indonesia",
    "kartun 2d",
    "animasi chibi",
    "cerita si chibi",
    "cerita pendek",
    "pov indonesia",
    "cerita pov",
    "drama sehari hari",
    "kisah relatable",
    "komedi situasi",
]


def clean_tags(raw_tags: Any, max_total_chars: int = 480) -> List[str]:
    candidates: List[str] = []
    if isinstance(raw_tags, list):
        candidates.extend(str(t).strip().lower() for t in raw_tags if str(t).strip())
    elif isinstance(raw_tags, str):
        candidates.extend(t.strip().lower() for t in raw_tags.split(",") if t.strip())

    candidates.extend(CORE_CHANNEL_TAGS)

    final_tags: List[str] = []
    seen = set()
    used_chars = 0

    for item in candidates:
        tag = re.sub(r"[^a-z0-9\s]", "", item).strip()
        if not tag or tag in seen:
            continue
        # Hitung panjang tag + 1 koma pemisah sesuai aturan 500 karakter YouTube
        cost = len(tag) + (1 if final_tags else 0)
        if used_chars + cost > max_total_chars:
            break
        seen.add(tag)
        final_tags.append(tag)
        used_chars += cost

    return final_tags


def build_youtube_metadata(storyboard: Dict[str, Any]) -> Dict[str, Any]:
    title = str(storyboard.get("title") or "Cerita Si Chibi").strip()[:100]
    scenes = storyboard.get("scenes") or []
    hook_text = scenes[0].get("narration", "") if scenes else ""

    description = str(storyboard.get("description") or "").strip()
    if not description:
        description = (
            f"{hook_text}\n\n"
            "Animasi kartun 2D Chibi seputar cerita POV sehari-hari dan kejadian relatable "
            "di sekitar kita.\n\n"
            "#Shorts #AnimasiIndonesia #CeritaPOV #DramaSehariHari #KartunLucu"
        )

    tags = clean_tags(storyboard.get("tags"))
    return {
        "title": title,
        "description": description,
        "tags": tags,
        "tags_csv": ", ".join(tags),
        "total_scenes": len(scenes),
        "duration_sec": storyboard.get("total_duration_sec", 0),
        "style_name": storyboard.get("style_name", "tall-tale"),
        "tts_provider": storyboard.get("tts_provider", "elevenlabs"),
    }


def send_video_to_n8n(
    video_path: str,
    storyboard_path: str,
    webhook_url: str,
    privacy_status: str = "private",
    max_retries: int = 3,
) -> Dict[str, Any]:
    video_file = Path(video_path)
    if not video_file.exists():
        raise FileNotFoundError(f"File video final tidak ditemukan: {video_path}")

    sb_file = Path(storyboard_path)
    storyboard: Dict[str, Any] = {}
    if sb_file.exists():
        storyboard = json.loads(sb_file.read_text(encoding="utf-8"))

    meta = build_youtube_metadata(storyboard)

    # Semua field form dikirim bersih via multipart/form-data
    form_data = {
        "title": meta["title"],
        "description": meta["description"],
        "tags": json.dumps(meta["tags"], ensure_ascii=False),
        "tags_csv": meta["tags_csv"],
        "privacy_status": privacy_status,
        "total_scenes": str(meta["total_scenes"]),
        "duration_sec": str(meta["duration_sec"]),
        "style_name": meta["style_name"],
        "tts_provider": meta["tts_provider"],
    }

    last_error: Exception | None = None
    for attempt in range(1, max_retries + 1):
        try:
            print(
                f"Mengirim video '{video_file.name}' + {len(meta['tags'])} tags "
                f"ke webhook n8n (percobaan {attempt}/{max_retries})..."
            )
            with video_file.open("rb") as f_vid:
                files = {
                    "video": (video_file.name, f_vid, "video/mp4"),
                }
                response = requests.post(
                    webhook_url,
                    data=form_data,
                    files=files,
                    timeout=180,
                )

            if 200 <= response.status_code < 300:
                print(
                    f"Berhasil terkirim ke n8n (HTTP {response.status_code}). "
                    f"Tags: {meta['tags_csv']}"
                )
                try:
                    return response.json()
                except ValueError:
                    return {"status": "ok", "raw_response": response.text}

            raise RuntimeError(
                f"Webhook n8n mengembalikan HTTP {response.status_code}: {response.text[:300]}"
            )
        except Exception as exc:
            last_error = exc
            print(f"Peringatan upload percobaan {attempt}: {exc}", file=sys.stderr)
            if attempt < max_retries:
                time.sleep(attempt * 5)

    raise RuntimeError(f"Gagal mengirim video ke n8n setelah {max_retries} percobaan: {last_error}")


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Kirim video MP4 final dan metadata YouTube (termasuk tags) ke webhook n8n."
    )
    parser.add_argument(
        "--video-path",
        default=os.getenv("FINAL_VIDEO_PATH", "output/video_final.mp4"),
        help="Path file MP4 hasil render.",
    )
    parser.add_argument(
        "--storyboard-path",
        default=os.getenv("STORYBOARD_OUTPUT_PATH", "output/storyboard_normalized.json"),
        help="Path JSON storyboard tervalidasi.",
    )
    parser.add_argument(
        "--webhook-url",
        default=os.getenv("N8N_UPLOAD_WEBHOOK_URL", ""),
        help="URL Webhook n8n penerima video.",
    )
    parser.add_argument(
        "--privacy-status",
        default=os.getenv("YOUTUBE_PRIVACY_STATUS", "private"),
        help="Status privasi awal YouTube (disarankan 'private').",
    )
    args = parser.parse_args()

    if not args.webhook_url.strip():
        raise EnvironmentError("N8N_UPLOAD_WEBHOOK_URL belum diset.")

    send_video_to_n8n(
        video_path=args.video_path,
        storyboard_path=args.storyboard_path,
        webhook_url=args.webhook_url.strip(),
        privacy_status=args.privacy_status.strip().lower(),
    )


if __name__ == "__main__":
    try:
        main()
    except Exception as err:
        print(f"ERROR workflow_utils: {err}", file=sys.stderr)
        sys.exit(1)
