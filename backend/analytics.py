"""Analytics layer: every insight shown in the UI is one SQL query (or a few).

All queries accept the same global filter (department, category, date range)
which is applied to the `cases` table and propagated through case_id.
"""
from __future__ import annotations

import sqlite3
from dataclasses import dataclass

from .db import one, rows

HAPPY_LABEL = "Happy path"


@dataclass
class Filters:
    dept: int | None = None
    cat: str | None = None
    start: str | None = None     # YYYY-MM
    end: str | None = None       # YYYY-MM

    def where(self, alias: str = "c") -> tuple[str, list]:
        sql, p = ["1=1"], []
        if self.dept:
            sql.append(f"{alias}.department_id = ?"); p.append(self.dept)
        if self.cat:
            sql.append(f"{alias}.category = ?"); p.append(self.cat)
        if self.start:
            sql.append(f"substr({alias}.started_at,1,7) >= ?"); p.append(self.start)
        if self.end:
            sql.append(f"substr({alias}.started_at,1,7) <= ?"); p.append(self.end)
        return " AND ".join(sql), p

    def case_ids_sql(self) -> tuple[str, list]:
        w, p = self.where("c")
        return f"SELECT c.id FROM cases c WHERE {w}", p


# ---------------------------------------------------------------------------
# Meta
# ---------------------------------------------------------------------------
def meta(conn):
    return {
        "company": "Nordwerk Industrietechnik GmbH",
        "company_note": "Fictional company · synthetic data",
        "departments": rows(conn, "SELECT d.id, d.name, d.cost_center FROM departments d "
                                  "WHERE EXISTS (SELECT 1 FROM cases c WHERE c.department_id=d.id) ORDER BY d.name"),
        "categories": [r["category"] for r in rows(conn, "SELECT DISTINCT category FROM cases ORDER BY 1")],
        "months": [r["m"] for r in rows(conn, "SELECT DISTINCT substr(started_at,1,7) m FROM cases ORDER BY 1")],
        "counts": one(conn, "SELECT (SELECT COUNT(*) FROM cases) cases, (SELECT COUNT(*) FROM event_log) events,"
                            " (SELECT COUNT(*) FROM suppliers) suppliers, (SELECT COUNT(*) FROM invoices) invoices"),
    }


# ---------------------------------------------------------------------------
# Executive overview
# ---------------------------------------------------------------------------
def overview(conn, f: Filters):
    w, p = f.where()
    k = one(conn, f"""
        SELECT COUNT(*)                                   AS cases,
               ROUND(SUM(c.amount_eur),2)                 AS spend,
               ROUND(MEDIAN(c.cycle_days),1)              AS median_cycle_days,
               ROUND(100.0*AVG(c.happy_path),1)           AS happy_path_pct,
               ROUND(100.0*SUM(CASE WHEN c.maverick=1 THEN c.amount_eur END)/SUM(c.amount_eur),1) AS maverick_spend_pct,
               ROUND(100.0*AVG(c.maverick),1)             AS maverick_case_pct,
               ROUND(100.0*(1-AVG(c.invoice_blocked)),1)  AS first_time_match_pct,
               ROUND(100.0*(1-AVG(c.paid_late)),1)        AS on_time_payment_pct,
               ROUND(SUM(c.discount_lost_eur),2)          AS discount_lost,
               ROUND(SUM(c.duplicate_paid_eur),2)         AS duplicate_paid,
               ROUND(100.0*AVG(c.rework),1)               AS rework_pct
        FROM cases c WHERE {w}""", p)
    k["approval_median_days"] = one(conn, f"""
        SELECT ROUND(MEDIAN(a.wait_hours)/24.0,2) v FROM approvals a
        WHERE a.case_id IN (SELECT c.id FROM cases c WHERE {w})""", p)["v"]
    k["pr_to_po_median_days"] = one(conn, f"""
        SELECT ROUND(MEDIAN(julianday(po.created_at)-julianday(r.created_at)),2) v
        FROM purchase_orders po JOIN requisitions r ON r.id=po.requisition_id
        WHERE po.case_id IN (SELECT c.id FROM cases c WHERE {w})""", p)["v"]
    k["touchless_invoice_pct"] = one(conn, f"""
        SELECT ROUND(100.0*AVG(CASE WHEN i.channel='E-Invoice' AND i.blocked=0 THEN 1 ELSE 0 END),1) v
        FROM invoices i WHERE i.is_duplicate=0 AND i.case_id IN (SELECT c.id FROM cases c WHERE {w})""", p)["v"]
    trend = rows(conn, f"""
        SELECT substr(c.started_at,1,7)                 AS month,
               COUNT(*)                                 AS cases,
               ROUND(SUM(c.amount_eur),0)               AS spend,
               ROUND(SUM(CASE WHEN c.maverick=1 THEN c.amount_eur ELSE 0 END),0) AS maverick_spend,
               ROUND(MEDIAN(c.cycle_days),1)            AS median_cycle_days,
               ROUND(100.0*AVG(c.happy_path),1)         AS happy_path_pct
        FROM cases c WHERE {w} GROUP BY 1 ORDER BY 1""", p)
    by_dept = rows(conn, f"""
        SELECT d.name AS department, COUNT(*) AS cases, ROUND(SUM(c.amount_eur),0) AS spend,
               ROUND(MEDIAN(c.cycle_days),1) AS median_cycle_days,
               ROUND(100.0*AVG(c.happy_path),1) AS happy_path_pct
        FROM cases c JOIN departments d ON d.id=c.department_id WHERE {w}
        GROUP BY d.name ORDER BY spend DESC""", p)
    opp = opportunity_summary(conn, f)
    return {"kpis": k, "trend": trend, "by_department": by_dept, "opportunity": opp}


def opportunity_summary(conn, f: Filters):
    """Headline value-at-stake numbers (shown on the overview)."""
    w, p = f.where()
    r = one(conn, f"""
        SELECT ROUND(SUM(c.discount_lost_eur),0) AS discounts_lost,
               ROUND(SUM(c.duplicate_paid_eur),0) AS duplicates_paid,
               ROUND(SUM(CASE WHEN c.maverick=1 THEN c.amount_eur ELSE 0 END)*0.08,0) AS maverick_premium
        FROM cases c WHERE {w}""", p)
    manual = one(conn, f"""
        SELECT COUNT(*) n FROM invoices i WHERE i.channel!='E-Invoice' AND i.is_duplicate=0
        AND i.case_id IN (SELECT c.id FROM cases c WHERE {w})""", p)["n"]
    r["manual_invoice_cost"] = round(manual * 7.4)
    r["total"] = sum(v or 0 for v in r.values())
    return r


# ---------------------------------------------------------------------------
# Process mining
# ---------------------------------------------------------------------------
def process_map(conn, f: Filters, variant: str | None = None):
    ids, p = f.case_ids_sql()
    if variant:
        ids += " AND c.variant = ?"
        p = p + [variant]
    nodes = rows(conn, f"""
        SELECT activity, COUNT(*) AS events, COUNT(DISTINCT case_id) AS cases
        FROM event_log WHERE case_id IN ({ids}) GROUP BY activity""", p)
    edges = rows(conn, f"""
        WITH seq AS (
            SELECT case_id, activity, ts,
                   LEAD(activity) OVER (PARTITION BY case_id ORDER BY ts, id) AS next_activity,
                   LEAD(ts)       OVER (PARTITION BY case_id ORDER BY ts, id) AS next_ts
            FROM event_log WHERE case_id IN ({ids})
        )
        SELECT activity AS source, next_activity AS target, COUNT(*) AS count,
               ROUND(MEDIAN((julianday(next_ts)-julianday(ts))*24),1) AS median_hours,
               ROUND(AVG((julianday(next_ts)-julianday(ts))*24),1)    AS mean_hours
        FROM seq WHERE next_activity IS NOT NULL GROUP BY 1,2 ORDER BY count DESC""", p)
    starts = rows(conn, f"""
        SELECT activity, COUNT(*) AS count FROM (
            SELECT case_id, activity, ROW_NUMBER() OVER (PARTITION BY case_id ORDER BY ts, id) rn
            FROM event_log WHERE case_id IN ({ids})) WHERE rn=1 GROUP BY 1""", p)
    ends = rows(conn, f"""
        SELECT activity, COUNT(*) AS count FROM (
            SELECT case_id, activity, ROW_NUMBER() OVER (PARTITION BY case_id ORDER BY ts DESC, id DESC) rn
            FROM event_log WHERE case_id IN ({ids})) WHERE rn=1 GROUP BY 1""", p)
    total = one(conn, f"SELECT COUNT(*) n FROM ({ids})", p)["n"]
    return {"nodes": nodes, "edges": edges, "starts": starts, "ends": ends, "cases": total}


def variants(conn, f: Filters, limit: int = 20):
    w, p = f.where()
    total = one(conn, f"SELECT COUNT(*) n FROM cases c WHERE {w}", p)["n"] or 1
    vs = rows(conn, f"""
        SELECT c.variant, COUNT(*) AS cases, ROUND(100.0*COUNT(*)/?,2) AS share,
               ROUND(MEDIAN(c.cycle_days),1) AS median_cycle_days, ROUND(SUM(c.amount_eur),0) AS spend,
               MAX(c.happy_path) AS happy_path, MAX(c.maverick) AS maverick
        FROM cases c WHERE {w} GROUP BY c.variant ORDER BY cases DESC LIMIT ?""", [total] + p + [limit])
    for v in vs:
        v["steps"] = v["variant"].split(" > ")
    n_variants = one(conn, f"SELECT COUNT(DISTINCT c.variant) n FROM cases c WHERE {w}", p)["n"]
    return {"total_cases": total, "variant_count": n_variants, "variants": vs}


# ---------------------------------------------------------------------------
# Bottlenecks
# ---------------------------------------------------------------------------
def bottlenecks(conn, f: Filters):
    w, p = f.where()
    heat = rows(conn, f"""
        SELECT d.name AS department, a.level, COUNT(*) AS approvals,
               ROUND(MEDIAN(a.wait_hours)/24.0,2) AS median_days,
               ROUND(P90(a.wait_hours)/24.0,2)    AS p90_days
        FROM approvals a JOIN cases c ON c.id=a.case_id JOIN departments d ON d.id=c.department_id
        WHERE {w} GROUP BY d.name, a.level ORDER BY d.name, a.level""", p)
    approvers = rows(conn, f"""
        SELECT e.name AS approver, e.role, COUNT(*) AS approvals,
               ROUND(MEDIAN(a.wait_hours)/24.0,2) AS median_days,
               ROUND(P90(a.wait_hours)/24.0,2) AS p90_days,
               SUM(a.decision='Rejected') AS rejections
        FROM approvals a JOIN employees e ON e.id=a.approver_id JOIN cases c ON c.id=a.case_id
        WHERE {w} GROUP BY e.id ORDER BY median_days DESC""", p)
    monthly = rows(conn, f"""
        SELECT substr(a.requested_at,1,7) AS month, a.level,
               ROUND(MEDIAN(a.wait_hours)/24.0,2) AS median_days
        FROM approvals a JOIN cases c ON c.id=a.case_id WHERE {w}
        GROUP BY 1,2 ORDER BY 1,2""", p)
    low_value = one(conn, f"""
        SELECT COUNT(*) AS cases, ROUND(MEDIAN(x.days),2) AS median_wait_days,
               ROUND(SUM(x.days),0) AS total_wait_days, SUM(x.rej) AS rejected
        FROM (SELECT a.case_id, SUM(a.wait_hours)/24.0 days, MAX(a.decision='Rejected') rej
              FROM approvals a JOIN cases c ON c.id=a.case_id
              JOIN purchase_orders po ON po.case_id=c.id
              WHERE {w} AND c.amount_eur < 1000 AND po.catalog_item=1 GROUP BY a.case_id) x""", p)
    transitions = [e for e in process_map(conn, f)["edges"] if e["count"] >= 30]
    transitions.sort(key=lambda e: e["median_hours"] or 0, reverse=True)
    return {"heatmap": heat, "approvers": approvers, "monthly": monthly,
            "low_value_catalog": low_value, "slowest_transitions": transitions[:10]}


# ---------------------------------------------------------------------------
# Compliance & invoice quality
# ---------------------------------------------------------------------------
def compliance(conn, f: Filters):
    w, p = f.where()
    by_dept = rows(conn, f"""
        SELECT d.name AS department, COUNT(*) AS cases, SUM(c.maverick) AS maverick_cases,
               ROUND(100.0*AVG(c.maverick),1) AS maverick_pct,
               ROUND(SUM(CASE WHEN c.maverick=1 THEN c.amount_eur ELSE 0 END),0) AS maverick_spend
        FROM cases c JOIN departments d ON d.id=c.department_id WHERE {w}
        GROUP BY d.name ORDER BY maverick_pct DESC""", p)
    by_cat = rows(conn, f"""
        SELECT c.category, COUNT(*) AS cases, ROUND(100.0*AVG(c.maverick),1) AS maverick_pct,
               ROUND(SUM(CASE WHEN c.maverick=1 THEN c.amount_eur ELSE 0 END),0) AS maverick_spend,
               ROUND(100.0*SUM(CASE WHEN s.contracted=0 THEN c.amount_eur ELSE 0 END)/SUM(c.amount_eur),1) AS off_contract_spend_pct
        FROM cases c JOIN suppliers s ON s.id=c.supplier_id WHERE {w}
        GROUP BY c.category ORDER BY maverick_spend DESC""", p)
    match = rows(conn, f"""
        SELECT i.match_status, COUNT(*) AS invoices, ROUND(SUM(i.amount_eur),0) AS amount,
               ROUND(MEDIAN((julianday(i.block_resolved_at)-julianday(i.received_at))),1) AS median_block_days
        FROM invoices i WHERE i.is_duplicate=0 AND i.case_id IN (SELECT c.id FROM cases c WHERE {w})
        GROUP BY 1 ORDER BY invoices DESC""", p)
    variance_suppliers = rows(conn, f"""
        SELECT s.name AS supplier, s.category, COUNT(*) AS invoices,
               SUM(i.match_status IN ('Price Variance','Quantity Variance')) AS variance_blocks,
               ROUND(100.0*AVG(i.match_status IN ('Price Variance','Quantity Variance')),1) AS variance_rate
        FROM invoices i JOIN suppliers s ON s.id=i.supplier_id
        WHERE i.is_duplicate=0 AND i.case_id IN (SELECT c.id FROM cases c WHERE {w})
        GROUP BY s.id HAVING invoices >= 15 ORDER BY variance_rate DESC LIMIT 10""", p)
    duplicates = rows(conn, f"""
        SELECT i.id AS invoice, i.duplicate_of, i.case_id, s.name AS supplier, i.supplier_invoice_no,
               o.supplier_invoice_no AS original_invoice_no, i.amount_eur, i.duplicate_caught
        FROM invoices i JOIN invoices o ON o.id=i.duplicate_of JOIN suppliers s ON s.id=i.supplier_id
        WHERE i.is_duplicate=1 AND i.case_id IN (SELECT c.id FROM cases c WHERE {w})
        ORDER BY i.duplicate_caught, i.amount_eur DESC""", p)
    return {"maverick_by_department": by_dept, "maverick_by_category": by_cat, "match_status": match,
            "variance_suppliers": variance_suppliers, "duplicates": duplicates}


# ---------------------------------------------------------------------------
# Payments & working capital
# ---------------------------------------------------------------------------
def payments(conn, f: Filters):
    w, p = f.where()
    ids = f"SELECT c.id FROM cases c WHERE {w}"
    kpi = one(conn, f"""
        SELECT COUNT(*) AS payments,
               ROUND(100.0*AVG(pm.days_late=0),1) AS on_time_pct,
               ROUND(AVG(CASE WHEN pm.days_late>0 THEN pm.days_late END),1) AS avg_days_late,
               ROUND(SUM(pm.discount_taken_eur),0) AS discount_taken
        FROM payments pm WHERE pm.case_id IN ({ids})""", p)
    disc = one(conn, f"""
        SELECT ROUND(SUM(i.discount_available_eur),0) AS available,
               ROUND(SUM(i.discount_available_eur) - COALESCE((SELECT SUM(pm.discount_taken_eur) FROM payments pm
                     WHERE pm.case_id IN ({ids})),0),0) AS lost
        FROM invoices i WHERE i.is_duplicate=0 AND i.case_id IN ({ids})""", p + p)
    kpi.update(discount_available=disc["available"], discount_lost=disc["lost"])
    kpi["discount_capture_pct"] = round(100 * (kpi["discount_taken"] or 0) / disc["available"], 1) if disc["available"] else None
    channel = rows(conn, f"""
        SELECT i.channel, COUNT(*) AS invoices,
               ROUND(MEDIAN(julianday(i.cleared_at)-julianday(i.received_at)),2) AS median_clear_days,
               ROUND(100.0*AVG(i.blocked),1) AS block_rate,
               ROUND(100.0*AVG(CASE WHEN i.discount_available_eur>0 THEN
                     (SELECT pm.discount_taken_eur>0 FROM payments pm WHERE pm.invoice_id=i.id) END),1) AS discount_capture_pct
        FROM invoices i WHERE i.is_duplicate=0 AND i.case_id IN ({ids})
        GROUP BY 1 ORDER BY invoices DESC""", p)
    monthly = rows(conn, f"""
        SELECT substr(pm.paid_at,1,7) AS month, COUNT(*) AS payments,
               ROUND(100.0*AVG(pm.days_late=0),1) AS on_time_pct,
               ROUND(SUM(pm.amount_eur),0) AS paid
        FROM payments pm WHERE pm.case_id IN ({ids}) GROUP BY 1 ORDER BY 1""", p)
    lost_by_supplier = rows(conn, f"""
        SELECT s.name AS supplier, s.discount_pct, s.discount_days, COUNT(*) AS invoices,
               ROUND(SUM(c.discount_lost_eur),0) AS lost
        FROM cases c JOIN suppliers s ON s.id=c.supplier_id
        WHERE {w} AND c.discount_lost_eur > 0 GROUP BY s.id ORDER BY lost DESC LIMIT 10""", p)
    return {"kpis": kpi, "by_channel": channel, "monthly": monthly, "discount_lost_by_supplier": lost_by_supplier}


# ---------------------------------------------------------------------------
# Suppliers
# ---------------------------------------------------------------------------
def suppliers(conn, f: Filters):
    w, p = f.where()
    return rows(conn, f"""
        SELECT s.id, s.name, s.city, s.country, s.category, s.contracted, s.e_invoicing,
               s.payment_terms_days, s.discount_pct,
               COUNT(c.id) AS cases, ROUND(SUM(c.amount_eur),0) AS spend,
               ROUND(100.0*AVG(gr.on_time),1) AS on_time_delivery_pct,
               ROUND(100.0*AVG(c.invoice_blocked),1) AS invoice_block_pct,
               ROUND(100.0*AVG(c.maverick),1) AS maverick_pct,
               ROUND(SUM(c.discount_lost_eur),0) AS discount_lost
        FROM suppliers s JOIN cases c ON c.supplier_id=s.id
        LEFT JOIN goods_receipts gr ON gr.case_id=c.id
        WHERE {w} GROUP BY s.id ORDER BY spend DESC""", p)


# ---------------------------------------------------------------------------
# Case explorer
# ---------------------------------------------------------------------------
CASE_FLAGS = {
    "maverick": "c.maverick=1", "rework": "c.rework=1", "blocked": "c.invoice_blocked=1",
    "late": "c.paid_late=1", "discount_lost": "c.discount_lost_eur>0", "duplicate": "c.duplicate_paid_eur>0",
    "happy": "c.happy_path=1",
}
CASE_SORT = {"amount": "c.amount_eur", "cycle": "c.cycle_days", "started": "c.started_at", "id": "c.id"}


def case_list(conn, f: Filters, q: str | None, flag: str | None, sort: str, desc: bool, page: int, size: int):
    w, p = f.where()
    if flag in CASE_FLAGS:
        w += " AND " + CASE_FLAGS[flag]
    if q:
        w += " AND (c.id LIKE ? OR s.name LIKE ? OR c.category LIKE ?)"
        p += [f"%{q}%"] * 3
    order = CASE_SORT.get(sort, "c.started_at") + (" DESC" if desc else " ASC")
    total = one(conn, f"SELECT COUNT(*) n FROM cases c JOIN suppliers s ON s.id=c.supplier_id WHERE {w}", p)["n"]
    items = rows(conn, f"""
        SELECT c.id, d.name AS department, c.category, s.name AS supplier, c.amount_eur, c.started_at,
               c.ended_at, c.cycle_days, c.maverick, c.rework, c.invoice_blocked, c.paid_late,
               c.discount_lost_eur, c.duplicate_paid_eur, c.happy_path,
               (SELECT COUNT(*) FROM case_notes n WHERE n.case_id=c.id) AS notes
        FROM cases c JOIN suppliers s ON s.id=c.supplier_id JOIN departments d ON d.id=c.department_id
        WHERE {w} ORDER BY {order} LIMIT ? OFFSET ?""", p + [size, (page - 1) * size])
    return {"total": total, "page": page, "size": size, "items": items}


def case_detail(conn, case_id: str):
    c = one(conn, """
        SELECT c.*, d.name AS department, d.cost_center, s.name AS supplier, s.contracted, s.e_invoicing,
               s.payment_terms_days, s.discount_pct, s.discount_days
        FROM cases c JOIN departments d ON d.id=c.department_id JOIN suppliers s ON s.id=c.supplier_id
        WHERE c.id=?""", (case_id,))
    if not c:
        return None
    events = rows(conn, """
        SELECT activity, ts, resource,
               ROUND((julianday(ts) - julianday(LAG(ts) OVER (ORDER BY ts, id)))*24, 1) AS hours_since_prev
        FROM event_log WHERE case_id=? ORDER BY ts, id""", (case_id,))
    docs = {
        "requisition": one(conn, "SELECT r.*, e.name AS requester FROM requisitions r JOIN employees e ON e.id=r.requester_id WHERE case_id=?", (case_id,)),
        "approvals": rows(conn, "SELECT a.level, e.name AS approver, a.requested_at, a.decided_at, a.decision, ROUND(a.wait_hours/24.0,2) AS wait_days FROM approvals a JOIN employees e ON e.id=a.approver_id WHERE case_id=? ORDER BY a.requested_at", (case_id,)),
        "purchase_order": one(conn, "SELECT po.*, e.name AS buyer FROM purchase_orders po JOIN employees e ON e.id=po.buyer_id WHERE case_id=?", (case_id,)),
        "goods_receipt": one(conn, "SELECT * FROM goods_receipts WHERE case_id=?", (case_id,)),
        "invoices": rows(conn, "SELECT * FROM invoices WHERE case_id=? ORDER BY received_at", (case_id,)),
        "payments": rows(conn, "SELECT * FROM payments WHERE case_id=? ORDER BY paid_at", (case_id,)),
    }
    notes = rows(conn, "SELECT * FROM case_notes WHERE case_id=? ORDER BY created_at DESC", (case_id,))
    return {"case": c, "events": events, "documents": docs, "notes": notes}
