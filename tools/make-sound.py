"""Makes assets/rest.wav, the soft gong at the end of a rest. Warm and short (user request), so it is pleasant with music and still heard. Run: python tools/make-sound.py"""
import math, struct, wave
from pathlib import Path

RATE = 44100
NOTES = [(0.0, 523.25), (0.14, 783.99)]
# (times the pitch, volume, how fast it fades)
TONES = [(1, 1.0, 5), (2, 0.35, 8), (3, 0.12, 12)]
LENGTH = 0.9

def at(t):
    total = 0.0
    for start, pitch in NOTES:
        x = t - start
        if x > 0:
            total += min(1, x / 0.012) * sum(v * math.exp(-x * fall) * math.sin(2 * math.pi * pitch * k * x) for k, v, fall in TONES)
    return total * 0.44 * min(1, (LENGTH - t) / 0.3)

samples = [round(32767 * max(-1, min(1, at(i / RATE)))) for i in range(int(RATE * LENGTH))]
with wave.open(str(Path(__file__).parent.parent / 'assets' / 'rest.wav'), 'wb') as out:
    out.setnchannels(1); out.setsampwidth(2); out.setframerate(RATE)
    out.writeframes(struct.pack(f'<{len(samples)}h', *samples))
print('peak', max(map(abs, samples)))
