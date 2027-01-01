#!/usr/bin/env python3
# scripts/patch_tall_tale.py
# Dipanggil oleh workflow_utils.py:
#   - pre <proj_dir> <skill_dir>
#   - post <proj_dir>

import json
import re
import shutil
import sys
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
    "parking_lot",
    "angkot_inside",
    "campus",
    "mall",
    "bathroom",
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
    "ibu_hijab",
    "bapak_peci",
    "anak_kacamata",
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
    "confused",
    "sleepy",
    "shy",
    "relieved",
    "cry",
    "laugh",
    "smug",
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
    "facepalm",
    "cover_face",
    "shrug",
    "slump",
    "laugh_hold",
    "typing",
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
VALID_STAGES = {"HOOK", "SETUP", "KONFLIK", "KLIMAKS", "TWIST", "ENDING"}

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


def clean_key(val, default: str) -> str:
    if val is None:
        return default
    s = str(val).strip().lower().replace("-", "_")
    return s if s else default


def sanitize_scene(scene: dict, index: int) -> dict:
    item = dict(scene)
    item["index"] = int(item.get("index", index))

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
    item["prop_text"] = "" if item["prop_type"] in {"none", "question"} else raw_prop_text[:14]

    return item


def sanitize_json_file(json_path: Path) -> None:
    if not json_path.exists():
        return
    try:
        data = json.loads(json_path.read_text(encoding="utf-8"))
    except Exception:
        return

    if isinstance(data, list):
        sanitized = [sanitize_scene(sc, i) for i, sc in enumerate(data) if isinstance(sc, dict)]
        json_path.write_text(json.dumps(sanitized, ensure_ascii=False, indent=2), encoding="utf-8")
    elif isinstance(data, dict):
        changed = False
        for key in ("scenes", "shots"):
            if isinstance(data.get(key), list):
                data[key] = [
                    sanitize_scene(sc, i) for i, sc in enumerate(data[key]) if isinstance(sc, dict)
                ]
                changed = True
        if changed:
            json_path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")


def inject_cartoon_kit(proj_dir: Path, kit_source: Path) -> None:
    if not kit_source.exists():
        raise FileNotFoundError(f"cartoon_kit.js tidak ditemukan di: {kit_source}")

    core_dir = proj_dir / "src" / "core"
    core_dir.mkdir(parents=True, exist_ok=True)
    shutil.copy2(kit_source, core_dir / "cartoon_kit.js")
    shutil.copy2(kit_source, proj_dir / "cartoon_kit.js")
    if (proj_dir / "public").is_dir():
        shutil.copy2(kit_source, proj_dir / "public" / "cartoon_kit.js")

    html_files = list(proj_dir.glob("*.html"))
    if (proj_dir / "public").is_dir():
        html_files.extend((proj_dir / "public").glob("*.html"))

    script_tag = '<script src="./src/core/cartoon_kit.js"></script>'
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


def install_chibi_main(proj_dir: Path, main_source: Path) -> None:
    """v4.3: render deterministik 2D. src/main.js digantikan chibi_main.js (shots.js buatan LLM diabaikan)."""
    if not main_source.exists():
        print(f"[patch_tall_tale] chibi_main.js tidak ditemukan di {main_source}, pakai main.js bawaan.")
        return
    dst = proj_dir / "src" / "main.js"
    dst.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(main_source, dst)
    print(f"[patch_tall_tale] src/main.js digantikan chibi_main.js (renderer 2D deterministik): {dst}")


def _fetch_twemoji(needed: set, dest: Path) -> dict:
    """Ambil SVG Twemoji untuk tiap hex. Sumber: npm (@twemoji/svg), lalu CDN. Mengembalikan {hex: teks svg}."""
    import subprocess, tempfile, urllib.request
    got = {}
    src_dir = None
    try:
        tmp = Path(tempfile.mkdtemp(prefix="twemoji_"))
        subprocess.run(["npm", "install", "--prefix", str(tmp), "@twemoji/svg@15.0.0", "--no-audit", "--no-fund", "--silent"],
                       check=True, timeout=240)
        src_dir = tmp / "node_modules" / "@twemoji" / "svg"
        print(f"[patch_tall_tale] npm twemoji OK: {src_dir}")
    except Exception as exc:
        print(f"[patch_tall_tale] npm twemoji gagal ({exc}); mencoba CDN.")
    for hexname in sorted(needed):
        parts = hexname.split("-")
        cands = [hexname, hexname.replace("-fe0f", ""), parts[0] + "-fe0f" + ("-" + "-".join(parts[1:]) if len(parts) > 1 else ""), parts[0]]
        txt = None
        if src_dir is not None:
            for c in cands:
                f = src_dir / f"{c}.svg"
                if f.exists():
                    txt = f.read_text(encoding="utf-8")
                    break
        if txt is None:
            for c in cands:
                for base in ("https://cdn.jsdelivr.net/gh/jdecked/twemoji@15.0.0/assets/svg/", "https://unpkg.com/@twemoji/svg@15.0.0/"):
                    try:
                        with urllib.request.urlopen(base + c + ".svg", timeout=20) as r:
                            txt = r.read().decode("utf-8")
                        break
                    except Exception:
                        continue
                if txt:
                    break
        if txt:
            got[hexname] = txt
            try:
                (dest / f"{hexname}.svg").write_text(txt, encoding="utf-8")
            except Exception:
                pass
        else:
            print(f"[patch_tall_tale] emoji {hexname} TIDAK ditemukan di sumber mana pun, dipakai ikon cadangan.")
    return got


def install_emoji_assets(proj_dir: Path) -> None:
    """v12: gambar emoji (Twemoji, CC-BY 4.0) untuk objek utama.
    Disalin ke <proj>/emoji/ DAN ditanam sebagai data URI (emoji_data) di script.json + scenes_timeline.json,
    sehingga render tetap jalan walau folder emoji/ tidak ikut tersaji oleh server capture."""
    import base64
    needed = set()
    loaded = {}
    for name in ("script.json", "scenes_timeline.json"):
        f = proj_dir / name
        if not f.exists():
            print(f"[patch_tall_tale] DIAGNOSA: {name} tidak ada.")
            continue
        try:
            data = json.loads(f.read_text(encoding="utf-8"))
        except Exception:
            continue
        loaded[name] = data
        scenes = data if isinstance(data, list) else (data.get("scenes") or data.get("shots") or [])
        for sc in scenes:  # v12: jaring pengaman, hitung emoji_hex dari karakter emoji bila hilang
            for h in (sc.get("hero") or []) if isinstance(sc, dict) else []:
                if isinstance(h, dict) and not h.get("badge_hex") and h.get("badge"):
                    bc = [c for c in str(h["badge"]) if ord(c) not in (0xFE0F, 0x200D)]
                    if bc:
                        h["badge_hex"] = "-".join(f"{ord(c):x}" for c in bc)
                if isinstance(h, dict) and not h.get("emoji_hex") and h.get("emoji"):
                    cps = [c for c in str(h["emoji"]) if ord(c) not in (0xFE0F, 0x200D)]
                    if cps:
                        h["emoji_hex"] = "-".join(f"{ord(c):x}" for c in cps)
        ringkas = []
        for i, sc in enumerate(scenes):
            if isinstance(sc, dict):
                ringkas.append(f"{i + 1}:{sc.get('shot') or '-'}/hero={[h.get('animal') or h.get('emoji_hex') or h.get('icon') or '?' for h in (sc.get('hero') or []) if isinstance(h, dict)]}")
        print(f"[patch_tall_tale] DIAGNOSA {name}: " + " | ".join(ringkas))
        for sc in scenes:
            for h in (sc.get("hero") or []) if isinstance(sc, dict) else []:
                if isinstance(h, dict) and h.get("emoji_hex"):
                    needed.add(str(h["emoji_hex"]))
                if isinstance(h, dict) and h.get("badge_hex"):
                    needed.add(str(h["badge_hex"]))
    if not needed:
        print("[patch_tall_tale] DIAGNOSA: tidak ada emoji_hex di skrip. Cek audio_mastering.py/workflow_utils.py terbaru terpasang (field hero/shot/emoji harus lolos).")
        return
    dest = proj_dir / "emoji"
    dest.mkdir(exist_ok=True)
    try:
        got = _fetch_twemoji(needed, dest)
    except Exception as exc:
        print(f"[patch_tall_tale] PERINGATAN: emoji gagal disiapkan ({exc}); engine memakai ikon cadangan.")
        return
    uri = {h: "data:image/svg+xml;base64," + base64.b64encode(t.encode("utf-8")).decode("ascii") for h, t in got.items()}
    for name, data in loaded.items():
        scenes = data if isinstance(data, list) else (data.get("scenes") or data.get("shots") or [])
        for sc in scenes:
            for h in (sc.get("hero") or []) if isinstance(sc, dict) else []:
                if isinstance(h, dict) and h.get("emoji_hex") in uri:
                    h["emoji_data"] = uri[h["emoji_hex"]]
                if isinstance(h, dict) and h.get("badge_hex") in uri:
                    h["badge_data"] = uri[h["badge_hex"]]
        (proj_dir / name).write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"[patch_tall_tale] emoji siap: {len(got)} dari {len(needed)} (berkas + data tertanam di JSON)")


def write_director_note(proj_dir: Path) -> None:
    note_path = proj_dir / "VISUAL_DIRECTOR_NOTE.md"
    note_path.write_text(
        "# VISUAL DIRECTOR NOTE (2D Chibi Flat-Vector Cartoon Engine v3.5)\n\n"
        "- Gunakan hanya fungsi global dari `window`: `drawCartoonBackdrop`, `drawChibiCharacter`, "
        "`drawRubberStamp`, `drawNameplate`, `drawIdeaBulb`, `drawQuestionMarks`, "
        "`drawSpotlightStat`, `drawPadlock`, `drawSparkle`, `drawTornPaperSubtitle`.\n"
        "- Dilarang memakai `import ... from './core/cartoon_kit.js'` karena sudah dimuat lewat `<script>` di `index.html`.\n"
        "- `backdrop_theme` tersedia (19): `minimarket`, `minimarket_exterior`, `cafe_room`, `restaurant_room`, "
        "`hospital_clinic`, `bank_atm`, `bedroom`, `office_room`, `teras_kos`, `bengkel_motor`, "
        "`warung_kelontong`, `barbershop`, `classroom`, `gym_room`, `street_road`, `day_city`, "
        "`sunset_city`, `night_city`, `spotlight_stage`.\n"
        "- `npc_costume` tersedia (14): `parkir`, `kasir`, `satpam`, `bos`, `teman`, `pelayan`, "
        "`kurir`, `dokter`, `teller`, `ibu_kos`, `montir`, `barber`, `dosen`, `warga`.\n"
        "- `held_item` tersedia (16): `none`, `shopping_bag`, `money`, `phone`, `ticket`, `files`, "
        "`coffee_cup`, `food_box`, `clipboard`, `card`, `key`, `gift_box`, `helmet`, `laptop`, "
        "`es_teh`, `buku`, `payung`.\n",
        encoding="utf-8",
    )


def sanitize_shots_js(proj_dir: Path) -> None:
    shots_js = proj_dir / "src" / "shots.js"
    if not shots_js.exists():
        return
    code = shots_js.read_text(encoding="utf-8")
    if "cartoon_kit.js" in code and re.search(r"^\s*import\s+.*cartoon_kit\.js.*$", code, flags=re.MULTILINE):
        replacement = (
            "const { drawCartoonBackdrop, drawChibiCharacter, drawRubberStamp, drawNameplate, "
            "drawIdeaBulb, drawQuestionMarks, drawSpotlightStat, drawPadlock, drawSparkle, "
            "drawTornPaperSubtitle } = window;"
        )
        code = re.sub(
            r"^\s*import\s+.*cartoon_kit\.js.*;?\s*$",
            replacement,
            code,
            flags=re.MULTILINE,
        )
        shots_js.write_text(code, encoding="utf-8")
        print("[patch_tall_tale] Konversi ES import cartoon_kit.js -> window global di src/shots.js")


def main() -> None:
    script_dir = Path(__file__).resolve().parent
    kit_source = script_dir / "cartoon_kit.js"
    main_source = script_dir / "chibi_main.js"

    mode = sys.argv[1] if len(sys.argv) > 1 else "pre"
    proj_dir = Path(sys.argv[2]) if len(sys.argv) > 2 else Path(".")

    if mode == "pre":
        sanitize_json_file(proj_dir / "scenes_timeline.json")
        sanitize_json_file(proj_dir / "script.json")
        inject_cartoon_kit(proj_dir, kit_source)
        install_chibi_main(proj_dir, main_source)
        write_director_note(proj_dir)
        install_emoji_assets(proj_dir)
        print(f"[patch_tall_tale] Pre-patch selesai untuk {proj_dir}")
    elif mode == "post":
        inject_cartoon_kit(proj_dir, kit_source)
        install_chibi_main(proj_dir, main_source)
        sanitize_shots_js(proj_dir)
        sanitize_json_file(proj_dir / "scenes_timeline.json")
        sanitize_json_file(proj_dir / "script.json")
        install_emoji_assets(proj_dir)
        print(f"[patch_tall_tale] Post-patch selesai untuk {proj_dir}")


if __name__ == "__main__":
    main()
