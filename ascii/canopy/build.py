"""Build the standalone player with Python 3 and a C++17 compiler."""
import argparse
import base64
import gzip
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parent
FRAME_BYTES = 324 * 168 * 192


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--frames", type=Path, help="Pack an existing render")
    args = parser.parse_args()
    with TemporaryDirectory() as scratch:
        directory = Path(scratch)
        frames = args.frames
        if frames is None:
            binary = directory / "render"
            frames = directory / "frames.bin"
            subprocess.run(
                ["c++", "-O3", "-std=c++17", "-pthread", "-Wall", "-Wextra",
                 str(ROOT / "render.cpp"), "-o", str(binary)],
                check=True,
            )
            subprocess.run([str(binary), str(frames)], check=True)
        data = frames.read_bytes()
    if len(data) != FRAME_BYTES or max(data) >= 96:
        raise ValueError(f"Unexpected render payload: {len(data):,} bytes")
    template = (ROOT / "player.html").read_text()
    if template.count("FRAME_PAYLOAD") != 1:
        raise ValueError("Missing or ambiguous player payload marker")
    payload = base64.b64encode(gzip.compress(data, compresslevel=6, mtime=0)).decode()
    output = ROOT / "index.html"
    output.write_text(template.replace("FRAME_PAYLOAD", payload))
    print(f"{output.name}: {output.stat().st_size:,} bytes")


if __name__ == "__main__":
    main()
