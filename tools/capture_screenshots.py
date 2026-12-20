"""Capture README screenshots with headless Edge or Chrome.

Start the app first, then run:
    python tools/capture_screenshots.py [base_url]     (default http://127.0.0.1:8000)

Images are written to docs/screenshots/.
"""
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "docs" / "screenshots"
BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8000"

BROWSERS = [
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    "google-chrome", "chromium", "microsoft-edge",
]

# file name, route, window height
SHOTS = [
    ("01_overview.png", "/?shot=1&theme=light#/overview", 1000),
    ("02_process_map.png", "/?shot=1&theme=light#/process", 1240),
    ("03_bottlenecks.png", "/?shot=1&theme=light#/bottlenecks", 1000),
    ("04_case_explorer.png", "/?shot=1&theme=light#/cases/C-001011", 900),
    ("05_simulator.png", "/?shot=1&theme=light#/simulator", 1000),
    ("06_backlog.png", "/?shot=1&theme=light#/backlog", 640),
    ("07_sql_lab.png", "/?shot=1&theme=light#/sql", 900),
    ("08_overview_dark.png", "/?shot=1&theme=dark#/overview", 1000),
]


def browser() -> str:
    for b in BROWSERS:
        if Path(b).exists() or shutil.which(b):
            return b
    sys.exit("No Edge or Chrome found.")


def main() -> None:
    exe = browser()
    OUT.mkdir(parents=True, exist_ok=True)
    for name, route, height in SHOTS:
        with tempfile.TemporaryDirectory() as profile:
            subprocess.run([
                exe, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run",
                f"--user-data-dir={profile}", f"--window-size=1440,{height}",
                "--virtual-time-budget=10000", f"--screenshot={OUT / name}", BASE + route,
            ], check=True, capture_output=True, timeout=90)
        print("saved", name)


if __name__ == "__main__":
    main()
