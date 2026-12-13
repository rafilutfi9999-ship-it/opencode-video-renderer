#!/usr/bin/env python3
# scripts/audio_mastering.py
# Membaca /tmp/clean_script.json -> validasi ketat JSON storyboard ->
# normalisasi fonetik Indonesia untuk ElevenLabs (subtitle tetap teks asli) ->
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

VALID_BG_ACCENTS = {
    "none",
    "window",
    "clock",
    "spotlight",
    "party_flags",
}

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
VALID_DIAGRAM_TYPES = {
    "auto",
    "none",
    "cross_section",
    "comparison_bars",
    "ecg",
    "split_vs",
    "flow_nodes",
    "bullseye",
    "countdown",
    "reveal",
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

# Kamus pelafalan fonetik bahasa Indonesia bertanda hubung agar dibaca dalam 1 tarikan napas
PHONETIC_CASELESS = {
    "qris": "kris",
    "atm": "a-te-em",
    "ktp": "ka-te-pe",
    "stnk": "es-te-en-ka",
    "bpkb": "be-pe-ka-be",
    "npwp": "en-pe-we-pe",
    "skck": "es-ka-ce-ka",
    "bpjs": "be-pe-je-es",
    "cod": "ce-o-de",
    "otp": "o-te-pe",
    "cctv": "se-se-ti-vi",
    "wifi": "wai-fai",
    "gps": "ge-pe-es",
    "umkm": "u-em-ka-em",
    "thr": "te-ha-er",
    "pns": "pe-en-es",
    "asn": "a-es-en",
    "hrd": "ha-er-de",
    "ceo": "si-i-o",
    "smp": "es-em-pe",
    "sma": "es-em-a",
    "smk": "es-em-ka",
    "mck": "em-ce-ka",
    "pdkt": "pe-de-ka-te",
    "afk": "a-ef-ka",
    "npc": "en-pe-se",
    "pov": "pe-o-ve",
    "spbu": "es-pe-be-u",
    "rsud": "er-es-u-de",
    "ugd": "u-ge-de",
    "igd": "i-ge-de",
    "pln": "pe-el-en",
    "pdam": "pe-de-a-em",
    "spg": "es-pe-ge",
    "vip": "vi-ai-pi",
    "vvip": "vi-vi-ai-pi",
    "kost": "kos",
    "mbanking": "em-bengking",
    "ewallet": "i-wolet",
    "ektp": "i-ka-te-pe",
    "etoll": "i-tol",
    "2d": "dua-de",
    "3d": "tiga-de",
    "4g": "for-ji",
    "5g": "faif-ji",
    "s1": "es-satu",
    "s2": "es-dua",
    "d3": "de-tiga",
    "chronostasis": "kronostasis",
    "saccadic": "sakadik",
    "autopilot": "otopilot",
    "overthinking": "overtingking",
    "freeze": "friz",
    "scroll": "skrol",
    "scrolling": "skroling",
    "gadget": "gejet",
    "smartphone": "smartfon",
    "deadline": "dedlain",
    "mindset": "mainset",
    "burnout": "bernaut",
    "dopamine": "dopamin",
    "cortisol": "kortisol",
    "amygdala": "amigdala",
    "placebo": "plasebo",
    "shorts": "syorts",
}

# Singkatan 2-3 huruf yang hanya diubah jika ditulis huruf kapital (mencegah bentrok kata biasa)
PHONETIC_UPPER_ONLY = {
    "HP": "ha-pe",
    "QR": "kyu-ar",
    "AC": "a-se",
    "TV": "ti-vi",
    "WC": "we-se",
    "SIM": "sim",
    "PIN": "pin",
    "KK": "ka-ka",
    "RT": "er-te",
    "RW": "er-we",
    "SD": "es-de",
    "DP": "de-pe",
    "TF": "transfer",
    "CS": "ce-es",
    "OB": "o-be",
    "CV": "se-ve",
    "WA": "we-a",
    "IG": "i-ge",
    "FB": "ef-be",
    "YT": "yu-tub",
    "DM": "de-em",
    "VC": "vi-si",
    "GG": "ge-ge",
    "AI": "e-ai",
    "UI": "yu-ai",
    "UX": "yu-eks",
    "IT": "ai-ti",
    "PR": "pe-er",
    "Rp": "rupiah",
    "RP": "rupiah",
}

_SATUAN_DASAR = [
    "",
    "satu",
    "dua",
    "tiga",
    "empat",
    "lima",
    "enam",
    "tujuh",
    "delapan",
    "sembilan",
    "sepuluh",
    "sebelas",
]


def _terbilang_int(n: int) -> str:
    if n < 0:
        return "minus " + _terbilang_int(-n)
    if n == 0:
        return "nol"
    if n < 12:
        return _SATUAN_DASAR[n]
    if n < 20:
        return f"{_SATUAN_DASAR[n - 10]} belas"
    if n < 100:
        puluh, sisa = divmod(n, 10)
        return f"{_SATUAN_DASAR[puluh]} puluh" + (f" {_terbilang_int(sisa)}" if sisa else "")
    if n < 200:
        sisa = n - 100
        return "seratus" + (f" {_terbilang_int(sisa)}" if sisa else "")
    if n < 1000:
        ratus, sisa = divmod(n, 100)
        return f"{_SATUAN_DASAR[ratus]} ratus" + (f" {_terbilang_int(sisa)}" if sisa else "")
    if n < 2000:
        sisa = n - 1000
        return "seribu" + (f" {_terbilang_int(sisa)}" if sisa else "")
    if n < 1_000_000:
        ribu, sisa = divmod(n, 1000)
        return f"{_terbilang_int(ribu)} ribu" + (f" {_terbilang_int(sisa)}" if sisa else "")
    if n < 1_000_000_000:
        juta, sisa = divmod(n, 1_000_000)
        return f"{_terbilang_int(juta)} juta" + (f" {_terbilang_int(sisa)}" if sisa else "")
    if n < 1_000_000_000_000:
        miliar, sisa = divmod(n, 1_000_000_000)
        return f"{_terbilang_int(miliar)} miliar" + (f" {_terbilang_int(sisa)}" if sisa else "")
    triliun, sisa = divmod(n, 1_000_000_000_000)
    return f"{_terbilang_int(triliun)} triliun" + (f" {_terbilang_int(sisa)}" if sisa else "")


def _angka_atau_desimal_ke_kata(num_str: str) -> str:
    clean = num_str.strip()
    if re.fullmatch(r"\d{1,3}(?:\.\d{3})+", clean):
        return _terbilang_int(int(clean.replace(".", "")))

    if re.fullmatch(r"\d{1,3}(?:,\d{3})+", clean):
        return _terbilang_int(int(clean.replace(",", "")))

    if re.fullmatch(r"\d+[.,]\d+", clean):
        bulat, pecah = re.split(r"[.,]", clean, maxsplit=1)
        digit_pecah = " ".join(_SATUAN_DASAR[int(d)] if d != "0" else "nol" for d in pecah)
        return f"{_terbilang_int(int(bulat))} koma {digit_pecah}"

    digits_only = re.sub(r"\D", "", clean)
    if not digits_only:
        return clean

    if len(digits_only) > 12 or (len(digits_only) > 1 and digits_only.startswith("0")):
        return " ".join(_SATUAN_DASAR[int(d)] if d != "0" else "nol" for d in digits_only)

    return _terbilang_int(int(digits_only))


def to_phonetic_indonesia(text: str) -> str:
    """Mengubah singkatan & angka Indonesia menjadi teks fonetik untuk sintesis suara ElevenLabs."""
    s = str(text or "")

    # 1. Bentuk gabungan tanda hubung umum & slang Indonesia
    s = re.sub(r"\bm-?banking\b", "em-bengking", s, flags=re.IGNORECASE)
    s = re.sub(r"\be-?wallet\b", "i-wolet", s, flags=re.IGNORECASE)
    s = re.sub(r"\be-?ktp\b", "i-ka-te-pe", s, flags=re.IGNORECASE)
    s = re.sub(r"\be-?toll\b", "i-tol", s, flags=re.IGNORECASE)
    s = re.sub(r"\bnge-?freeze\b", "ngefriz", s, flags=re.IGNORECASE)
    s = re.sub(r"\bdeja\s*vu\b", "deja fu", s, flags=re.IGNORECASE)
    s = re.sub(r"\b24/7\b", "dua puluh empat jam", s)

    # 2. Nominal Rupiah dengan singkatan (Rp 50rb, Rp50k, Rp 2,5jt)
    def _repl_rp_short(m: re.Match) -> str:
        num_part = _angka_atau_desimal_ke_kata(m.group(1))
        unit_raw = m.group(2).lower()
        unit_word = "juta" if unit_raw.startswith("j") else "ribu"
        return f"{num_part} {unit_word} rupiah"

    s = re.sub(
        r"\b(?:rp\.?|idr)\s*(\d+(?:[.,]\d+)?)\s*(rb|ribu|k|jt|juta)\b",
        _repl_rp_short,
        s,
        flags=re.IGNORECASE,
    )

    # 3. Nominal Rupiah standar (Rp 50.000, Rp15000, Rp 1.500.000,-)
    def _repl_rp_full(m: re.Match) -> str:
        num_part = _angka_atau_desimal_ke_kata(m.group(1))
        return f"{num_part} rupiah"

    s = re.sub(
        r"\b(?:rp\.?|idr)\s*(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?)(?:,-)?",
        _repl_rp_full,
        s,
        flags=re.IGNORECASE,
    )

    # 4. Singkatan angka tanpa Rp (50rb, 50k, 2,5jt)
    def _repl_num_short(m: re.Match) -> str:
        num_part = _angka_atau_desimal_ke_kata(m.group(1))
        unit_raw = m.group(2).lower()
        unit_word = "juta" if unit_raw.startswith("j") else "ribu"
        return f"{num_part} {unit_word}"

    s = re.sub(
        r"\b(\d+(?:[.,]\d+)?)\s*(rb|k|jt)\b",
        _repl_num_short,
        s,
        flags=re.IGNORECASE,
    )

    # 5. Format jam (jam 17.00, pukul 08.30, 14:30)
    def _repl_jam(m: re.Match) -> str:
        prefix = m.group(1) or ""
        jam = int(m.group(2))
        menit = int(m.group(3))
        jam_kata = _terbilang_int(jam)
        if menit == 0:
            return f"{prefix}{jam_kata}".strip()
        menit_kata = f"nol {_terbilang_int(menit)}" if menit < 10 else _terbilang_int(menit)
        return f"{prefix}{jam_kata} {menit_kata}".strip()

    s = re.sub(
        r"\b((?:jam|pukul)\s+)(\d{1,2})[.:](\d{2})\b",
        _repl_jam,
        s,
        flags=re.IGNORECASE,
    )
    s = re.sub(
        r"\b(\d{1,2}):(\d{2})\b",
        lambda m: _repl_jam(re.match(r"()(\d{1,2}):(\d{2})", m.group(0))),
        s,
    )

    # 6. Persentase (50%, 12,5%)
    s = re.sub(
        r"(\d+(?:[.,]\d+)?)\s*%",
        lambda m: f"{_angka_atau_desimal_ke_kata(m.group(1))} persen",
        s,
    )

    # 7. Satuan umum setelah angka (km, kg, cm, mm, ml)
    unit_map = {
        "km": "kilometer",
        "kg": "kilogram",
        "cm": "sentimeter",
        "mm": "milimeter",
        "ml": "mililiter",
    }
    s = re.sub(
        r"\b(\d+(?:[.,]\d+)?)\s*(km|kg|cm|mm|ml)\b",
        lambda m: f"{_angka_atau_desimal_ke_kata(m.group(1))} {unit_map[m.group(2).lower()]}",
        s,
        flags=re.IGNORECASE,
    )

    # 8. Singkatan kamus fonetik
    def _repl_token(m: re.Match) -> str:
        tok = m.group(0)
        low = tok.lower()
        if low in PHONETIC_CASELESS:
            return PHONETIC_CASELESS[low]
        if tok in PHONETIC_UPPER_ONLY:
            return PHONETIC_UPPER_ONLY[tok]
        return tok

    s = re.sub(r"\b[A-Za-z0-9]+\b", _repl_token, s)

    # 9. Sisa angka biasa (10.000, 2,5, 3, 2026)
    s = re.sub(
        r"\b\d{1,3}(?:[.,]\d{3})+\b|\b\d+(?:[.,]\d+)?\b",
        lambda m: _angka_atau_desimal_ke_kata(m.group(0)),
        s,
    )

    return re.sub(r"\s+", " ", s).strip()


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
    for eng_word, id_word in PROP_TEXT_TRANSLATIONS.items():
        if eng_word in text:
            text = id_word
            break
    return text[:14].strip()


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
                narration = re.sub(r"\s+", " ", val).strip()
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

        prop_text = normalize_prop_text(prop_type, sc.get("prop_text"))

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

        tts_narration = to_phonetic_indonesia(narration)

        normalized.append(
            {
                "index": len(normalized),
                "stage": stage,
                "is_stage_change": is_stage_change,
                "narration": narration,
                "tts_narration": tts_narration,
                "bottom_headline": bottom_headline,
                "highlight_word": highlight_word,
                "speech_bubble": speech_bubble,
                "speech_speaker": speech_speaker,
                "comic_sfx": comic_sfx,
                "visual_plan": visual_plan,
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
                "prop_text": prop_text,
                "diagram_type": diagram_type,
                "diagram_data": diagram_data,
                "top_badge": "",
                "step_badge": "",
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


def map_display_words_to_spoken_timings(
    display_text: str,
    spoken_words: list[dict],
    fallback_start: float,
    fallback_end: float,
) -> list[dict]:
    """Memetakan timestamp akurat hasil TTS fonetik kembali ke teks asli untuk subtitle."""
    display_tokens = [t for t in str(display_text or "").strip().split() if t]
    if not display_tokens:
        return []
    if not spoken_words:
        return fallback_word_timestamps(
            display_text, fallback_start, max(0.15, fallback_end - fallback_start)
        )

    expanded_counts: list[int] = []
    for tok in display_tokens:
        phon = to_phonetic_indonesia(tok)
        phon_toks = [p for p in phon.split() if re.search(r"[A-Za-z0-9À-ÿ]", p)]
        expanded_counts.append(max(1, len(phon_toks)))

    total_expected = sum(expanded_counts)
    total_spoken = len(spoken_words)

    if total_expected == total_spoken:
        mapped: list[dict] = []
        cursor = 0
        for tok, span in zip(display_tokens, expanded_counts):
            seg = spoken_words[cursor : cursor + span]
            mapped.append(
                {
                    "word": tok,
                    "start": round(float(seg[0]["start"]), 4),
                    "end": round(float(seg[-1]["end"]), 4),
                }
            )
            cursor += span
        return mapped

    span_start = float(spoken_words[0]["start"])
    span_end = max(span_start + 0.15, float(spoken_words[-1]["end"]))
    weights = [max(1, len(to_phonetic_indonesia(t))) for t in display_tokens]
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
    scene_char_weights = [
        _norm_alnum_len(s.get("tts_narration") or s["narration"]) for s in scenes
    ]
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


def _call_elevenlabs_with_timestamps(
    clean_text: str,
    voice_id: str,
    api_key: str,
    model_id: str,
) -> dict:
    url = f"https://api.elevenlabs.io/v1/text-to-speech/{voice_id}/with-timestamps"

    if model_id.strip().lower() == "eleven_v3":
        voice_settings = {
            "stability": 0.50,
            "similarity_boost": 0.75,
        }
    else:
        voice_settings = {
            "stability": 0.50,
            "similarity_boost": 0.75,
            "style": 0.55,
            "use_speaker_boost": True,
        }

    payload = {
        "text": clean_text,
        "model_id": model_id,
        "voice_settings": voice_settings,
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

    try:
        body = _call_elevenlabs_with_timestamps(clean_text, voice_id, api_key, model_id)
    except urllib.error.HTTPError as e:
        err_detail = e.read().decode("utf-8", errors="replace")
        if model_id != "eleven_flash_v2_5" and e.code in (400, 422):
            print(
                f"[audio_mastering] Model {model_id} ditolak ({e.code}), beralih otomatis ke eleven_flash_v2_5..."
            )
            try:
                body = _call_elevenlabs_with_timestamps(
                    clean_text, voice_id, api_key, "eleven_flash_v2_5"
                )
            except urllib.error.HTTPError as e2:
                err_detail2 = e2.read().decode("utf-8", errors="replace")
                raise RuntimeError(f"ElevenLabs API error ({e2.code}): {err_detail2}") from e2
        else:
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

    full_tts_paragraph = " ".join(sc["tts_narration"] for sc in scenes)
    if len(full_tts_paragraph) > max_chars:
        raise ValueError(
            f"Pengaman kuota aktif: total {len(full_tts_paragraph)} karakter fonetik melebihi batas {max_chars}."
        )

    output_audio = Path(args.output_audio)
    output_timeline = Path(args.output_timeline)

    with tempfile.TemporaryDirectory() as tmpdir:
        tmp_path = Path(tmpdir)
        raw_voice_mp3 = tmp_path / "paragraph_raw.mp3"

        raw_duration, all_words = synthesize_paragraph_elevenlabs(
            full_text=full_tts_paragraph,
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

    clean_timeline = [
        {k: v for k, v in sc.items() if k != "tts_narration"}
        for sc in scenes
    ]
    output_timeline.parent.mkdir(parents=True, exist_ok=True)
    output_timeline.write_text(
        json.dumps(clean_timeline, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    print(
        f"[audio_mastering] Selesai! Voice ID: {voice_id} | Model: {model_id} | "
        f"Durasi total: {total_duration:.2f}s ({len(clean_timeline)} adegan)."
    )


if __name__ == "__main__":
    main()
