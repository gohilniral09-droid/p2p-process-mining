"""Database connection helpers for P2P Lens.

* One SQLite file (data/p2p.db) holds master data, transactions, the event
  log and the analyst workspace.
* Custom aggregate functions MEDIAN() and P90() are registered on every
  connection, so they work in the API *and* in the SQL Lab.
"""
from __future__ import annotations

import math
import sqlite3
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DB_PATH = ROOT / "data" / "p2p.db"
SCHEMA_PATH = Path(__file__).resolve().parent / "schema.sql"


class _Percentile:
    q = 0.5

    def __init__(self):
        self.values: list[float] = []

    def step(self, value):
        if value is not None:
            self.values.append(float(value))

    def finalize(self):
        if not self.values:
            return None
        v = sorted(self.values)
        pos = (len(v) - 1) * self.q
        lo, hi = math.floor(pos), math.ceil(pos)
        if lo == hi:
            return v[lo]
        return v[lo] + (v[hi] - v[lo]) * (pos - lo)


class Median(_Percentile):
    q = 0.5


class P90(_Percentile):
    q = 0.9


def _register(conn: sqlite3.Connection) -> sqlite3.Connection:
    conn.row_factory = sqlite3.Row
    conn.create_aggregate("MEDIAN", 1, Median)
    conn.create_aggregate("P90", 1, P90)
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def connect(path: Path = DB_PATH) -> sqlite3.Connection:
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(path, check_same_thread=False)
    return _register(conn)


def connect_readonly(path: Path = DB_PATH) -> sqlite3.Connection:
    """Read-only connection used by the SQL Lab (defence in depth #1)."""
    conn = sqlite3.connect(f"file:{path.as_posix()}?mode=ro", uri=True, check_same_thread=False)
    return _register(conn)


def init_schema(conn: sqlite3.Connection) -> None:
    conn.executescript(SCHEMA_PATH.read_text(encoding="utf-8"))
    conn.commit()


def rows(conn: sqlite3.Connection, sql: str, params: tuple | dict = ()) -> list[dict]:
    return [dict(r) for r in conn.execute(sql, params).fetchall()]


def one(conn: sqlite3.Connection, sql: str, params: tuple | dict = ()) -> dict | None:
    r = conn.execute(sql, params).fetchone()
    return dict(r) if r else None
