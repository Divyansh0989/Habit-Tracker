"""Generate compact, local rhythm data for The Burden music.

Install scripts/requirements-audio.txt in a Python virtual environment, then run
python scripts/analyze_audio.py from the repository root.
"""

import argparse
import json
import sys
from pathlib import Path

import librosa
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
AUDIO_EXTENSIONS = {".mp3", ".wav", ".ogg", ".flac", ".m4a"}


def analyze(path: Path) -> dict:
    samples, rate = librosa.load(path, sr=22050, mono=True)
    if not samples.size:
        raise ValueError("audio is empty")
    tempo, beats = librosa.beat.beat_track(y=samples, sr=rate, units="time")
    tempo_values = np.asarray(tempo).reshape(-1)
    bpm = float(tempo_values[0]) if tempo_values.size else 0.0
    if not np.isfinite(bpm):
        bpm = 0.0

    hop = 2205
    rms = librosa.feature.rms(y=samples, hop_length=hop)[0]
    peak = float(np.max(rms)) if rms.size else 0.0
    energy = rms / peak if peak > 0 else np.zeros_like(rms)
    return {
        "bpm": round(bpm, 2),
        "beatTimes": [round(float(t), 4) for t in beats],
        "hopSeconds": hop / rate,
        "energy": [round(float(value), 3) for value in energy],
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--music-dir", type=Path, default=ROOT / "public/music")
    parser.add_argument("--output", type=Path, default=ROOT / "public/music/audio-analysis.json")
    args = parser.parse_args()
    paths = sorted(p for p in args.music_dir.iterdir()
                   if p.is_file() and p.suffix.lower() in AUDIO_EXTENSIONS) if args.music_dir.is_dir() else []
    if not paths:
        print("No audio files found. Add tracks to public/music first.", file=sys.stderr)
        return 1

    tracks = {}
    for path in paths:
        try:
            tracks["/music/" + path.name] = analyze(path)
            print(f"Analyzed {path.name}")
        except Exception as error:
            print(f"Could not analyze {path.name}: {error}", file=sys.stderr)
    if not tracks:
        return 1
    args.output.parent.mkdir(parents=True, exist_ok=True)
    temporary = args.output.with_suffix(args.output.suffix + ".tmp")
    temporary.write_text(json.dumps({"version": 1, "tracks": tracks}, separators=(",", ":"),
                                    allow_nan=False), encoding="utf-8")
    temporary.replace(args.output)
    print(f"Wrote {args.output}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
