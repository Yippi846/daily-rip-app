#!/usr/bin/env python3
"""Build the short Daily Rip sound effects into app/sounds/*.wav.

Pure Python (no extra packages). Each clip is 16 kHz, mono, 16-bit PCM and
short, so the whole set stays small and works offline. Run from the repo root:

    python3 scripts/make-sfx.py
"""
import math
import os
import random
import struct
import wave

RATE = 16000
OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'app', 'sounds')


def blank(seconds):
    return [0.0] * int(RATE * seconds)


def noise(n, rng, smooth=0.0):
    out = []
    last = 0.0
    for _ in range(n):
        v = rng.uniform(-1.0, 1.0)
        if smooth > 0:
            last = last * smooth + v * (1.0 - smooth)
            v = last
        out.append(v)
    return out


def sweep(seconds, f0, f1, decay=6.0, attack=0.004, wave_type='sine', vib=0.0, vib_hz=18.0):
    n = int(RATE * seconds)
    out = [0.0] * n
    phase = 0.0
    for i in range(n):
        t = i / RATE
        k = i / max(1, n - 1)
        f = f0 + (f1 - f0) * k
        if vib:
            f *= 1.0 + vib * math.sin(2 * math.pi * vib_hz * t)
        phase += 2 * math.pi * f / RATE
        if wave_type == 'sine':
            v = math.sin(phase)
        elif wave_type == 'square':
            v = 1.0 if math.sin(phase) >= 0 else -1.0
        elif wave_type == 'tri':
            v = 2.0 / math.pi * math.asin(math.sin(phase))
        else:
            v = math.sin(phase) + 0.4 * math.sin(2 * phase) + 0.2 * math.sin(3 * phase)
        env = min(1.0, t / max(0.0005, attack)) * math.exp(-decay * t)
        out[i] = v * env
    return out


def add(dst, src, at=0.0, gain=1.0):
    start = int(at * RATE)
    for i, v in enumerate(src):
        j = start + i
        if 0 <= j < len(dst):
            dst[j] += v * gain
    return dst


def note(seconds, freq, decay=7.0, gain=1.0, wave_type='sine', attack=0.004):
    return [v * gain for v in sweep(seconds, freq, freq, decay=decay, attack=attack, wave_type=wave_type)]


def lowpass(buf, alpha):
    out = []
    last = 0.0
    for v in buf:
        last += alpha * (v - last)
        out.append(last)
    return out


def normalize(buf, peak=0.86):
    top = max(1e-9, max(abs(v) for v in buf))
    return [v * (peak / top) for v in buf]


def fade_out(buf, seconds=0.02):
    n = min(len(buf), int(RATE * seconds))
    for i in range(n):
        buf[len(buf) - 1 - i] *= i / max(1, n)
    return buf


def write(name, buf):
    buf = fade_out(normalize(buf))
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, f'{name}.wav')
    with wave.open(path, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        frames = b''.join(struct.pack('<h', int(max(-1.0, min(1.0, v)) * 32767)) for v in buf)
        w.writeframes(frames)
    return path, len(frames) // 2 / RATE, os.path.getsize(path)


def make_all():
    rng = random.Random(1370)
    clips = {}

    # Button tap: a tiny click.
    c = blank(0.045)
    add(c, sweep(0.04, 1900, 1300, decay=70.0), 0.0, 0.9)
    add(c, [v * 0.25 for v in noise(int(RATE * 0.012), rng)], 0.0, 1.0)
    clips['tap'] = c

    # Card rip / flip: papery noise sweep.
    c = blank(0.20)
    rip = noise(int(RATE * 0.18), rng, smooth=0.35)
    add(c, lowpass(rip, 0.55), 0.0, 0.9)
    add(c, sweep(0.16, 900, 260, decay=12.0), 0.0, 0.5)
    clips['rip'] = c

    # Pack open: quick rip then a bright pop.
    c = blank(0.36)
    add(c, lowpass(noise(int(RATE * 0.10), rng, smooth=0.3), 0.5), 0.0, 0.7)
    add(c, sweep(0.26, 420, 900, decay=9.0, wave_type='tri'), 0.05, 0.8)
    add(c, sweep(0.22, 1040, 1560, decay=11.0), 0.10, 0.6)
    add(c, [v * 0.35 for v in noise(int(RATE * 0.05), rng)], 0.02, 1.0)
    clips['pack'] = c

    # Light hit: short thump with a knock.
    c = blank(0.13)
    add(c, sweep(0.12, 190, 95, decay=26.0), 0.0, 1.0)
    add(c, lowpass(noise(int(RATE * 0.05), rng), 0.35), 0.0, 0.7)
    clips['hit'] = c

    # Heavy hit: lower, longer thump.
    c = blank(0.25)
    add(c, sweep(0.24, 150, 55, decay=15.0), 0.0, 1.0)
    add(c, lowpass(noise(int(RATE * 0.10), rng), 0.25), 0.0, 0.9)
    add(c, sweep(0.10, 320, 140, decay=24.0, wave_type='tri'), 0.0, 0.4)
    clips['hit_big'] = c

    # Critical / high-tier hit: brassy ping over a thump plus shimmer.
    c = blank(0.38)
    add(c, sweep(0.36, 1500, 2100, decay=13.0, vib=0.02, vib_hz=30), 0.0, 0.75)
    add(c, sweep(0.36, 2250, 2600, decay=16.0), 0.0, 0.4)
    add(c, sweep(0.18, 170, 70, decay=18.0), 0.0, 0.9)
    add(c, [v * 0.4 for v in noise(int(RATE * 0.05), rng, smooth=0.2)], 0.0, 1.0)
    for k in range(6):
        add(c, note(0.07, 2600 + rng.randint(0, 900), decay=30.0, gain=0.25), 0.10 + 0.03 * k)
    clips['crit'] = c

    # KO: fall down sweep plus crash.
    c = blank(0.52)
    add(c, sweep(0.5, 460, 65, decay=6.0, wave_type='tri'), 0.0, 0.9)
    add(c, sweep(0.45, 320, 50, decay=7.0, wave_type='saw'), 0.0, 0.35)
    add(c, lowpass(noise(int(RATE * 0.28), rng, smooth=0.2), 0.3), 0.02, 0.8)
    add(c, sweep(0.2, 120, 45, decay=14.0), 0.22, 0.8)
    clips['ko'] = c

    # Coin gain: two bright notes up.
    c = blank(0.24)
    add(c, note(0.2, 1318.5, decay=16.0, gain=0.8), 0.0)
    add(c, note(0.2, 1760.0, decay=14.0, gain=0.8), 0.06)
    add(c, note(0.12, 2637.0, decay=26.0, gain=0.25), 0.06)
    clips['coin'] = c

    # Coin spend: two notes down, duller.
    c = blank(0.24)
    add(c, note(0.18, 880.0, decay=16.0, gain=0.7, wave_type='tri'), 0.0)
    add(c, note(0.2, 659.3, decay=15.0, gain=0.7, wave_type='tri'), 0.06)
    add(c, sweep(0.05, 200, 120, decay=40.0), 0.0, 0.4)
    clips['spend'] = c

    # Evolve: rising arpeggio with a little sparkle.
    c = blank(0.44)
    for i, f in enumerate([523.3, 659.3, 784.0, 1046.5]):
        add(c, note(0.3, f, decay=10.0, gain=0.62, wave_type='tri'), 0.055 * i)
    add(c, [v * 0.2 for v in sweep(0.36, 1800, 2600, decay=10.0, vib=0.03, vib_hz=22)], 0.05, 1.0)
    clips['evolve'] = c

    # Ascend: longer shining rise with sparkle notes.
    c = blank(0.62)
    for i, f in enumerate([523.3, 784.0, 1046.5, 1568.0]):
        add(c, note(0.42, f, decay=8.0, gain=0.55), 0.07 * i)
        add(c, note(0.42, f * 2, decay=13.0, gain=0.18), 0.07 * i)
    for k in range(5):
        add(c, note(0.08, 2093 + 260 * k, decay=30.0, gain=0.2), 0.18 + 0.05 * k)
    c = lowpass(c, 0.9)
    clips['ascend'] = c

    # Fusion: warm chord swell then a bright chime.
    c = blank(0.52)
    for f in [261.6, 329.6, 392.0]:
        add(c, sweep(0.46, f, f, decay=4.0, attack=0.03, wave_type='tri'), 0.0, 0.45)
    add(c, note(0.3, 1046.5, decay=12.0, gain=0.5), 0.12)
    add(c, note(0.3, 1318.5, decay=12.0, gain=0.45), 0.18)
    add(c, [v * 0.16 for v in noise(int(RATE * 0.2), rng, smooth=0.5)], 0.02, 1.0)
    clips['fusion'] = c

    # Boss hit: deeper and punchier than a normal hit.
    c = blank(0.30)
    add(c, sweep(0.28, 130, 42, decay=13.0), 0.0, 1.0)
    add(c, sweep(0.16, 260, 90, decay=20.0, wave_type='tri'), 0.0, 0.45)
    add(c, lowpass(noise(int(RATE * 0.09), rng, smooth=0.2), 0.25), 0.0, 0.85)
    clips['boss_hit'] = c

    # Boss roar: low growl with wobble and a noise swell.
    c = blank(0.72)
    add(c, sweep(0.7, 96, 58, decay=3.2, attack=0.06, wave_type='saw', vib=0.07, vib_hz=17), 0.0, 0.9)
    add(c, sweep(0.7, 190, 116, decay=3.6, attack=0.08, wave_type='saw', vib=0.05, vib_hz=11), 0.0, 0.4)
    swell = lowpass(noise(int(RATE * 0.66), rng, smooth=0.35), 0.12)
    for i in range(len(swell)):
        swell[i] *= math.sin(math.pi * i / len(swell))
    add(c, swell, 0.02, 0.9)
    c = lowpass(c, 0.75)
    clips['boss_roar'] = c

    # Win sting: four note fanfare.
    c = blank(0.6)
    for i, f in enumerate([523.3, 659.3, 784.0, 1046.5]):
        add(c, note(0.42, f, decay=7.0, gain=0.55, wave_type='tri'), 0.085 * i)
    add(c, note(0.4, 1568.0, decay=8.0, gain=0.3), 0.34)
    add(c, note(0.4, 1046.5, decay=7.0, gain=0.25), 0.34)
    clips['win'] = c

    # Lose sting: falling minor notes.
    c = blank(0.56)
    for i, f in enumerate([392.0, 329.6, 261.6, 196.0]):
        add(c, note(0.38, f, decay=7.5, gain=0.65, wave_type='tri'), 0.09 * i)
    c = lowpass(c, 0.85)
    clips['lose'] = c

    total = 0
    for name in [
        'tap', 'rip', 'pack', 'hit', 'hit_big', 'crit', 'ko', 'coin', 'spend',
        'evolve', 'ascend', 'fusion', 'boss_hit', 'boss_roar', 'win', 'lose',
    ]:
        path, seconds, size = write(name, clips[name])
        total += size
        print(f'{name:10s} {seconds:.2f}s {size:6d} bytes  {os.path.relpath(path)}')
    print(f'total: {total} bytes ({total / 1024:.1f} KB)')


if __name__ == '__main__':
    make_all()
