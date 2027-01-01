#!/usr/bin/env python3
"""Tes mandiri pipeline (dijalankan di job "Validate Render Pipeline" sebelum render berat).
Tidak memakai jaringan dan tidak memanggil ElevenLabs. Kode keluar 1 jika ada tes gagal."""
import json
import os
import re
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import audio_mastering as am  # noqa: E402
import workflow_utils as wu  # noqa: E402
import patch_tall_tale as pt  # noqa: E402

FAILED = []


def check(name, cond, detail=""):
    print(("  [LULUS] " if cond else "  [GAGAL] ") + name + (f" :: {detail}" if detail and not cond else ""))
    if not cond:
        FAILED.append(name)


def raises(fn, exc=Exception):
    try:
        fn()
    except exc:
        return True
    except Exception:
        return False
    return False


def test_repair_json():
    print("repair_truncated_json")
    cases = {
        "terpotong di tengah string": '{"title":"Halo","scenes":[{"narration":"Gue cuma ng',
        "terpotong setelah koma": '{"scenes":[{"narration":"a"},{"narration":"b"},',
        "terpotong setelah titik dua": '{"scenes":[{"narration":"a","mood":',
        "escape menggantung": '{"scenes":[{"narration":"kata \\',
        "tanda kutip ter-escape": '{"scenes":[{"narration":"dia bilang \\"ya\\" lalu',
        "kurung dalam string": '{"scenes":[{"narration":"ini ] dan } dalam string"},{"narration":"x',
    }
    for name, raw in cases.items():
        data, ok = wu.repair_truncated_json(raw)
        check(name, ok and isinstance(data, dict) and isinstance(data.get("scenes"), list), repr(data))
    d, ok = wu.repair_truncated_json('{"a":1}}')
    check("penutup berlebih ditolak/aman", (not ok) or d == {"a": 1})
    d, ok = wu.repair_truncated_json('{"a":[1,2}')
    check("penutup tidak cocok ditolak", not ok)


def test_zip():
    print("safe_extract_zip")
    with tempfile.TemporaryDirectory() as td:
        td = Path(td)
        good = td / "good.zip"
        with zipfile.ZipFile(good, "w") as z:
            z.writestr("skill/SKILL.md", "# ok")
        check("ZIP normal diekstrak", wu.safe_extract_zip(str(good), str(td / "o1")) == 1)
        for label, member in (("path traversal ..", "../evil.txt"), ("path absolut", "/etc/evil.txt"), ("traversal bersarang", "a/../../evil.txt")):
            z_path = td / "bad.zip"
            with zipfile.ZipFile(z_path, "w") as z:
                z.writestr(member, "x")
            check(f"ZIP ditolak: {label}", raises(lambda: wu.safe_extract_zip(str(z_path), str(td / "o2")), ValueError))
        sym = td / "sym.zip"
        with zipfile.ZipFile(sym, "w") as z:
            info = zipfile.ZipInfo("link")
            info.external_attr = (0o120777 << 16)
            z.writestr(info, "/etc/passwd")
        check("ZIP ditolak: symlink", raises(lambda: wu.safe_extract_zip(str(sym), str(td / "o3")), ValueError))
        check("tidak ada berkas bocor keluar", not (td / "evil.txt").exists() and not Path("/etc/evil.txt").exists())


def test_urls():
    print("validasi URL")
    check("URL https Gemini valid", wu.gemini_generate_url("gemini-2.5-flash").startswith("https://generativelanguage.googleapis.com/"))
    check("URL berformat Markdown ditolak", raises(lambda: wu.validate_https_url("[https://a.com](https://a.com)"), ValueError))
    check("URL http ditolak", raises(lambda: wu.validate_https_url("http://a.com/x"), ValueError))
    check("host di luar daftar ditolak", raises(lambda: wu.validate_https_url("https://evil.example/x", {"generativelanguage.googleapis.com"}), ValueError))
    check("nama model berbahaya ditolak", raises(lambda: wu.gemini_generate_url("x/../../y"), ValueError))
    src = (HERE / "workflow_utils.py").read_text(encoding="utf-8")
    check("tidak ada URL Markdown tersisa di workflow_utils.py", not re.search(r"\]\(https?://", src))


def test_story_rules():
    print("aturan cerita")
    check("stage TWIST valid", "TWIST" in am.VALID_STAGES)
    base = {"narration": "x", "backdrop_theme": "cafe_room"}
    sc = [dict(base, narration="Gue duduk di kafe."), dict(base, narration="Bimo pesan steak."),
          dict(base, narration="Mampus.", backdrop_theme="classroom"), dict(base, narration="Gue pingsan.", backdrop_theme="bathroom")]
    am.enforce_location_consistency(sc)
    check("latar kelas/kamar mandi tak berdasar dikembalikan ke kafe", all(s["backdrop_theme"] == "cafe_room" for s in sc), [s["backdrop_theme"] for s in sc])
    sc2 = [dict(base, narration="Gue di kafe."), dict(base, narration="Bimo ke kamar mandi.", backdrop_theme="bathroom")]
    am.enforce_location_consistency(sc2)
    check("latar yang disebut narasi dipertahankan", sc2[1]["backdrop_theme"] == "bathroom")
    p = am.clean_panel({"type": "struk", "items": [{"name": "Kopi", "price": "28.000"}], "total": "28.000"})
    check("panel struk valid", p.get("type") == "struk" and len(p["items"]) == 1)
    sc3 = [dict(base, narration="Gue di kafe.", bg_style="night_bedroom"), dict(base, narration="Lanjut.", backdrop_theme="bedroom", bg_style="night_bedroom")]
    am.enforce_location_consistency(sc3)
    check("night_bedroom hanya di kamar tidur", sc3[0]["bg_style"] != "night_bedroom" and sc3[1]["bg_style"] == "night_bedroom", [x["bg_style"] for x in sc3])
    check("panel tak dikenal dibuang", am.clean_panel({"type": "aneh"}) == {})


def run(cmd, **kw):
    return subprocess.run(cmd, capture_output=True, text=True, **kw)


def mean_db(path):
    r = run(["ffmpeg", "-i", str(path), "-af", "volumedetect", "-f", "null", "-"])
    m = re.search(r"mean_volume:\s*([-\d.]+)", r.stderr)
    return float(m.group(1)) if m else -99.0


def test_audio_chain():
    print("rantai audio lossless (mix.py -> sfx_mixer -> ensure-voice-mix)")
    if run(["ffmpeg", "-version"]).returncode != 0:
        check("ffmpeg tersedia", False)
        return
    with tempfile.TemporaryDirectory() as td:
        proj = Path(td)
        (proj / "tools").mkdir()
        (proj / "tools" / "mix.py").write_text("# placeholder\n")
        wu.lock_elevenlabs_in_mix_py(proj)
        # vokal uji: nada dengan jeda senyap 1,2 dtk di tengah
        r = run(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", "sine=frequency=220:duration=2", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=mono:d=1.2",
                 "-f", "lavfi", "-i", "sine=frequency=330:duration=2", "-filter_complex", "[0:a][1:a][2:a]concat=n=3:v=0:a=1[o]", "-map", "[o]", "-ar", "44100",
                 str(proj / "elevenlabs_voice.mp3")])
        check("vokal uji dibuat", r.returncode == 0, r.stderr[-200:])
        timeline = [
            {"index": 0, "start": 0.0, "end": 2.0, "stage": "HOOK", "narration": "Satu", "sfx_cue": "pop", "words": [{"word": "Satu", "start": 0.1, "end": 0.5}]},
            {"index": 1, "start": 3.2, "end": 5.2, "stage": "KLIMAKS", "narration": "Dua ratus ribu", "sfx_cue": "boom", "words": [{"word": "ratus", "start": 3.6, "end": 4.0}]},
        ]
        (proj / "scenes_timeline.json").write_text(json.dumps(timeline))
        env = dict(os.environ)
        r = run([sys.executable, str(proj / "tools" / "mix.py"), str(proj)], env=env)
        check("mix.py menulis audio_mix.wav (tanpa mp3)", r.returncode == 0 and (proj / "audio_mix.wav").exists() and not (proj / "audio_mix.mp3").exists(), r.stderr[-300:] + r.stdout[-200:])
        r = run([sys.executable, str(HERE / "sfx_mixer.py"), str(proj)], env=env, timeout=240)
        check("sfx_mixer.py berjalan", r.returncode == 0, (r.stderr + r.stdout)[-400:])
        wav = proj / "audio_mix.wav"
        check("hasil akhir tetap audio_mix.wav (lossless)", wav.exists() and wav.stat().st_size > 100000)
        # jeda 2.0-3.2 dtk tidak boleh senyap total: BGM harus terdengar
        r = run(["ffmpeg", "-i", str(wav), "-ss", "2.1", "-t", "1.0", "-af", "volumedetect", "-f", "null", "-"])
        m = re.search(r"mean_volume:\s*([-\d.]+)", r.stderr)
        gap_db = float(m.group(1)) if m else -99.0
        check("jeda tidak senyap total (BGM terdengar)", gap_db > -60.0, f"{gap_db} dB")
        before_ensure_db = mean_db(wav)
        wu.ensure_voice_mix(str(proj))
        after_ensure_db = mean_db(wav)
        check("ensure-voice-mix tidak menimpa campuran BGM/SFX", abs(after_ensure_db - before_ensure_db) < 0.5,
              f"sebelum={before_ensure_db} dB, sesudah={after_ensure_db} dB")
        r = run(["ffmpeg", "-i", str(wav), "-ss", "2.1", "-t", "1.0", "-af", "volumedetect", "-f", "null", "-"])
        m = re.search(r"mean_volume:\s*([-\d.]+)", r.stderr)
        check("BGM masih ada setelah ensure-voice-mix", m is not None and float(m.group(1)) > -60.0, r.stderr[-200:])



def test_renderer_entrypoint():
    print("native 2.5D renderer entrypoint")
    with tempfile.TemporaryDirectory() as td:
        root = Path(td)
        proj = root / "project"
        (proj / "src").mkdir(parents=True)
        original = "/* native Tall Tale 2.5D entrypoint */\\n"
        (proj / "src" / "main.js").write_text(original, encoding="utf-8")
        legacy = root / "chibi_main.js"
        legacy.write_text("/* legacy flat 2D renderer */\\n", encoding="utf-8")
        pt.install_chibi_main(proj, legacy)
        check("legacy chibi_main.js tidak menimpa entrypoint native", (proj / "src" / "main.js").read_text(encoding="utf-8") == original)
        pt.write_director_note(proj)
        note = (proj / "VISUAL_DIRECTOR_NOTE.md").read_text(encoding="utf-8")
        check("director note mengunci target 2.5D Hybrid", "2.5D HYBRID" in note and "Three.js" in note)
        check("director note melarang Canvas 2D penuh", "bukan Canvas 2D penuh" in note)
        workflow_source = (HERE / "workflow_utils.py").read_text(encoding="utf-8")
        check("prompt generator memakai Three.js + RiggedToon", "Three.js" in workflow_source and "RiggedToon" in workflow_source)
        check("prompt generator tidak memakai spesifikasi kartun Canvas lama", "drawChibiCharacter" not in workflow_source and "CARTOON_ENGINE_SPEC" not in workflow_source)


def test_2_5d_installer():
    print("2.5D skill installer integration")
    with tempfile.TemporaryDirectory() as td:
        root = Path(td)
        skill = root / "skill"
        core = skill / "src" / "core"
        core.mkdir(parents=True)
        toon = """const INK = '#111111';
export class Toon {
  set() { return this; }
}
function drawLegs() {
  leg(bx - 42, -1); leg(bx + 42, 1);
}
function drawArms() {
    g.strokeStyle = INK; g.lineWidth = 14;
    g.beginPath(); g.moveTo(sx, sy); g.quadraticCurveTo(ex, ey, hx, hy); g.stroke();
    if (hold) { g.save(); hold(g, hx, hy, side * (a + e) * R2D, side); g.restore(); }
    g.fillStyle = INK; g.beginPath(); g.ellipse(hx, hy, 15, 17, 0, 0, Math.PI * 2); g.fill();
}
"""
        shots = """import { Toon, PROPS } from './core/toon.js';
const person = (k, opts) => new Toon(k, opts);
"""
        (core / "toon.js").write_text(toon, encoding="utf-8")
        (skill / "src" / "shots.js").write_text(shots, encoding="utf-8")
        env = dict(os.environ, SKILL_DIR=str(skill))
        patcher = HERE / "apply_2_5d_redesign.py"
        first = run([sys.executable, str(patcher)], env=env)
        check("patcher memasang rig pada layout ZIP", first.returncode == 0, (first.stderr + first.stdout)[-600:])
        patched_toon = (core / "toon.js").read_text(encoding="utf-8")
        patched_shots = (skill / "src" / "shots.js").read_text(encoding="utf-8")
        check("toon.js berisi RiggedToon", "export class RiggedToon extends Toon" in patched_toon)
        check("factory shots.js memakai RiggedToon", "new RiggedToon(" in patched_shots and "new Toon(" not in patched_shots)
        check("rig 3D memakai cylinder + shadow", "CylinderGeometry" in patched_toon and "castShadow=true" in patched_toon)
        second = run([sys.executable, str(patcher)], env=env)
        final_toon = (core / "toon.js").read_text(encoding="utf-8")
        check("patcher idempotent (jalan dua kali)", second.returncode == 0 and final_toon.count("export class RiggedToon") == 1,
              (second.stderr + second.stdout)[-400:])

def test_animal_hero():
    print("hero animal (hewan bergerak)")
    check("alias Indonesia -> kunci", am.clean_animal("Kepiting") == "crab" and am.clean_animal("burung hantu") == "owl" and am.clean_animal("ikan buntal") == "puffer")
    check("nama Inggris & spasi", am.clean_animal("Giraffe") == "giraffe" and am.clean_animal("jelly fish") == "jellyfish")
    check("hewan tak dikenal ditolak", am.clean_animal("naga") == "" and am.clean_animal(None) == "")
    check("semua ANIMALS unik", len(set(am.ANIMALS)) == len(am.ANIMALS) and len(am.ANIMALS) >= 50, str(len(am.ANIMALS)))
    kit = (HERE / "cartoon_kit.js").read_text(encoding="utf-8")
    miss = [a for a in am.ANIMALS if f"{a}:" not in kit and f"reg.{a}=" not in kit]
    check("tiap hewan ada di cartoon_kit.js", not miss, str(miss))
    sc = {"narration": "Kepiting itu unik.", "shot": "visual", "hero": [{"animal": "kepiting", "caption": "kepiting", "badge": "\U0001FA78", "badge_hue": 220}]}
    raw = {"scenes": [sc]}
    try:
        norm = am.normalize_scene_metadata(raw["scenes"]) if hasattr(am, "normalize_scene_metadata") else None
    except Exception as exc:
        norm = None
        check("normalize_scene_metadata jalan", False, repr(exc))
    if norm:
        h = (norm[0].get("hero") or [{}])[0]
        check("hero animal lolos normalisasi", h.get("animal") == "crab", str(h))
        check("badge tetap ada di hero animal", bool(h.get("badge_hex")), str(h))


def main():
    for t in (test_repair_json, test_zip, test_urls, test_story_rules, test_audio_chain, test_animal_hero, test_renderer_entrypoint, test_2_5d_installer):
        try:
            t()
        except Exception as exc:  # tes tidak boleh crash tanpa laporan
            check(f"{t.__name__} tidak error", False, repr(exc))
    print("=" * 50)
    if FAILED:
        print(f"{len(FAILED)} tes GAGAL:")
        for f in FAILED:
            print("  -", f)
        sys.exit(1)
    print("Semua tes mandiri lulus.")


if __name__ == "__main__":
    main()
