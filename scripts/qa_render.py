"""QA hasil render (bukan hanya JSON): periksa MP4 final, audio, frame tiap adegan, dan konsistensi cerita-latar.
Pakai:  python3 scripts/qa_render.py --video video_final.mp4 --timeline scenes_timeline.json [--provenance audio_provenance.json] [--out qa_report.json]
Kode keluar 1 hanya jika ada masalah KRITIS (tidak ada audio, durasi tidak cocok, frame kosong, bukti ElevenLabs hilang)."""
import argparse, json, re, subprocess, sys, os
from pathlib import Path

CRIT, WARN = [], []


def run(cmd, **kw):
    return subprocess.run(cmd, capture_output=True, text=True, **kw)


def probe(video):
    r = run(["ffprobe", "-v", "error", "-show_entries", "format=duration:stream=codec_type,width,height", "-of", "json", video])
    j = json.loads(r.stdout or "{}")
    dur = float(j.get("format", {}).get("duration", 0))
    st = j.get("streams", [])
    v = next((s for s in st if s.get("codec_type") == "video"), None)
    a = next((s for s in st if s.get("codec_type") == "audio"), None)
    return dur, v, a


def loudness(video):
    r = run(["ffmpeg", "-nostats", "-i", video, "-af", "ebur128=peak=true", "-f", "null", "-"])
    t = r.stderr
    i = re.findall(r"I:\s+(-?[\d.]+) LUFS", t)
    pk = re.findall(r"Peak:\s+(-?[\d.]+) dBFS", t)
    return (float(i[-1]) if i else None), (float(pk[-1]) if pk else None)


def silences(video):
    r = run(["ffmpeg", "-nostats", "-i", video, "-af", "silencedetect=n=-45dB:d=0.4", "-f", "null", "-"])
    starts = [float(x) for x in re.findall(r"silence_start: ([\d.]+)", r.stderr)]
    ends = re.findall(r"silence_end: ([\d.]+) \| silence_duration: ([\d.]+)", r.stderr)
    return starts, [(float(a), float(b)) for a, b in ends]


def frame_stats(video, t):
    r = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{t:.3f}", "-i", video, "-frames:v", "1", "-vf", "scale=108:192,format=gray", "-f", "rawvideo", "-"], capture_output=True)
    d = r.stdout
    if len(d) < 108 * 192:
        return None
    n = len(d)
    mean = sum(d) / n
    var = sum((x - mean) ** 2 for x in d) / n
    # tepi kiri/kanan: indikasi objek terpotong -> hanya info, tidak dipakai sebagai kritis
    return mean, var ** 0.5


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--video", required=True)
    ap.add_argument("--timeline", default="")
    ap.add_argument("--provenance", default="")
    ap.add_argument("--out", default="qa_report.json")
    ap.add_argument("--sheet", default="qa_sheet.jpg")
    a = ap.parse_args()

    rep = {"video": a.video}
    dur, v, au = probe(a.video)
    rep["duration"] = round(dur, 2)
    if not v:
        CRIT.append("tidak ada stream video")
    else:
        rep["resolution"] = f"{v.get('width')}x{v.get('height')}"
        if (v.get("width"), v.get("height")) != (1080, 1920):
            WARN.append(f"resolusi {rep['resolution']} bukan 1080x1920")
    if not au:
        CRIT.append("TIDAK ADA stream audio di MP4 final")
    if dur < 10:
        CRIT.append(f"durasi terlalu pendek ({dur:.1f} dtk)")
    elif dur > 60:
        WARN.append(f"durasi {dur:.1f} dtk melebihi batas Shorts 60 dtk")

    if au:
        lufs, peak = loudness(a.video)
        rep["lufs"], rep["peak_db"] = lufs, peak
        if lufs is None:
            CRIT.append("loudness tidak terukur (audio kosong?)")
        else:
            if lufs < -24:
                CRIT.append(f"audio terlalu pelan/hampir kosong ({lufs} LUFS)")
            elif not -17 <= lufs <= -11:
                WARN.append(f"loudness {lufs} LUFS di luar target -17..-11")
        if peak is not None and peak > -0.3:
            WARN.append(f"puncak audio {peak} dBFS berisiko clipping")
        starts, ends = silences(a.video)
        rep["silences"] = [{"start": s, "dur": d} for (s, d) in zip(starts, [e[1] for e in ends])] if ends else []
        for s, d in ((float(x["start"]), float(x["dur"])) for x in rep["silences"]):
            if s < 0.3 and d > 0.6:
                WARN.append(f"audio diam {d:.1f} dtk di awal video")
            if d > 1.8 and s + d < dur - 1.5:
                WARN.append(f"jeda senyap {d:.1f} dtk di {s:.1f} dtk (terlalu panjang)")

        n_gap = len([1 for x in rep["silences"] if float(x["dur"]) >= 0.4])
        rep["silence_gaps"] = n_gap
        if n_gap >= 3:
            WARN.append(f"{n_gap} jeda senyap total (<-45 dB): BGM kemungkinan tidak terdengar di sela suara")

    # bukti ElevenLabs
    if a.provenance:
        pp = Path(a.provenance)
        if not pp.exists():
            CRIT.append("audio_provenance.json tidak ada: tidak bisa membuktikan suara dari ElevenLabs")
        else:
            pv = json.loads(pp.read_text(encoding="utf-8"))
            rep["provenance"] = pv
            if pv.get("provider") != "elevenlabs":
                CRIT.append("provider audio bukan ElevenLabs")
            if pv.get("model_switched"):
                WARN.append(f"model ElevenLabs berpindah: {pv.get('requested_model')} -> {pv.get('used_model')}")
            if not pv.get("alignment_words_from_api"):
                WARN.append("timestamp kata bukan dari ElevenLabs (perkiraan)")
            if abs(float(pv.get("duration_sec", 0)) - dur) > 6:
                WARN.append("durasi audio ElevenLabs sangat berbeda dari durasi video")

    # frame tiap adegan + konsistensi cerita
    scenes = []
    if a.timeline and Path(a.timeline).exists():
        scenes = json.loads(Path(a.timeline).read_text(encoding="utf-8"))
        if isinstance(scenes, dict):
            scenes = scenes.get("scenes", [])
    rep["scenes"] = []
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    try:
        from audio_mastering import LOCATION_KEYWORDS
    except Exception:
        LOCATION_KEYWORDS = {}
    tiles = []
    prev = None
    for i, sc in enumerate(scenes):
        st, en = float(sc.get("start", 0)), float(sc.get("end", 0))
        mid = min(max(0.3, (st + en) / 2), max(0.3, dur - 0.2))
        fs = frame_stats(a.video, mid)
        info = {"scene": i + 1, "t": round(mid, 2), "backdrop": sc.get("backdrop_theme"), "narration": str(sc.get("narration", ""))[:60]}
        if fs is None:
            CRIT.append(f"adegan {i + 1}: frame tidak bisa dibaca di {mid:.1f} dtk")
        else:
            mean, sd = fs
            info["frame_mean"], info["frame_std"] = round(mean, 1), round(sd, 1)
            if sd < 6:
                CRIT.append(f"adegan {i + 1}: frame hampir polos/kosong (std {sd:.1f}) di {mid:.1f} dtk")
        th = sc.get("backdrop_theme")
        pat = LOCATION_KEYWORDS.get(th)
        if pat and prev is not None and th != prev and not re.search(pat, str(sc.get("narration", "")).lower()):
            WARN.append(f"adegan {i + 1}: latar '{th}' tidak disebut narasi")
        prev = th
        if sc.get("words") is not None and len(sc.get("words")) == 0 and sc.get("narration"):
            WARN.append(f"adegan {i + 1}: tidak ada timestamp kata")
        rep["scenes"].append(info)
        tiles.append(mid)
    if scenes:  # kecepatan bicara (kata per menit) dari narasi + timeline
        n_words = sum(len(str(sc.get("narration", "")).split()) for sc in scenes)
        span = float(scenes[-1].get("end", 0)) - float(scenes[0].get("start", 0))
        if span > 3 and n_words:
            wpm = n_words / span * 60
            rep["wpm"] = round(wpm)
            if wpm > 200:
                WARN.append(f"bicara terlalu cepat: {wpm:.0f} kata/menit (target sekitar 140-190)")
            elif wpm < 110:
                WARN.append(f"bicara terlalu lambat: {wpm:.0f} kata/menit (target sekitar 140-190)")
        stg = [str(sc.get("stage", "")).upper() for sc in scenes]
        if stg and "KLIMAKS" not in stg and "TWIST" not in stg:
            WARN.append("tidak ada adegan KLIMAKS/TWIST di timeline")
    if scenes and abs(float(scenes[-1].get("end", 0)) - dur) > 1.5:
        WARN.append(f"akhir adegan terakhir ({scenes[-1].get('end')}) beda dari durasi video ({dur:.1f})")

    if tiles:  # contact sheet agar mudah diperiksa mata
        n = len(tiles)
        cols = min(n, 4); rows = (n + cols - 1) // cols
        tmpdir = Path(a.sheet).parent / "qa_frames"; tmpdir.mkdir(exist_ok=True)
        for k, t in enumerate(tiles):
            run(["ffmpeg", "-v", "error", "-y", "-ss", f"{t:.3f}", "-i", a.video, "-frames:v", "1", "-vf", "scale=270:-1", str(tmpdir / f"f{k:02d}.jpg")])
        run(["ffmpeg", "-v", "error", "-y", "-framerate", "1", "-i", str(tmpdir / "f%02d.jpg"), "-vf", f"tile={cols}x{rows}", "-frames:v", "1", a.sheet])

    rep["critical"], rep["warnings"] = CRIT, WARN
    Path(a.out).write_text(json.dumps(rep, ensure_ascii=False, indent=2), encoding="utf-8")
    print("=" * 60)
    print(f"QA RENDER: durasi {rep['duration']}s, {rep.get('resolution')}, {rep.get('lufs')} LUFS")
    for c in CRIT:
        print("  [KRITIS]", c)
    for w in WARN:
        print("  [peringatan]", w)
    if not CRIT and not WARN:
        print("  semua pemeriksaan lolos")
    print("=" * 60)
    sys.exit(1 if CRIT else 0)


if __name__ == "__main__":
    main()
