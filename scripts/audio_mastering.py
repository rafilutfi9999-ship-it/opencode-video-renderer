#!/usr/bin/env python3
# scripts/audio_mastering.py
# Membaca /tmp/clean_script.json -> validasi JSON storyboard ->
# sintesis pure ElevenLabs 1 paragraf utuh + timestamps per kata & adegan ->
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
DEFAULT_VOICE_ID = "66eybjH6EmG8aE0dxqa7"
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
    "parking_lot",
    "angkot_inside",
    "campus",
    "mall",
    "bathroom",
}

VALID_BG_STYLES = {
    "dark_dramatic",
    "cream_warm",
    "pastel_sky",
    "pastel_peach",
    "pastel_mint",
    "pastel_lavender",
    "night_bedroom",
}

VALID_BG_ACCENTS = {"none", "window", "clock", "spotlight", "party_flags"}
VALID_SPEECH_SPEAKERS = {"none", "main", "npc"}
VALID_ACTORS = {"main", "npc", "both"}
VALID_SPEAKERS = {"main", "npc", "both"}
VALID_FOCUS_ACTORS = {"auto", "main", "npc", "both"}
VALID_ENTER_FROM = {"none", "left", "right"}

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
VALID_DIAGRAM_TYPES = {
    "none",
    "grid_wall",
    "counter",
    "split_screen",
    "thought_cloud",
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


def build_default_headline(narration: str) -> str:
    words = re.sub(r"[^\w\s\"']", "", narration).split()
    short = " ".join(words[:5]).upper()
    return short if short else "CERITA SI CHIBI"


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
                narration = re.sub(r"\s+", " ", re.sub(r"[*_`#]", "", val)).strip()
                break

        if not narration:
            continue

        stage = str(sc.get("stage") or ("HOOK" if idx == 0 else "SETUP")).strip().upper()
        if stage not in VALID_STAGES:
            stage = "SETUP"

        is_stage_change = bool(idx == 0 or stage != prev_stage)
        prev_stage = stage

        bg_style = clean_key(sc.get("bg_style"), "cream_warm")
        if bg_style not in VALID_BG_STYLES:
            bg_style = "cream_warm"

        bg_accent = clean_key(sc.get("bg_accent"), "none")
        if bg_accent not in VALID_BG_ACCENTS:
            bg_accent = "none"

        theme = clean_key(sc.get("backdrop_theme"), "office_room")
        if theme not in VALID_THEMES:
            theme = "office_room"

        actor = clean_key(sc.get("actor_role"), "main")
        if actor not in VALID_ACTORS:
            actor = "main"

        speaker = clean_key(sc.get("active_speaker"), "main")
        if speaker not in VALID_SPEAKERS:
            speaker = "main"

        focus_actor = clean_key(sc.get("focus_actor"), "auto")
        if focus_actor not in VALID_FOCUS_ACTORS:
            focus_actor = "auto"

        speech_speaker = clean_key(sc.get("speech_speaker"), "none")
        if speech_speaker not in VALID_SPEECH_SPEAKERS:
            speech_speaker = "none"

        enter_from = clean_key(sc.get("enter_from"), "none")
        if enter_from not in VALID_ENTER_FROM:
            enter_from = "none"

        raw_costume = clean_key(sc.get("npc_costume"), "teman")
        raw_costume = COSTUME_ALIASES.get(raw_costume, raw_costume)
        npc_costume = raw_costume if raw_costume in VALID_COSTUMES else "teman"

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

        diagram_type = clean_key(sc.get("diagram_type"), "none")
        if diagram_type not in VALID_DIAGRAM_TYPES:
            diagram_type = "none"

        diagram_data = sc.get("diagram_data") if isinstance(sc.get("diagram_data"), dict) else {}

        raw_headline = str(sc.get("bottom_headline") or "").strip().upper()
        bottom_headline = raw_headline if raw_headline else build_default_headline(narration)
        highlight_word = str(sc.get("highlight_word") or "").strip().upper()
        speech_bubble = str(sc.get("speech_bubble") or "").strip()[:48]
        comic_sfx = str(sc.get("comic_sfx") or "").strip().upper()[:12]
        visual_plan = str(sc.get("visual_plan") or "").strip()

        # v8: headline dinamis, latar sunburst, teks suara ber-audio-tag
        headline = clean_headline(sc.get("headline"))
        headlines = []
        for h in (sc.get("headlines") if isinstance(sc.get("headlines"), list) else [])[:4]:
            if isinstance(h, dict):
                ht = clean_headline(h.get("text"))
                if ht:
                    item = {"text": ht}
                    if str(h.get("word") or "").strip():
                        item["word"] = str(h.get("word")).strip()[:24]
                    try:
                        item["at"] = max(0.0, min(0.95, float(h.get("at"))))
                    except (TypeError, ValueError):
                        pass
                    headlines.append(item)
        shot = clean_key(sc.get("shot"), "")
        shot = shot if shot in ("visual", "character") else ""
        hero = []
        for hv in (sc.get("hero") if isinstance(sc.get("hero"), list) else [])[:2]:
            if not isinstance(hv, dict):
                continue
            emoji_char, emoji_hex = clean_emoji(hv.get("emoji"))
            badge_char, badge_hex = clean_emoji(hv.get("badge"))
            animal = clean_animal(hv.get("animal"))
            def _hue(v):
                try:
                    return max(-180, min(180, int(float(v))))
                except Exception:
                    return 0
            if str(hv.get("icon") or "") in ICON_NAMES or emoji_hex or animal:
                hero.append({
                    "animal": animal,
                    "hue": _hue(hv.get("hue")),
                    "badge": badge_char if (emoji_hex or animal) else "",
                    "badge_hex": badge_hex if (emoji_hex or animal) else "",
                    "badge_hue": _hue(hv.get("badge_hue")),
                    "icon": str(hv.get("icon")) if str(hv.get("icon") or "") in ICON_NAMES else "",
                    "emoji": emoji_char,
                    "emoji_hex": emoji_hex,
                    "word": str(hv.get("word") or "").strip()[:24],
                    "caption": str(hv.get("caption") or "").strip().upper()[:20],
                    "anim": clean_enum(hv.get("anim"), ICON_ANIMS, "pop"),
                })
        fx = clean_key(sc.get("fx"), "")
        fx = fx if fx in ("shake", "burst", "sparkle") else ""
        depth = clean_key(sc.get("depth"), "")
        depth = depth if depth in ("flat", "drift", "orbit", "dolly") else ""
        cta = re.sub(r"[*_`#\[\]]", "", str(sc.get("cta") or "")).strip().upper()[:34]
        bg_mode = "sunburst" if clean_key(sc.get("bg_mode"), "") == "sunburst" else ""
        bg_palette = clean_key(sc.get("bg_palette"), "")
        if bg_palette not in ("warm", "cool", "night", "gold", "red", "green", "sky"):
            bg_palette = ""
        voice_text = ""
        raw_vt = str(sc.get("voice_text") or "").strip()
        if raw_vt and _spoken_key(strip_audio_tags(raw_vt)) == _spoken_key(narration):
            voice_text = re.sub(r"\s+", " ", raw_vt)

        normalized.append(
            {
                "index": len(normalized),
                "stage": stage,
                "is_stage_change": is_stage_change,
                "narration": narration,
                "bottom_headline": bottom_headline,
                "highlight_word": highlight_word,
                "speech_bubble": speech_bubble,
                "speech_speaker": speech_speaker,
                "comic_sfx": comic_sfx,
                "visual_plan": visual_plan,
                "headline": headline,
                "headlines": headlines,
                "shot": shot,
                "hero": hero,
                "cta": cta,
                "fx": fx,
                "depth": depth,
                "bg_mode": bg_mode,
                "bg_palette": bg_palette,
                "voice_text": voice_text,
                "mood": str(sc.get("mood") or "curious").strip().lower(),
                "bg_style": bg_style,
                "bg_accent": bg_accent,
                "backdrop_theme": theme,
                "actor_role": actor,
                "active_speaker": speaker,
                "focus_actor": focus_actor,
                "enter_from": enter_from,
                "npc_costume": npc_costume,
                "npc_expression": npc_expr,
                "npc_pose": npc_pose,
                "held_item": held,
                "camera_angle": cam,
                "expression": expr,
                "pose": pose,
                "visual_effect": vfx,
                "prop_type": prop_type,
                "prop_text": str(sc.get("prop_text") or "").strip(),
                "diagram_type": diagram_type,
                "diagram_data": diagram_data,
                "trigger_keyword": str(sc.get("trigger_keyword") or "").strip(),
                "top_badge": str(sc.get("top_badge") or "").strip(),
                "step_badge": str(sc.get("step_badge") or "").strip(),
                "sfx_cue": clean_key(sc.get("sfx_cue"), "none"),
                "beats": clean_beats(sc.get("beats")),
                "camera_move": clean_enum(sc.get("camera_move"), ("none", "push_in", "pull_out", "drift_left", "drift_right"), "none"),
                "transition": clean_enum(sc.get("transition"), ("cut", "flash", "whip", "dip"), "cut"),
                "punch_keyword": re.sub(r"[^a-z0-9]", "", str(sc.get("punch_keyword") or "").lower()),
                "action": clean_enum(sc.get("action"), ("none", "walk_right", "walk_left", "bounce", "jump_scare", "door_pass", "run_right", "run_left", "fall", "shake_head"), "none"),
                "hook_text": re.sub(r"[*_`#]", "", str(sc.get("hook_text") or "")).strip()[:40],
                "hook_icon": clean_enum(sc.get("hook_icon"), ICON_NAMES, "question"),
                "visual_metaphor": str(sc.get("visual_metaphor") or "").strip(),
                "visuals": clean_visuals(sc.get("visuals")),
                "chat": clean_chat(sc.get("chat")),
                "chat_title": re.sub(r"[*_`#]", "", str(sc.get("chat_title") or "")).strip()[:24],
                "panel": clean_panel(sc.get("panel")),
            }
        )

    if not normalized:
        raise ValueError("Tidak ada kalimat narasi valid di dalam naskah.")
    finalize_shots(normalized)
    print('[audio_mastering] HERO v12: ' + ' | '.join(f"{i + 1}:{sc.get('shot') or '-'}={[(h.get('animal') or h.get('emoji_hex') or h.get('icon') or '?') for h in (sc.get('hero') or [])]}" for i, sc in enumerate(normalized)))
    return normalized


AUDIO_TAG_RE = re.compile(r"\[[^\[\]]{1,40}\]")


def strip_audio_tags(text: str) -> str:
    """Buang audio tag ElevenLabs seperti [curious] dari teks."""
    return re.sub(r"\s+", " ", AUDIO_TAG_RE.sub(" ", str(text or ""))).strip()


def _spoken_key(text: str) -> str:
    return re.sub(r"[^a-z0-9]", "", str(text or "").lower())


def clean_headline(raw) -> str:
    t = re.sub(r"[*_`#\[\]]", "", str(raw or "")).strip().upper()
    return re.sub(r"\s+", " ", t)[:28]


def clean_emoji(raw):
    """Kembalikan (karakter emoji, nama berkas Twemoji 'xxxx-xxxx') atau ('', '')."""
    cps = [ord(c) for c in str(raw or "") if ord(c) not in (0xFE0F, 0x200B) and not c.isspace()]
    if not cps or len(cps) > 8 or max(cps) < 0x2190:
        return "", ""
    return "".join(chr(c) for c in cps), "-".join(f"{c:x}" for c in cps)


def supports_audio_tags(model_id: str) -> bool:
    m = str(model_id or "").lower()
    return m.startswith("eleven_v3") or m.startswith("eleven_v4")


SHOT_VARIETY = [
    ("shock", "hands_up"), ("smug", "point"), ("confused", "shrug"), ("happy", "celebrate"),
    ("sweat_smile", "facepalm"), ("scheming", "offer"), ("laugh", "laugh_hold"), ("relieved", "wave"),
]
MOOD_LOOK = {
    "shock": ("shock", "hands_up"), "panic": ("panic", "panic"), "sad": ("sad", "slump"),
    "happy": ("happy", "celebrate"), "excited": ("laugh", "celebrate"), "curious": ("confused", "shrug"),
    "funny": ("laugh", "laugh_hold"), "angry": ("angry", "crossed"), "smug": ("smug", "point"),
    "relieved": ("relieved", "wave"),
}


def finalize_shots(scenes: list) -> None:
    """v9: shot visual butuh objek utama (hero); shot karakter tanpa ikon tempelan & ekspresi/pose bervariasi."""
    cycle = ["warm", "cool", "green", "gold", "night", "sky", "red"]
    for idx in range(2, len(scenes)):
        a, b, c = scenes[idx - 2], scenes[idx - 1], scenes[idx]
        if c.get("bg_mode") == "sunburst" and c.get("bg_palette") and a.get("bg_palette") == b.get("bg_palette") == c.get("bg_palette"):
            cur = c["bg_palette"]
            c["bg_palette"] = next(p for p in cycle[(cycle.index(cur) + 1) % len(cycle):] + cycle if p != cur)
            print(f"[audio_mastering] adegan {idx + 1}: palet sama 3x berturut-turut, diganti {c['bg_palette']}.")
    prev_look = None
    for idx, sc in enumerate(scenes):
        shot = sc.get("shot") or ""
        # v12 jaring pengaman bila prompt Sutradara menyimpang: hook dengan objek utama harus visual,
        # dan semua adegan ber-shot memakai latar sunburst (bukan kafe/kamar/mall yang tidak nyambung dengan topik).
        if idx == 0 and shot == "character" and sc.get("hero"):
            sc["shot"] = shot = "visual"
            print("[audio_mastering] adegan 1: hook punya objek utama, diubah jadi shot visual.")
        if not sc.get("depth"):  # v13: variasi kedalaman 2.5D bila Sutradara tidak memilih
            stage = str(sc.get("stage") or "").upper()
            sc["depth"] = "dolly" if stage in ("HOOK", "TWIST") else ("orbit" if stage == "KLIMAKS" else "drift")
        if shot in ("visual", "character") and sc.get("bg_mode") != "sunburst":
            sc["bg_mode"] = "sunburst"
            if not sc.get("bg_palette"):
                sc["bg_palette"] = {"shock": "red", "panic": "red", "angry": "red", "sad": "night", "tense": "night",
                                    "excited": "gold", "funny": "gold", "happy": "warm"}.get(str(sc.get("mood") or "").lower(), "cool")
        if shot == "visual":
            if not sc.get("hero"):
                vis = [v for v in (sc.get("visuals") or []) if isinstance(v, dict) and v.get("icon")]
                if vis:
                    sc["hero"] = [{"icon": vis[0]["icon"], "word": str(vis[0].get("word") or ""),
                                   "caption": str(vis[0].get("caption") or "").upper()[:20], "anim": "pop"}]
                else:
                    print(f"[audio_mastering] adegan {idx + 1}: shot visual tanpa objek utama, diubah jadi shot karakter.")
                    sc["shot"] = shot = "character"
            if shot == "visual":
                sc["visuals"] = []
                continue
        if shot == "character":
            sc["visuals"] = []
            sc["camera_angle"] = "medium_shot"  # close-up membuat karakter menabrak subtitle
            look = (sc.get("expression"), sc.get("pose"))
            if look == prev_look:
                mood = str(sc.get("mood") or "").lower()
                alt = MOOD_LOOK.get(mood)
                if not alt or alt == prev_look:
                    n = len(SHOT_VARIETY)
                    alt = next(SHOT_VARIETY[(idx + k) % n] for k in range(n) if SHOT_VARIETY[(idx + k) % n] != prev_look)
                sc["expression"], sc["pose"] = alt
                print(f"[audio_mastering] adegan {idx + 1}: ekspresi/pose sama dengan adegan karakter sebelumnya, diganti {alt}.")
            prev_look = (sc.get("expression"), sc.get("pose"))


def clean_beats(raw, limit=4):
    """v4.1: ambil beat (perubahan ekspresi/pose di tengah adegan) yang valid saja."""
    out = []
    if not isinstance(raw, list):
        return out
    allowed = ("expression", "pose", "visual_effect", "camera_angle", "held_item", "npc_expression", "npc_pose")
    for b in raw[:limit]:
        if not isinstance(b, dict):
            continue
        item = {k: str(b[k]).strip() for k in allowed if b.get(k)}
        word = re.sub(r"[^a-z0-9]", "", str(b.get("word") or "").lower())
        if word:
            item["word"] = word
        elif isinstance(b.get("at"), (int, float)):
            item["at"] = max(0.0, min(0.95, float(b["at"])))
        else:
            continue
        out.append(item)
    return out


ICON_NAMES = (
    "phone chat thought megaphone mail bell notif wifi battery laptop camera clock hourglass calendar target bulb "
    "question exclaim check cross star fire bolt scale magnifier brain eye spotlight mirror mask money coin wallet "
    "cart gift receipt chart_up chart_down trophy crown flag shield lock key heart broken_heart smile sad shock "
    "thumbs_up thumbs_down crowd person zzz sweat coffee book pencil shirt stain es_teh motor house cloud_rain sun "
    "moon arrow_up arrow_down arrow_right rocket bomb puzzle pin hand_point helmet map spray bed shower car bus traffic "
    "ship globe island scroll cannon clove building skyline banana mushroom sprout tree germ factory"
).split()
SLOT_NAMES = ("top_center", "top_left", "top_right", "mid_left", "mid_right", "high_center", "above_head", "near_left", "near_right")
ICON_ANIMS = ("none", "pop", "wobble", "pulse", "shake", "float", "spin", "drop", "slide_in", "slam", "fly_away", "heartbeat", "orbit")

# v15: hewan kartun bergerak (digambar engine, tanpa emoji). Nama harus sama dengan kunci di cartoon_kit.js (ZOO.reg)
ANIMALS = (
    "dog cat cow pig horse sheep elephant giraffe lion tiger zebra bear wolf fox deer rabbit mouse rhino hippo camel panda monkey squirrel "
    "chicken duck eagle parrot flamingo pigeon owl penguin bat fish shark whale dolphin puffer jellyfish octopus crab turtle "
    "frog snake crocodile lizard butterfly bee ant spider snail"
).split()
ANIMAL_ALIAS = {
    "anjing": "dog", "kucing": "cat", "sapi": "cow", "babi": "pig", "kuda": "horse", "domba": "sheep", "kambing": "sheep", "gajah": "elephant",
    "jerapah": "giraffe", "singa": "lion", "harimau": "tiger", "macan": "tiger", "zebra": "zebra", "beruang": "bear", "serigala": "wolf",
    "rubah": "fox", "rusa": "deer", "kelinci": "rabbit", "tikus": "mouse", "badak": "rhino", "kuda nil": "hippo", "unta": "camel",
    "monyet": "monkey", "kera": "monkey", "tupai": "squirrel", "ayam": "chicken", "bebek": "duck", "elang": "eagle", "rajawali": "eagle",
    "beo": "parrot", "burung beo": "parrot", "kakatua": "parrot", "bangau": "flamingo", "merpati": "pigeon", "burung": "pigeon",
    "burung dara": "pigeon", "gagak": "pigeon", "burung hantu": "owl", "hantu": "owl", "pinguin": "penguin", "kelelawar": "bat",
    "ikan": "fish", "hiu": "shark", "paus": "whale", "lumba-lumba": "dolphin", "lumba lumba": "dolphin", "buntal": "puffer",
    "ikan buntal": "puffer", "ubur-ubur": "jellyfish", "ubur ubur": "jellyfish", "gurita": "octopus", "cumi": "octopus", "cumi-cumi": "octopus",
    "kepiting": "crab", "rajungan": "crab", "udang": "crab", "kura-kura": "turtle", "kura kura": "turtle", "penyu": "turtle",
    "katak": "frog", "kodok": "frog", "ular": "snake", "buaya": "crocodile", "kadal": "lizard", "cicak": "lizard", "tokek": "lizard",
    "kupu-kupu": "butterfly", "kupu kupu": "butterfly", "lebah": "bee", "semut": "ant", "laba-laba": "spider", "laba laba": "spider",
    "siput": "snail", "bekicot": "snail",
    "bird": "pigeon", "frog": "frog", "toad": "frog", "turtle": "turtle", "tortoise": "turtle", "puffer fish": "puffer", "pufferfish": "puffer",
    "octopus": "octopus", "squid": "octopus", "bat": "bat", "goat": "sheep", "lamb": "sheep", "hen": "chicken", "rooster": "chicken",
    "seagull": "pigeon", "crow": "pigeon", "hawk": "eagle", "shrimp": "crab", "lobster": "crab", "gecko": "lizard", "bunny": "rabbit", "rat": "mouse",
}


def clean_animal(raw):
    """Kembalikan kunci hewan valid (atau ''). Terima nama Inggris, nama Indonesia, atau alias."""
    v = str(raw or "").strip().lower().replace("_", " ")
    if not v:
        return ""
    if v in ANIMALS:
        return v
    v2 = v.replace(" ", "")
    if v2 in ANIMALS:
        return v2
    return ANIMAL_ALIAS.get(v, "")



def clean_visuals(raw, limit=3):
    """v4.2: visual kontekstual per adegan; ikon/slot/anim di luar daftar dibuang."""
    out = []
    if not isinstance(raw, list):
        return out
    for v in raw[:limit]:
        if not isinstance(v, dict):
            continue
        icon = str(v.get("icon") or "").strip().lower()
        if icon not in ICON_NAMES:
            continue
        item = {
            "icon": icon,
            "slot": clean_enum(v.get("slot"), SLOT_NAMES, ""),
            "anim": clean_enum(v.get("anim"), ICON_ANIMS, "pop"),
            "caption": re.sub(r"[*_`#]", "", str(v.get("caption") or "")).strip()[:18],
        }
        if re.search(r"sfx|audio|visual|scene|prompt|storyboard|\bcue\b", item["caption"], re.I):
            item["caption"] = ""
        word = re.sub(r"[^a-z0-9]", "", str(v.get("word") or "").lower())
        if word:
            item["word"] = word
        elif isinstance(v.get("at"), (int, float)):
            item["at"] = max(0.0, min(0.95, float(v["at"])))
        if isinstance(v.get("scale"), (int, float)):
            item["scale"] = max(0.5, min(1.4, float(v["scale"])))
        out.append(item)
    return out


def clean_chat(raw, limit=4):
    """v5: pesan chat bergaya WhatsApp per adegan."""
    out = []
    if not isinstance(raw, list):
        return out
    for m in raw[:limit]:
        if not isinstance(m, dict):
            continue
        text = re.sub(r"[*_`#]", "", str(m.get("text") or "")).strip()[:70]
        if not text:
            continue
        item = {
            "from": "me" if str(m.get("from") or "").lower() == "me" else "other",
            "name": re.sub(r"[*_`#]", "", str(m.get("name") or "")).strip()[:14],
            "text": text,
        }
        word = re.sub(r"[^a-z0-9]", "", str(m.get("word") or "").lower())
        if word:
            item["word"] = word
        elif isinstance(m.get("at"), (int, float)):
            item["at"] = max(0.0, min(0.95, float(m["at"])))
        out.append(item)
    return out


def _t(v, n):
    return re.sub(r"[*_`#]", "", str(v or "")).strip()[:n]


def clean_panel(raw):
    """v5.7: panel info (struk / banding / angka) menggantikan visual+chat di adegan itu."""
    if not isinstance(raw, dict):
        return {}
    typ = str(raw.get("type") or "").strip().lower()
    out = {}
    if typ == "struk":
        items = []
        for it in (raw.get("items") or [])[:4]:
            if isinstance(it, dict) and _t(it.get("name"), 16):
                items.append({"name": _t(it.get("name"), 16), "price": _t(it.get("price"), 12)})
        if not items:
            return {}
        out = {"type": "struk", "title": _t(raw.get("title"), 20) or "STRUK", "items": items, "total": _t(raw.get("total"), 14)}
        _num = lambda x: int(re.sub(r"[^0-9]", "", str(x or "")) or 0)
        _sum = sum(_num(i["price"]) for i in items)
        if out["total"] and all(_num(i["price"]) for i in items) and _sum != _num(out["total"]):
            print(f"[audio_mastering] PERINGATAN STRUK: jumlah item {_sum} != total {_num(out['total'])} (data tidak diubah, perbaiki di Sutradara).")
        if len(raw.get("items") or []) > 4:
            print("[audio_mastering] PERINGATAN STRUK: item lebih dari 4 dipotong, total mungkin tidak cocok.")
    elif typ == "banding":
        out = {
            "type": "banding",
            "left_label": _t(raw.get("left_label"), 12) or "EKSPEKTASI", "left_text": _t(raw.get("left_text"), 22),
            "right_label": _t(raw.get("right_label"), 12) or "REALITA", "right_text": _t(raw.get("right_text"), 22),
        }
        if not out["left_text"] and not out["right_text"]:
            return {}
    elif typ == "angka":
        val = re.sub(r"[^0-9]", "", str(raw.get("value") or ""))[:9]
        if not val:
            return {}
        out = {"type": "angka", "label": _t(raw.get("label"), 22), "value": val, "prefix": _t(raw.get("prefix"), 4), "suffix": _t(raw.get("suffix"), 10)}
    elif typ == "hub":
        spokes = []
        for it in (raw.get("items") or [])[:6]:
            if isinstance(it, dict) and str(it.get("icon") or "") in ICON_NAMES:
                spokes.append({"icon": str(it["icon"]), "label": _t(it.get("label"), 10)})
        if len(spokes) < 3:
            return {}
        center = str(raw.get("center") or "")
        out = {"type": "hub", "title": _t(raw.get("title"), 24), "center": center if center in ICON_NAMES else "house", "center_label": _t(raw.get("center_label"), 14), "items": spokes}
    elif typ == "checklist":
        rows = []
        for it in (raw.get("items") or [])[:4]:
            if isinstance(it, dict) and _t(it.get("text"), 24):
                rows.append({"text": _t(it.get("text"), 24), "done": bool(it.get("done", True))})
        if not rows:
            return {}
        out = {"type": "checklist", "title": _t(raw.get("title"), 20) or "CATATAN", "items": rows}
    else:
        return {}
    word = re.sub(r"[^a-z0-9]", "", str(raw.get("word") or "").lower())
    if word:
        out["word"] = word
    elif isinstance(raw.get("at"), (int, float)):
        out["at"] = max(0.0, min(0.95, float(raw["at"])))
    return out


def clean_enum(value, valid, default):
    v = str(value or "").strip().lower()
    return v if v in valid else default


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

    depth = 0
    for ch, st, en in zip(chars, starts, ends):
        if str(ch) == "[":
            depth += 1
            continue
        if depth > 0:
            if str(ch) == "]":
                depth -= 1
            continue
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


def map_display_words_to_spoken_timings(
    display_text: str,
    spoken_words: list[dict],
    fallback_start: float,
    fallback_end: float,
) -> list[dict]:
    display_tokens = [t for t in str(display_text or "").strip().split() if t]
    if not display_tokens:
        return []
    if not spoken_words:
        return fallback_word_timestamps(
            display_text, fallback_start, max(0.15, fallback_end - fallback_start)
        )

    if len(display_tokens) == len(spoken_words):
        return [
            {
                "word": tok,
                "start": round(float(sp["start"]), 4),
                "end": round(float(sp["end"]), 4),
            }
            for tok, sp in zip(display_tokens, spoken_words)
        ]

    span_start = float(spoken_words[0]["start"])
    span_end = max(span_start + 0.15, float(spoken_words[-1]["end"]))
    weights = [max(1, len(t)) for t in display_tokens]
    total_weight = sum(weights)

    mapped = []
    cursor = span_start
    for tok, w in zip(display_tokens, weights):
        dur = (w / total_weight) * (span_end - span_start)
        mapped.append(
            {
                "word": tok,
                "start": round(cursor, 4),
                "end": round(cursor + dur, 4),
            }
        )
        cursor += dur
    return mapped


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
        sc["words"] = map_display_words_to_spoken_timings(
            sc["narration"], scene_word_groups[idx], st, en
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


def _voice_settings_for_model(model_id: str) -> dict:
    if model_id.strip().lower() == "eleven_v3":
        return {
            "stability": 0.50,
            "similarity_boost": 0.75,
        }
    return {
        "stability": 0.35,
        "similarity_boost": 0.75,
        "style": 0.70,
        "use_speaker_boost": True,
        "speed": 1.06,
    }


def _call_elevenlabs_with_timestamps(
    clean_text: str,
    voice_id: str,
    api_key: str,
    model_id: str,
) -> dict:
    url = f"https://api.elevenlabs.io/v1/text-to-speech/{voice_id}/with-timestamps"
    payload = {
        "text": clean_text,
        "model_id": model_id,
        "voice_settings": _voice_settings_for_model(model_id),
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
    with urllib.request.urlopen(req, timeout=120) as resp:
        return json.loads(resp.read().decode("utf-8"))


def _call_elevenlabs_standard_tts(
    clean_text: str,
    voice_id: str,
    api_key: str,
    model_id: str,
    out_mp3: Path,
) -> float:
    """Endpoint standar /text-to-speech/{voice_id} untuk model seperti eleven_v3."""
    url = f"https://api.elevenlabs.io/v1/text-to-speech/{voice_id}?output_format=mp3_44100_128"
    payload = {
        "text": clean_text,
        "model_id": model_id,
        "voice_settings": _voice_settings_for_model(model_id),
    }
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Accept": "audio/mpeg",
            "Content-Type": "application/json",
            "xi-api-key": api_key,
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=120) as resp:
        audio_bytes = resp.read()
    if not audio_bytes:
        raise RuntimeError(f"Respons audio kosong dari ElevenLabs untuk model {model_id}.")
    out_mp3.write_bytes(audio_bytes)
    return get_audio_duration(out_mp3)


def synthesize_paragraph_elevenlabs(
    full_text: str,
    voice_id: str,
    api_key: str,
    model_id: str,
    out_mp3: Path,
) -> tuple[float, list[dict], str]:
    clean_text = re.sub(r"\s+", " ", str(full_text or "")).strip()
    if not clean_text:
        build_silence_mp3(0.5, out_mp3)
        return 0.5, [], model_id

    candidate_models = []
    for m in (model_id, "eleven_multilingual_v2", "eleven_turbo_v2_5", "eleven_flash_v2_5"):
        m_clean = str(m or "").strip()
        if m_clean and m_clean not in candidate_models:
            candidate_models.append(m_clean)

    last_error = ""
    tagged_text = clean_text
    for idx, cand_model in enumerate(candidate_models):
        # model lama membacakan "[curious]" apa adanya -> tag dibuang untuk model yang tidak mendukung
        clean_text = tagged_text if supports_audio_tags(cand_model) else strip_audio_tags(tagged_text)
        # v8: eleven_v3 dicoba dulu lewat with-timestamps (agar subtitle/visual tersinkron kata asli);
        # bila ditolak, jatuh ke endpoint standar (timing diperkirakan).
        if cand_model.lower() == "eleven_v3":
            try:
                body = _call_elevenlabs_with_timestamps(clean_text, voice_id, api_key, cand_model)
                if body.get("audio_base64"):
                    out_mp3.write_bytes(base64.b64decode(body["audio_base64"]))
                    words = characters_to_words(body.get("alignment") or body.get("normalized_alignment") or {})
                    print(f"[audio_mastering] {cand_model} via with-timestamps OK ({len(words)} kata ber-timestamp).")
                    return get_audio_duration(out_mp3), words, cand_model
            except urllib.error.HTTPError as e:
                print(f"[audio_mastering] {cand_model} with-timestamps ditolak ({e.code}); pakai endpoint standar.")
            except Exception as e:
                print(f"[audio_mastering] {cand_model} with-timestamps gagal ({e}); pakai endpoint standar.")
            try:
                dur = _call_elevenlabs_standard_tts(
                    clean_text, voice_id, api_key, cand_model, out_mp3
                )
                print(f"[audio_mastering] Berhasil memakai {cand_model} via endpoint standar TTS.")
                return dur, [], cand_model
            except urllib.error.HTTPError as e:
                err_detail = e.read().decode("utf-8", errors="replace")
                last_error = f"{cand_model} ({e.code}): {err_detail[:220]}"
                print(f"[audio_mastering] {last_error}")
                continue

        try:
            body = _call_elevenlabs_with_timestamps(clean_text, voice_id, api_key, cand_model)
            audio_b64 = body.get("audio_base64")
            if not audio_b64:
                raise RuntimeError("Respons ElevenLabs tidak menyertakan audio_base64.")
            out_mp3.write_bytes(base64.b64decode(audio_b64))
            duration = get_audio_duration(out_mp3)
            alignment = body.get("alignment") or body.get("normalized_alignment") or {}
            words = characters_to_words(alignment)
            if idx > 0:
                print(f"[audio_mastering] Beralih sukses ke model ekspresif: {cand_model}")
            return duration, words, cand_model
        except urllib.error.HTTPError as e:
            err_detail = e.read().decode("utf-8", errors="replace")
            last_error = f"{cand_model} ({e.code}): {err_detail[:220]}"
            if e.code in (400, 422) and idx < len(candidate_models) - 1:
                print(
                    f"[audio_mastering] Model {cand_model} ditolak ({e.code}) [{err_detail[:140]}], "
                    f"mencoba {candidate_models[idx + 1]}..."
                )
                continue
            raise RuntimeError(f"ElevenLabs API error: {last_error}") from e

    raise RuntimeError(f"Semua model ElevenLabs gagal: {last_error}")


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


def _pause_after(sc: dict, nxt: dict) -> float:
    """Jeda (detik) setelah adegan sc sebelum adegan nxt: setup rapat, punchline diberi ruang diam yang terasa."""
    pause = 0.07
    text = str(sc.get("narration") or "").strip()
    stage = str(sc.get("stage") or "")
    if text.endswith("?"):
        pause = max(pause, 0.30)
    if text.endswith("..."):
        pause = max(pause, 0.35)
    if stage == "HOOK":
        pause = max(pause, 0.25)
    nstage = str(nxt.get("stage") or "")
    if nstage == "TWIST" and stage != nstage:
        pause = max(pause, 0.80)
    elif nstage == "KLIMAKS" and stage != nstage:
        pause = max(pause, 0.80)
    if nstage == "ENDING":
        pause = max(pause, 0.45)
    return pause


def _make_wav_silence(duration_sec: float, out_wav: Path) -> None:
    subprocess.run(
        ["ffmpeg", "-y", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=mono", "-t", f"{max(0.02, duration_sec):.3f}", str(out_wav)],
        capture_output=True, check=True,
    )


def insert_scene_pauses(scenes: list[dict], raw_mp3: Path, tmp_path: Path, max_total: float = 3.2) -> list[Path]:
    """Potong audio mentah di batas adegan, sisipkan jeda, dan geser semua timestamp.
    Mengembalikan daftar file wav untuk digabung. Jika gagal, kembalikan [raw_mp3] tanpa mengubah timing."""
    if str(os.getenv("SCENE_PAUSES", "1")).strip() == "0" or len(scenes) < 2:
        return [raw_mp3]
    pauses = [_pause_after(scenes[i], scenes[i + 1]) for i in range(len(scenes) - 1)]
    total = sum(pauses)
    if total > max_total:
        k = max_total / total
        pauses = [p * k for p in pauses]
    try:
        raw_total = get_audio_duration(raw_mp3)
        cuts = [0.0] + [float(sc["start"]) for sc in scenes[1:]] + [raw_total]
        files: list[Path] = []
        for i in range(len(scenes)):
            seg = tmp_path / f"seg_{i:02d}.wav"
            a, b = cuts[i], max(cuts[i] + 0.05, cuts[i + 1])
            subprocess.run(
                ["ffmpeg", "-y", "-i", str(raw_mp3), "-ss", f"{a:.4f}", "-to", f"{b:.4f}", "-ar", "44100", "-ac", "1", str(seg)],
                capture_output=True, check=True,
            )
            files.append(seg)
            if i < len(scenes) - 1:
                sil = tmp_path / f"pause_{i:02d}.wav"
                _make_wav_silence(pauses[i], sil)
                files.append(sil)
    except Exception as exc:  # pengaman: jangan gagalkan render hanya karena jeda
        print(f"[audio_mastering] PERINGATAN: gagal menyisipkan jeda ({exc}); memakai audio tanpa jeda.")
        return [raw_mp3]
    shift = 0.0
    for i, sc in enumerate(scenes):
        sc["start"] = round(float(sc["start"]) + shift, 4)
        for w in sc.get("words", []):
            w["start"] = round(float(w["start"]) + shift, 4)
            w["end"] = round(float(w["end"]) + shift, 4)
        if i < len(scenes) - 1:
            shift += pauses[i]
        sc["end"] = round(float(sc["end"]) + shift, 4)
        sc["duration"] = round(sc["end"] - sc["start"], 4)
    print(f"[audio_mastering] Jeda antar adegan disisipkan: total {sum(pauses):.2f}s")
    return files


# ---------- v6: penjaga konsistensi lokasi (cerita <-> latar) ----------
# latar "spesifik" hanya boleh dipakai bila narasi (adegan itu atau adegan sebelumnya yang masih satu tempat) menyebut tempat tsb.
LOCATION_KEYWORDS = {
    "classroom": r"kelas|sekolah|guru|dosen|murid|siswa|ujian|pelajaran|materi",
    "campus": r"kampus|kuliah|dosen|mahasiswa|skripsi",
    "parking_lot": r"parkir|parkiran|juru parkir",
    "mall": r"\bmal\b|mall|eskalator",
    "bathroom": r"kamar mandi|toilet|wc|mandi|shower|wastafel|keramas",
    "angkot_inside": r"angkot|kernet|sopir|supir|kiri bang",
    "hospital_clinic": r"rumah sakit|klinik|dokter|suster|obat|puskesmas",
    "bank_atm": r"bank|atm|teller|rekening|saldo|transfer",
    "gym_room": r"gym|nge-gym|angkat beban|treadmill|latihan",
    "barbershop": r"cukur|barber|potong rambut",
    "bengkel_motor": r"bengkel|montir|servis motor|oli|ban bocor",
    "spotlight_stage": r"panggung|pidato|presentasi|sorotan|spotlight",
    "teras_kos": r"kos|teras|ibu kos|kosan",
    "minimarket": r"minimarket|alfamart|indomaret|kasir",
    "warung_kelontong": r"warung|kelontong|ibu warung",
}
# latar pengganti yang masih satu "dunia" dengan latar asal
HOME_FALLBACK = {"cafe_room": "cafe_room", "restaurant_room": "restaurant_room"}


def enforce_location_consistency(scenes: list) -> list:
    """Jika latar spesifik tidak didukung narasi, kembalikan ke latar adegan sebelumnya (atau latar adegan pertama).
    Mengembalikan daftar perbaikan untuk log, dan menandai scene['_location_fix']."""
    fixes = []
    if not scenes:
        return fixes
    home = scenes[0].get("backdrop_theme") or "day_city"
    # Celah lama: adegan 1 tidak pernah dicek. Jika latar spesifik adegan 1 tidak disebut narasi 2 adegan pertama,
    # pakai latar netral yang paling sering muncul sebagai dasar.
    pat0 = LOCATION_KEYWORDS.get(home)
    head = " ".join(str(x.get("narration") or "") for x in scenes[:2]).lower()
    if pat0 and not re.search(pat0, head):
        neutral = [x.get("backdrop_theme") for x in scenes if x.get("backdrop_theme") and x.get("backdrop_theme") not in LOCATION_KEYWORDS]
        base = max(set(neutral), key=neutral.count) if neutral else "day_city"
        fixes.append((0, home, base, str(scenes[0].get("narration") or "")[:50]))
        scenes[0]["backdrop_theme"] = base
        scenes[0]["_location_fix"] = f"{home}->{base}"
        home = base
    prev = home
    for i, sc in enumerate(scenes):
        th = sc.get("backdrop_theme") or prev
        pat = LOCATION_KEYWORDS.get(th)
        text = str(sc.get("narration") or "").lower()
        if pat and i > 0 and th != prev and not re.search(pat, text):
            fixes.append((i, th, prev, str(sc.get("narration") or "")[:50]))
            sc["backdrop_theme"] = prev
            sc["_location_fix"] = f"{th}->{prev}"
            th = prev
        prev = th
    # bg_style "night_bedroom" hanya boleh untuk adegan berlatar kamar tidur
    for i, sc in enumerate(scenes):
        if str(sc.get("bg_style") or "") == "night_bedroom" and sc.get("backdrop_theme") != "bedroom":
            sc["bg_style"] = "pastel_lavender"
            print(f"[audio_mastering] adegan {i + 1}: bg_style night_bedroom bukan di kamar tidur, diganti pastel_lavender.")
    for i, old, new, nar in fixes:
        print(f"[audio_mastering] KONSISTENSI LOKASI adegan {i + 1}: latar '{old}' tidak disebut narasi ({nar!r}), dikembalikan ke '{new}'.")
    return fixes


def write_audio_provenance(path: Path, *, voice_id: str, requested_model: str, used_model: str, text: str,
                           mp3: Path, duration: float, n_words: int) -> None:
    """Bukti bahwa suara berasal dari ElevenLabs (tanpa menyimpan API key)."""
    import hashlib
    info = {
        "provider": "elevenlabs",
        "voice_id": voice_id,
        "requested_model": requested_model,
        "used_model": used_model,
        "model_switched": requested_model != used_model,
        "chars": len(text),
        "text_sha256": hashlib.sha256(text.encode("utf-8")).hexdigest()[:16],
        "mp3_bytes": mp3.stat().st_size if mp3.exists() else 0,
        "mp3_sha256": hashlib.sha256(mp3.read_bytes()).hexdigest()[:16] if mp3.exists() else "",
        "duration_sec": round(duration, 3),
        "alignment_words_from_api": n_words,
        "timing_source": "elevenlabs_alignment" if n_words else "ESTIMATED(fallback_word_timestamps)",
    }
    path.write_text(json.dumps(info, ensure_ascii=False, indent=2), encoding="utf-8")
    print("[audio_mastering] PROVENANCE: " + json.dumps(info, ensure_ascii=False))
    if info["model_switched"]:
        print(f"[audio_mastering] PERINGATAN: model diminta '{requested_model}' tetapi yang dipakai '{used_model}'.")
        if os.getenv("STRICT_MODEL", "").strip() in ("1", "true", "yes"):
            raise RuntimeError("STRICT_MODEL aktif: model ElevenLabs tidak sesuai yang diminta.")
    if not n_words:
        print("[audio_mastering] PERINGATAN: timestamp kata TIDAK dari ElevenLabs (model v3 / fallback); sinkron subtitle/visual hanya perkiraan.")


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
    enforce_location_consistency(scenes)

    full_paragraph = " ".join((sc.get("voice_text") or sc["narration"]) for sc in scenes)
    if len(full_paragraph) > max_chars:
        raise ValueError(
            f"Pengaman kuota aktif: total {len(full_paragraph)} karakter melebihi batas {max_chars}."
        )

    output_audio = Path(args.output_audio)
    output_timeline = Path(args.output_timeline)

    with tempfile.TemporaryDirectory() as tmpdir:
        tmp_path = Path(tmpdir)
        raw_voice_mp3 = tmp_path / "paragraph_raw.mp3"

        raw_duration, all_words, used_model = synthesize_paragraph_elevenlabs(
            full_text=full_paragraph,
            voice_id=voice_id,
            api_key=api_key,
            model_id=model_id,
            out_mp3=raw_voice_mp3,
        )

        write_audio_provenance(output_audio.parent / "audio_provenance.json", voice_id=voice_id, requested_model=model_id,
                               used_model=used_model, text=full_paragraph, mp3=raw_voice_mp3, duration=raw_duration, n_words=len(all_words))
        assign_continuous_timestamps(scenes, all_words, raw_duration)

        tail_file = tmp_path / "tail_silence.mp3"
        build_silence_mp3(TAIL_SILENCE_SEC, tail_file)

        voice_parts = insert_scene_pauses(scenes, raw_voice_mp3, tmp_path)
        if voice_parts and voice_parts[0].suffix == ".wav":
            tail_file = tmp_path / "tail_silence.wav"
            _make_wav_silence(TAIL_SILENCE_SEC, tail_file)
        total_duration = concat_and_master_audio(voice_parts + [tail_file], output_audio)
        scenes[-1]["end"] = round(total_duration, 4)
        scenes[-1]["duration"] = round(total_duration - scenes[-1]["start"], 4)

    output_timeline.parent.mkdir(parents=True, exist_ok=True)
    output_timeline.write_text(
        json.dumps(scenes, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    print(
        f"[audio_mastering] Selesai (pure ElevenLabs)! Voice ID: {voice_id} | Model: {used_model} | "
        f"Durasi total: {total_duration:.2f}s ({len(scenes)} adegan)."
    )


if __name__ == "__main__":
    main()
