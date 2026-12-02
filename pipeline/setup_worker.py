"""Fixed setup child process; stdout contains authored progress only, never pip output."""
import json
import os
from pathlib import Path
import subprocess
import sys

HERE = Path(__file__).resolve().parent


def progress(stage, message):
    print(json.dumps({"stage": stage, "message": message}), flush=True)


def install():
    progress(1, "Installing/checking Python components from PyPI (several hundred MB if missing).")
    marker = HERE / ".venv" / "guided-requirements.sha256"
    import hashlib
    digest = hashlib.sha256((HERE / "requirements.txt").read_bytes()).hexdigest()
    if not marker.exists() or marker.read_text().strip() != digest:
        subprocess.run([sys.executable, "-m", "pip", "--isolated", "install", "--index-url", "https://pypi.org/simple",
                        "-r", str(HERE / "requirements.txt"), "--disable-pip-version-check"],
                       check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=1800,
                       creationflags=0x08000000 if os.name == "nt" else 0)
        marker.parent.mkdir(parents=True, exist_ok=True)
        marker.write_text(digest)
    progress(2, "Checking bundled ffmpeg and reusing/downloading Whisper Large v3 (~3 GB). Download progress is indeterminate.")
    import imageio_ffmpeg
    from faster_whisper.utils import download_model
    subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), "-version"], check=True, stdout=subprocess.DEVNULL,
                   stderr=subprocess.DEVNULL, timeout=20, creationflags=0x08000000 if os.name == "nt" else 0)
    download_model("large-v3")
    progress(3, "Components available. Existing model cache reused where possible. Run the readiness test next.")


def audio_test():
    # Silence validates decoding, model loading and inference, not speech accuracy.
    import tempfile
    import wave
    from local_app import extract
    progress(1, "Loading Whisper Large v3 and decoding a one-second silent test clip (CPU can take minutes).")
    with tempfile.TemporaryDirectory(prefix="fb-readiness-") as folder:
        root = Path(folder)
        path = root / "silence.wav"
        with wave.open(str(path), "wb") as f:
            f.setnchannels(1)
            f.setsampwidth(2)
            f.setframerate(16000)
            f.writeframes(b"\x00\x00" * 16000)
        extract(path, root)
    progress(2, "Audio decode/model inference passed. This is not a speech-quality test.")


if __name__ == "__main__":
    try:
        if sys.argv[1:] == ["install"]:
            install()
        elif sys.argv[1:] == ["audio-test"]:
            audio_test()
        else:
            raise ValueError("Unknown setup action")
    except Exception:
        progress(0, "Setup/test failed. Check internet, free disk space, available RAM and Python 3.10–3.13. Retry; cached downloads are kept.")
        sys.exit(1)
