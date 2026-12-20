"""TO-BE What-if simulator.

Each lever is evaluated against the ACTUAL 2025 event data. The output is a
business-case style estimate: annual savings (EUR), effort hours freed,
cycle time saved, and the payback period. Every assumption is passed in
explicitly and returned with the result, so the estimate can be traced.
"""
from __future__ import annotations

from .db import one

DEFAULT_ASSUMPTIONS = {
    "hourly_cost_eur": 62.0,             # fully-loaded cost of an office FTE hour
    "minutes_per_approval": 9.0,         # reading, checking budget, approving
    "off_contract_premium_pct": 8.0,     # price premium of maverick / off-contract buying
    "maverick_handling_eur": 45.0,       # extra AP + buyer effort per PO-less invoice
    "cost_paper_invoice_eur": 14.5,
    "cost_pdf_invoice_eur": 9.2,
    "cost_e_invoice_eur": 3.1,
    "duplicate_recovery_pct": 95.0,      # share of duplicate payments a detection rule prevents
    "implementation_cost_eur": 120000.0,
}

DEFAULT_LEVERS = {
    "auto_approve_threshold": 1000,      # catalog orders below this skip approval
    "l2_threshold": 10000,               # raise Level-2 approval threshold from 1,000 to X
    "maverick_reduction_pct": 60,
    "einvoice_adoption_pct": 50,         # share of paper/PDF invoices converted to e-invoices
    "discount_capture_pct": 70,          # share of currently lost discounts recovered
    "duplicate_detection": True,
}


def baseline(conn):
    return one(conn, """
        SELECT (SELECT COUNT(*) FROM cases) AS cases,
               (SELECT COUNT(*) FROM approvals) AS approvals,
               (SELECT ROUND(SUM(amount_eur),0) FROM cases WHERE maverick=1) AS maverick_spend,
               (SELECT COUNT(*) FROM cases WHERE maverick=1) AS maverick_cases,
               (SELECT COUNT(*) FROM invoices WHERE channel='Paper' AND is_duplicate=0) AS paper_invoices,
               (SELECT COUNT(*) FROM invoices WHERE channel='PDF E-Mail' AND is_duplicate=0) AS pdf_invoices,
               (SELECT ROUND(SUM(discount_lost_eur),0) FROM cases) AS discount_lost,
               (SELECT ROUND(SUM(duplicate_paid_eur),0) FROM cases) AS duplicate_paid,
               (SELECT ROUND(MEDIAN(cycle_days),1) FROM cases) AS median_cycle_days""")


def simulate(conn, levers: dict, assumptions: dict):
    L = {**DEFAULT_LEVERS, **(levers or {})}
    A = {**DEFAULT_ASSUMPTIONS, **(assumptions or {})}
    rate = A["hourly_cost_eur"]
    res = []

    # 1) Auto-approval of low-value catalog orders --------------------------
    t = float(L["auto_approve_threshold"])
    r = one(conn, """
        SELECT COUNT(DISTINCT a.case_id) cases, COUNT(*) approvals,
               COALESCE(MEDIAN(x.total_wait),0) med_days, COALESCE(SUM(a.decision='Rejected'),0) rejected
        FROM approvals a JOIN cases c ON c.id=a.case_id JOIN purchase_orders po ON po.case_id=c.id
        JOIN (SELECT case_id, SUM(wait_hours)/24.0 total_wait FROM approvals GROUP BY case_id) x ON x.case_id=c.id
        WHERE po.catalog_item=1 AND c.amount_eur < ?""", (t,))
    hours = r["approvals"] * A["minutes_per_approval"] / 60
    res.append({"lever": "Auto-approve catalog orders", "key": "auto_approve",
                "detail": f"{r['cases']:,} catalog orders < €{t:,.0f} skip {r['approvals']:,} approvals "
                          f"(only {r['rejected']} were ever rejected)",
                "annual_eur": round(hours * rate), "hours": round(hours), "cases": r["cases"],
                "days_saved_median": round(r["med_days"], 1)})

    # 2) Raise Level-2 threshold -------------------------------------------
    t2 = float(L["l2_threshold"])
    r = one(conn, """
        SELECT COUNT(*) approvals, COALESCE(MEDIAN(a.wait_hours)/24.0,0) med_days
        FROM approvals a JOIN cases c ON c.id=a.case_id
        WHERE a.level=2 AND c.amount_eur < ?""", (t2,))
    hours = r["approvals"] * A["minutes_per_approval"] / 60
    res.append({"lever": "Raise Level-2 approval threshold", "key": "l2_threshold",
                "detail": f"{r['approvals']:,} Level-2 approvals for orders < €{t2:,.0f} no longer needed",
                "annual_eur": round(hours * rate), "hours": round(hours), "cases": r["approvals"],
                "days_saved_median": round(r["med_days"], 1)})

    # 3) Maverick buying reduction -----------------------------------------
    b = baseline(conn)
    share = L["maverick_reduction_pct"] / 100
    eur = b["maverick_spend"] * share * A["off_contract_premium_pct"] / 100 + b["maverick_cases"] * share * A["maverick_handling_eur"]
    res.append({"lever": "Reduce maverick buying (No PO, No Pay)", "key": "maverick",
                "detail": f"{share:.0%} of €{b['maverick_spend']:,.0f} PO-less spend moved onto contracts",
                "annual_eur": round(eur), "hours": round(b["maverick_cases"] * share * A["maverick_handling_eur"] / rate),
                "cases": round(b["maverick_cases"] * share), "days_saved_median": None})

    # 4) E-invoicing adoption ----------------------------------------------
    s = L["einvoice_adoption_pct"] / 100
    eur = (b["paper_invoices"] * (A["cost_paper_invoice_eur"] - A["cost_e_invoice_eur"]) +
           b["pdf_invoices"] * (A["cost_pdf_invoice_eur"] - A["cost_e_invoice_eur"])) * s
    clear = one(conn, """
        SELECT MEDIAN(CASE WHEN channel!='E-Invoice' THEN julianday(cleared_at)-julianday(received_at) END) -
               MEDIAN(CASE WHEN channel='E-Invoice' THEN julianday(cleared_at)-julianday(received_at) END) d
        FROM invoices WHERE is_duplicate=0 AND blocked=0""")["d"] or 0
    res.append({"lever": "E-invoicing (XRechnung / ZUGFeRD)", "key": "einvoice",
                "detail": f"{s:.0%} of {b['paper_invoices'] + b['pdf_invoices']:,} paper/PDF invoices become structured e-invoices",
                "annual_eur": round(eur), "hours": round(eur / rate),
                "cases": round((b["paper_invoices"] + b["pdf_invoices"]) * s), "days_saved_median": round(clear, 1)})

    # 5) Discount capture --------------------------------------------------
    s = L["discount_capture_pct"] / 100
    res.append({"lever": "Capture early-payment discounts", "key": "discount",
                "detail": f"Recover {s:.0%} of €{b['discount_lost']:,.0f} discounts lost in 2025",
                "annual_eur": round(b["discount_lost"] * s), "hours": 0, "cases": None, "days_saved_median": None})

    # 6) Duplicate detection ----------------------------------------------
    if L["duplicate_detection"]:
        res.append({"lever": "Duplicate-invoice detection", "key": "duplicate",
                    "detail": f"Block {A['duplicate_recovery_pct']:.0f}% of €{b['duplicate_paid']:,.0f} paid twice",
                    "annual_eur": round(b["duplicate_paid"] * A["duplicate_recovery_pct"] / 100), "hours": 0,
                    "cases": None, "days_saved_median": None})

    total = sum(x["annual_eur"] for x in res)
    hours = sum(x["hours"] for x in res)
    impl = A["implementation_cost_eur"]
    return {
        "levers": res,
        "total_annual_eur": total,
        "hours_freed": hours,
        "fte_freed": round(hours / 1600, 2),
        "payback_months": round(12 * impl / total, 1) if total else None,
        "three_year_roi_pct": round(100 * (3 * total - impl) / impl, 0) if impl else None,
        "baseline": b,
        "inputs": {"levers": L, "assumptions": A},
    }
