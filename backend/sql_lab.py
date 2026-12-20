"""SQL Lab: run read-only analysis queries against the P2P database.

Safety is layered:
  1. read-only connection (mode=ro)
  2. only single SELECT / WITH statements are accepted
  3. SQLite authorizer denies anything other than reading
  4. a progress handler aborts queries that run longer than the time limit
  5. results are capped at MAX_ROWS
"""
from __future__ import annotations

import re
import sqlite3
import time

from . import db

MAX_ROWS = 500
TIME_LIMIT_S = 4.0

_ALLOWED = {sqlite3.SQLITE_SELECT, sqlite3.SQLITE_READ, sqlite3.SQLITE_FUNCTION,
            getattr(sqlite3, "SQLITE_RECURSIVE", 33)}


def _authorizer(action, *_):
    return sqlite3.SQLITE_OK if action in _ALLOWED else sqlite3.SQLITE_DENY


def _strip_comments(sql: str) -> str:
    sql = re.sub(r"/\*.*?\*/", " ", sql, flags=re.S)
    return re.sub(r"--[^\n]*", " ", sql)


def run(sql: str) -> dict:
    body = _strip_comments(sql).strip().rstrip(";").strip()
    if not body:
        raise ValueError("Enter a query.")
    if ";" in body:
        raise ValueError("Only one statement at a time is allowed.")
    if not re.match(r"(?is)^(select|with)\b", body):
        raise ValueError("Only SELECT (or WITH … SELECT) queries are allowed in the SQL Lab.")
    # Belt and braces: PRAGMA table-valued functions and engine internals are blocked here too,
    # because how the authorizer reports them differs between SQLite versions.
    if re.search(r"(?i)\bpragma_\w+\s*\(|\bsqlite_\w+|\bload_extension\s*\(", body):
        raise ValueError("That operation is not allowed in the read-only SQL Lab.")
    conn = db.connect_readonly()
    conn.set_authorizer(_authorizer)
    started = time.perf_counter()
    conn.set_progress_handler(lambda: 1 if time.perf_counter() - started > TIME_LIMIT_S else 0, 10_000)
    try:
        cur = conn.execute(body)
        cols = [d[0] for d in cur.description] if cur.description else []
        data = cur.fetchmany(MAX_ROWS + 1)
    except sqlite3.OperationalError as e:
        msg = str(e)
        if "interrupted" in msg:
            msg = f"Query stopped after {TIME_LIMIT_S:.0f} s. Add filters or a LIMIT."
        elif "not authorized" in msg or "authorization denied" in msg:
            msg = "That operation is not allowed in the read-only SQL Lab."
        raise ValueError(msg) from None
    finally:
        conn.close()
    truncated = len(data) > MAX_ROWS
    return {"columns": cols, "rows": [list(r) for r in data[:MAX_ROWS]], "truncated": truncated,
            "row_count": min(len(data), MAX_ROWS), "ms": round((time.perf_counter() - started) * 1000, 1)}


def schema() -> list[dict]:
    conn = db.connect_readonly()
    try:
        out = []
        for t in conn.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name"):
            cols = conn.execute(f"PRAGMA table_info('{t[0]}')").fetchall()
            n = conn.execute(f"SELECT COUNT(*) FROM \"{t[0]}\"").fetchone()[0]
            out.append({"table": t[0], "rows": n, "columns": [{"name": c[1], "type": c[2]} for c in cols]})
        return out
    finally:
        conn.close()


LIBRARY = [
    {
        "id": "dfg",
        "title": "Directly-follows graph (process map)",
        "question": "Which activity follows which, how often, and how long is the wait in between?",
        "sql": """-- Process discovery: build the directly-follows graph from the event log
WITH seq AS (
  SELECT case_id, activity, ts,
         LEAD(activity) OVER (PARTITION BY case_id ORDER BY ts, id) AS next_activity,
         LEAD(ts)       OVER (PARTITION BY case_id ORDER BY ts, id) AS next_ts
  FROM event_log
)
SELECT activity        AS from_activity,
       next_activity   AS to_activity,
       COUNT(*)        AS transitions,
       ROUND(MEDIAN((julianday(next_ts) - julianday(ts)) * 24), 1) AS median_wait_hours
FROM seq
WHERE next_activity IS NOT NULL
GROUP BY 1, 2
ORDER BY transitions DESC;""",
    },
    {
        "id": "variants",
        "title": "Process variants",
        "question": "How many different paths do cases take, and how far from the happy path are they?",
        "sql": """SELECT variant,
       COUNT(*)                                       AS cases,
       ROUND(100.0 * COUNT(*) / (SELECT COUNT(*) FROM cases), 1) AS share_pct,
       ROUND(MEDIAN(cycle_days), 1)                   AS median_cycle_days
FROM cases
GROUP BY variant
ORDER BY cases DESC
LIMIT 15;""",
    },
    {
        "id": "approval_bottleneck",
        "title": "Approval waiting time by department and level",
        "question": "Where do requisitions wait longest for approval?",
        "sql": """SELECT d.name                           AS department,
       a.level,
       COUNT(*)                         AS approvals,
       ROUND(MEDIAN(a.wait_hours)/24, 2) AS median_days,
       ROUND(P90(a.wait_hours)/24, 2)    AS p90_days
FROM approvals a
JOIN cases c       ON c.id = a.case_id
JOIN departments d ON d.id = c.department_id
GROUP BY d.name, a.level
ORDER BY median_days DESC;""",
    },
    {
        "id": "low_value_approvals",
        "title": "Approval effort on low-value catalog orders",
        "question": "How much approval effort goes into catalog orders under €1,000, and how often are they rejected?",
        "sql": """SELECT COUNT(DISTINCT a.case_id)                    AS cases,
       COUNT(*)                                      AS approvals,
       SUM(a.decision = 'Rejected')                  AS rejections,
       ROUND(100.0 * AVG(a.decision = 'Rejected'), 2) AS rejection_rate_pct,
       ROUND(SUM(a.wait_hours) / 24, 0)              AS total_wait_days
FROM approvals a
JOIN cases c            ON c.id = a.case_id
JOIN purchase_orders po ON po.case_id = c.id
WHERE po.catalog_item = 1
  AND c.amount_eur < 1000;""",
    },
    {
        "id": "maverick",
        "title": "Maverick buying by department",
        "question": "Which departments buy without a purchase order?",
        "sql": """SELECT d.name AS department,
       COUNT(*)                                        AS cases,
       SUM(c.maverick)                                 AS po_less_cases,
       ROUND(100.0 * AVG(c.maverick), 1)               AS maverick_pct,
       ROUND(SUM(CASE WHEN c.maverick = 1 THEN c.amount_eur END), 0) AS maverick_spend_eur
FROM cases c
JOIN departments d ON d.id = c.department_id
GROUP BY d.name
ORDER BY maverick_pct DESC;""",
    },
    {
        "id": "retro_po",
        "title": "Retroactive purchase orders",
        "question": "Which POs were created only after the invoice had arrived?",
        "sql": """SELECT po.id AS po, po.case_id, s.name AS supplier, po.amount_eur,
       i.received_at AS invoice_received, po.created_at AS po_created,
       ROUND(julianday(po.created_at) - julianday(i.received_at), 1) AS days_after_invoice
FROM purchase_orders po
JOIN invoices i  ON i.po_id = po.id AND i.is_duplicate = 0
JOIN suppliers s ON s.id = po.supplier_id
WHERE po.created_at > i.received_at
ORDER BY po.amount_eur DESC
LIMIT 50;""",
    },
    {
        "id": "three_way_match",
        "title": "3-way match exceptions by supplier",
        "question": "Which suppliers cause the most invoice blocks?",
        "sql": """SELECT s.name AS supplier, s.category,
       COUNT(*) AS invoices,
       SUM(i.match_status = 'Price Variance')    AS price_variance,
       SUM(i.match_status = 'Quantity Variance') AS qty_variance,
       ROUND(100.0 * AVG(i.match_status IN ('Price Variance','Quantity Variance')), 1) AS variance_rate_pct
FROM invoices i
JOIN suppliers s ON s.id = i.supplier_id
WHERE i.is_duplicate = 0
GROUP BY s.id
HAVING invoices >= 15
ORDER BY variance_rate_pct DESC
LIMIT 10;""",
    },
    {
        "id": "skonto",
        "title": "Lost early-payment discounts (Skonto)",
        "question": "How much discount was offered, taken and lost per supplier?",
        "sql": """SELECT s.name AS supplier,
       s.discount_pct || '% / ' || s.discount_days || ' days' AS terms,
       ROUND(SUM(i.discount_available_eur), 2)   AS offered_eur,
       ROUND(SUM(p.discount_taken_eur), 2)       AS taken_eur,
       ROUND(SUM(i.discount_available_eur) - SUM(p.discount_taken_eur), 2) AS lost_eur
FROM invoices i
JOIN payments p  ON p.invoice_id = i.id
JOIN suppliers s ON s.id = i.supplier_id
WHERE i.discount_available_eur > 0
GROUP BY s.id
ORDER BY lost_eur DESC
LIMIT 15;""",
    },
    {
        "id": "duplicates",
        "title": "Duplicate invoice detection",
        "question": "Which invoices look like duplicates (same supplier, same amount, within 30 days)?",
        "sql": """-- Fuzzy duplicate rule: same supplier + same amount + received within 30 days
SELECT a.id AS invoice_a, b.id AS invoice_b, s.name AS supplier, a.amount_eur,
       a.supplier_invoice_no AS number_a, b.supplier_invoice_no AS number_b,
       ROUND(julianday(b.received_at) - julianday(a.received_at), 1) AS days_apart,
       (SELECT COUNT(*) FROM payments p WHERE p.invoice_id = b.id) AS b_was_paid
FROM invoices a
JOIN invoices b  ON b.supplier_id = a.supplier_id
                AND b.amount_eur  = a.amount_eur
                AND b.id > a.id
                AND julianday(b.received_at) - julianday(a.received_at) BETWEEN 0 AND 30
JOIN suppliers s ON s.id = a.supplier_id
ORDER BY b_was_paid DESC, a.amount_eur DESC;""",
    },
    {
        "id": "channel",
        "title": "Invoice channel efficiency",
        "question": "How much faster are e-invoices cleared than paper or PDF invoices?",
        "sql": """SELECT channel,
       COUNT(*)                                                  AS invoices,
       ROUND(MEDIAN(julianday(cleared_at) - julianday(received_at)), 2) AS median_days_to_clear,
       ROUND(100.0 * AVG(blocked), 1)                            AS block_rate_pct
FROM invoices
WHERE is_duplicate = 0
GROUP BY channel
ORDER BY median_days_to_clear;""",
    },
    {
        "id": "monthly",
        "title": "Monthly KPI trend",
        "question": "How do volume, spend and cycle time change over the year?",
        "sql": """SELECT substr(started_at, 1, 7)         AS month,
       COUNT(*)                          AS cases,
       ROUND(SUM(amount_eur), 0)         AS spend_eur,
       ROUND(MEDIAN(cycle_days), 1)      AS median_cycle_days,
       ROUND(100.0 * AVG(happy_path), 1) AS happy_path_pct
FROM cases
GROUP BY 1
ORDER BY 1;""",
    },
]
