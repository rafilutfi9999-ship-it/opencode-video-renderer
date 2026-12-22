"""Generator musik latar komedi ringan (tanpa numpy, hanya library standar Python).
Loop 4 bar @ 104 BPM, progresi C - Am - F - G: bass bulat + petikan arpeggio + pad lembut.
Pakai: python3 bgm_gen.py out.wav [tempo] [target_peak]"""
import math, struct, sys, wave

SR = 44100


def note(m):
    return 440.0 * 2 ** ((m - 69) / 12)


def pluck(f, d, amp):
    n = int(d * SR); out = []
    for i in range(n):
        t = i / SR
        e = math.exp(-5.5 * t) * min(1.0, i / (0.004 * SR))
        v = math.sin(2 * math.pi * f * t) + 0.35 * math.sin(2 * math.pi * 2 * f * t) * math.exp(-9 * t) + 0.12 * math.sin(2 * math.pi * 3 * f * t) * math.exp(-14 * t)
        out.append(v * e * amp)
    return out


def bass(f, d, amp):
    n = int(d * SR); out = []
    for i in range(n):
        t = i / SR
        e = math.exp(-3.2 * t) * min(1.0, i / (0.006 * SR)) * min(1.0, (n - i) / (0.02 * SR))
        out.append((math.sin(2 * math.pi * f * t) + 0.25 * math.sin(2 * math.pi * 2 * f * t)) * e * amp)
    return out


def pad(freqs, d, amp):
    n = int(d * SR); out = []
    for i in range(n):
        t = i / SR
        e = min(1.0, i / (0.25 * SR)) * min(1.0, (n - i) / (0.35 * SR))
        v = sum(math.sin(2 * math.pi * f * t + k) for k, f in enumerate(freqs)) / len(freqs)
        out.append(v * e * amp)
    return out


def mix_into(buf, src, at):
    for i, v in enumerate(src):
        j = at + i
        if 0 <= j < len(buf):
            buf[j] += v


def main():
    out_path = sys.argv[1] if len(sys.argv) > 1 else "bgm.wav"
    bpm = float(sys.argv[2]) if len(sys.argv) > 2 else 104.0
    peak = float(sys.argv[3]) if len(sys.argv) > 3 else 0.28
    beat = 60.0 / bpm
    chords = [  # (bass midi, [chord midi], arpeggio pola)
        (36, [60, 64, 67]), (33, [57, 60, 64]), (41, [53, 57, 60]), (43, [55, 59, 62]),
    ]
    bar = beat * 4
    total = bar * len(chords)
    buf = [0.0] * int(total * SR)
    for ci, (b, ch) in enumerate(chords):
        t0 = ci * bar
        # bass: beat 1 dan 3 (oom), nada atas di beat 2,4 (pah ringan)
        for k, off in enumerate([0, 1, 2, 3]):
            at = int((t0 + off * beat) * SR)
            if k in (0, 2):
                mix_into(buf, bass(note(b), beat * 0.9, 0.55), at)
            else:
                mix_into(buf, pluck(note(ch[0] + 12), beat * 0.45, 0.22), at)
        # arpeggio petikan 8th note
        order = [0, 1, 2, 1, 0, 2, 1, 2]
        for k, o in enumerate(order):
            at = int((t0 + k * beat / 2) * SR)
            mix_into(buf, pluck(note(ch[o] + 12 + (12 if k == 7 else 0)), beat * 0.8, 0.26), at)
        mix_into(buf, pad([note(m) for m in ch], bar, 0.10), int(t0 * SR))
    m = max(abs(v) for v in buf) or 1.0
    scale = peak / m
    fade = int(0.01 * SR)
    for i in range(fade):  # sambungan loop mulus
        buf[i] *= i / fade; buf[-1 - i] *= i / fade
    with wave.open(out_path, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes(b"".join(struct.pack("<h", int(max(-1, min(1, v * scale)) * 32767)) for v in buf))
    print(f"bgm ditulis: {out_path} ({total:.2f} dtk, bpm {bpm})")


if __name__ == "__main__":
    main()
