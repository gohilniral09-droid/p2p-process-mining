"""Export the SQL Lab query library to docs/sql/p2p_analysis_queries.sql."""
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from backend.sql_lab import LIBRARY  # noqa: E402

out = ["-- P2P Lens: analysis query library (SQLite)",
       "-- Every insight in the app is backed by one of these queries.",
       "-- Custom aggregates MEDIAN(x) and P90(x) are registered by backend/db.py.", ""]
for q in LIBRARY:
    out += ["-- " + "=" * 72, f"-- {q['title']}", f"-- Business question: {q['question']}", "-- " + "=" * 72, q["sql"], ""]
target = ROOT / "docs" / "sql" / "p2p_analysis_queries.sql"
target.parent.mkdir(parents=True, exist_ok=True)
target.write_text("\n".join(out), encoding="utf-8")
print(f"Wrote {target}")
