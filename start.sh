#!/bin/sh
# macOS/Linux: run ./start.sh from the extracted application folder.
set -eu
cd "$(dirname "$0")"
PYTHON="${PYTHON:-python3}"
"$PYTHON" -c 'import sys; assert (3,10) <= sys.version_info < (3,14), "Install Python 3.10-3.13 first"'
if [ ! -x pipeline/.venv/bin/python ]; then
  "$PYTHON" -m venv pipeline/.venv
fi
pipeline/.venv/bin/python -m pip install -r pipeline/requirements.txt
pipeline/.venv/bin/python pipeline/prepare.py
exec pipeline/.venv/bin/python pipeline/local_app.py
