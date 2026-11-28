"""Download the speech model and make the bundled ffmpeg executable available."""
import os
from pathlib import Path
import shutil
import sys

import imageio_ffmpeg
from faster_whisper.utils import download_model

target = Path(sys.executable).parent / ("ffmpeg.exe" if os.name == "nt" else "ffmpeg")
if not target.exists():
    shutil.copy2(imageio_ffmpeg.get_ffmpeg_exe(), target)
    target.chmod(0o755)
print("ffmpeg:", target, flush=True)
print("Whisper Large v3:", download_model("large-v3"), flush=True)
