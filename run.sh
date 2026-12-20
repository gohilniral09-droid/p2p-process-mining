#!/usr/bin/env sh
# P2P Lens: one-command start (macOS / Linux)
set -e
cd "$(dirname "$0")"
if [ ! -d .venv ]; then
  python3 -m venv .venv
  .venv/bin/pip install --quiet -r requirements.txt
fi
[ "$1" = "--reset" ] && .venv/bin/python -m backend.generate_data
echo "P2P Lens running at http://127.0.0.1:8000  (API docs: /docs)"
.venv/bin/python -m uvicorn backend.app:app --port 8000
