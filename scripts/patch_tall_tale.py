#!/usr/bin/env python3
# scripts/patch_tall_tale.py
# Validasi aset storyboard & suntikkan cartoon_kit.js v3.5 ke proyek render

import argparse
import json
import re
import shutil
from pathlib import Path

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


def clean_key(val, default: str) -> str:
    if val is None:
        return default
    s = str(val).strip().lower().replace("-", "_")
    return s if s else default


def sanitize_scene(scene: dict, index: int) -> dict:
    item = dict(scene)

    stage = str(item.get("stage") or "SETUP").strip().upper()
    item["stage"] = stage if stage in VALID_STAGES else "SETUP"

    theme = clean_key(item.get("backdrop_theme"), "day_city")
    item["backdrop_theme"] = theme if theme in VALID_THEMES else "day_city"

    actor = clean_key(item.get("actor_role"), "main")
    item["actor_role"] = actor if actor in VALID_ACTORS else "main"

    speaker = clean_key(item.get("active_speaker"), "main")
    item["active_speaker"] = speaker if speaker in VALID_SPEAKERS else "main"

    raw_costume = clean_key(item.get("npc_costume"), "warga")
    raw_costume = COSTUME_ALIASES.get(raw_costume, raw_costume)
    item["npc_costume"] = raw_costume if raw_costume in VALID_COSTUMES else "warga"

    held = clean_key(item.get("held_item"), "none")
    if held == "document":
        held = "files"
    item["held_item"] = held if held in VALID_HELD_ITEMS else "none"

    cam = clean_key(item.get("camera_angle"), "medium_shot")
    item["camera_angle"] = cam if cam in VALID_CAMERA_ANGLES else "medium_shot"

    expr = clean_key(item.get("expression"), "happy")
    item["expression"] = expr if expr in VALID_EXPRESSIONS else "happy"

    npc_expr = clean_key(item.get("npc_expression"), "happy")
    item["npc_expression"] = npc_expr if npc_expr in VALID_EXPRESSIONS else "happy"

    pose = clean_key(item.get("pose"), "idle")
    item["pose"] = pose if pose in VALID_POSES else "idle"

    npc_pose = clean_key(item.get("npc_pose"), "idle")
    item["npc_pose"] = npc_pose if npc_pose in VALID_POSES else "idle"

    vfx = clean_key(item.get("visual_effect"), "none")
    item["visual_effect"] = vfx if vfx in VALID_VISUAL_EFFECTS else "none"

    prop_type = clean_key(item.get("prop_type"), "none")
    item["prop_type"] = prop_type if prop_type in VALID_PROP_TYPES else "none"

    raw_prop_text = str(item.get("prop_text") or "").strip().upper()
    if item["prop_type"] in {"none", "question"}:
        item["prop_text"] = ""
    else:
        item["prop_text"] = raw_prop_text[:14]

    item.setdefault("scene_index", index)
    return item


def sanitize_timeline(timeline_path: Path) -> None:
    if not timeline_path.exists():
        print(f"[patch_tall_tale] File timeline tidak ditemukan: {timeline_path}")
        return

    data = json.loads(timeline_path.read_text(encoding="utf-8"))

    if isinstance(data, list):
        sanitized = [sanitize_scene(sc, i) for i, sc in enumerate(data)]
        timeline_path.write_text(
            json.dumps(sanitized, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )
        print(f"[patch_tall_tale] Berhasil validasi {len(sanitized)} adegan di {timeline_path}.")
        return

    if isinstance(data, dict):
        scenes = data.get("scenes")
        if isinstance(scenes, list):
            data["scenes"] = [sanitize_scene(sc, i) for i, sc in enumerate(scenes)]
            timeline_path.write_text(
                json.dumps(data, ensure_ascii=False, indent=2),
                encoding="utf-8",
            )
            print(f"[patch_tall_tale] Berhasil validasi {len(data['scenes'])} adegan di {timeline_path}.")
        else:
            print("[patch_tall_tale] Key 'scenes' tidak ditemukan di timeline JSON.")


def inject_cartoon_kit(project_dir: Path, kit_source: Path) -> None:
    if not kit_source.exists():
        raise FileNotFoundError(f"cartoon_kit.js tidak ditemukan di: {kit_source}")

    project_dir.mkdir(parents=True, exist_ok=True)
    target_dirs = [project_dir]
    if (project_dir / "src").is_dir():
        target_dirs.append(project_dir / "src")
    if (project_dir / "public").is_dir():
        target_dirs.append(project_dir / "public")

    for d in target_dirs:
        dest = d / "cartoon_kit.js"
        if dest.resolve() != kit_source.resolve():
            shutil.copy2(kit_source, dest)
            print(f"[patch_tall_tale] Disalin ke: {dest}")

    html_files = list(project_dir.glob("*.html"))
    if (project_dir / "public").is_dir():
        html_files.extend((project_dir / "public").glob("*.html"))

    script_tag = '<script src="cartoon_kit.js"></script>'
    for html_file in html_files:
        content = html_file.read_text(encoding="utf-8")
        if "cartoon_kit.js" in content:
            continue

        if re.search(r"<script\b", content, flags=re.IGNORECASE):
            patched = re.sub(
                r"(<script\b)",
                f"{script_tag}\n  \\1",
                content,
                count=1,
                flags=re.IGNORECASE,
            )
        elif "</head>" in content:
            patched = content.replace("</head>", f"  {script_tag}\n</head>", 1)
        elif "</body>" in content:
            patched = content.replace("</body>", f"  {script_tag}\n</body>", 1)
        else:
            patched = f"{script_tag}\n{content}"

        html_file.write_text(patched, encoding="utf-8")
        print(f"[patch_tall_tale] Tag cartoon_kit.js disuntikkan ke: {html_file}")


def main() -> None:
    script_dir = Path(__file__).resolve().parent
    default_kit = script_dir / "cartoon_kit.js"

    parser = argparse.ArgumentParser(description="Patch & validasi pipeline Tall-Tale 2D")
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
        "--project-dir",
        "--dir",
        "-d",
        dest="project_dir",
        default=None,
        help="Folder proyek tempat HTML/JS dirender",
    )
    parser.add_argument(
        "--kit",
        default=str(default_kit),
        help="Path sumber file cartoon_kit.js",
    )
    args, _ = parser.parse_known_args()

    chosen_timeline = args.pos_timeline if args.pos_timeline else args.timeline
    timeline_path = resolve_timeline_path(chosen_timeline)

    if args.project_dir:
        proj_dir = Path(args.project_dir)
    elif timeline_path.exists() and timeline_path.parent != Path("."):
        proj_dir = timeline_path.parent
    else:
        proj_dir = Path(".")

    sanitize_timeline(timeline_path)
    inject_cartoon_kit(proj_dir, Path(args.kit))


if __name__ == "__main__":
    main()
