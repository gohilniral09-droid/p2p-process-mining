"""Synthetic Procure-to-Pay data generator for P2P Lens.

Creates one year (2025) of purchasing activity for a FICTIONAL German
mid-sized manufacturer, "Nordwerk Industrietechnik GmbH". All names are
invented. The data is synthetic, but it is built to behave like a real P2P
process, with the typical problems a Business Analyst finds in one:

* an approval bottleneck (Engineering department heads, a single Level-2 approver)
* maverick buying: invoices arriving with no PO, POs raised after the fact
* invoice blocks from price and quantity variances (3-way match failures)
* slow manual invoice handling for paper and PDF invoices compared with e-invoices
* early-payment discounts (Skonto) that are lost
* duplicate invoices, some of them paid twice

Run:  python -m backend.generate_data          (from the project root)
"""
from __future__ import annotations

import json
import math
import random
from collections import defaultdict
from datetime import date, datetime, timedelta

from . import db

SEED = 42
N_CASES = 3400
YEAR = 2025

rng = random.Random(SEED)

# --------------------------------------------------------------------------
# Activities (the process-mining vocabulary)
# --------------------------------------------------------------------------
A_PR = "Create Purchase Requisition"
A_AP = {1: "Approve PR (Level 1)", 2: "Approve PR (Level 2)", 3: "Approve PR (Level 3)"}
A_REJ = "Reject PR"
A_REWORK = "Rework PR"
A_PO = "Create Purchase Order"
A_SEND = "Send PO to Supplier"
A_GR = "Record Goods Receipt"
A_INV = "Receive Invoice"
A_BLOCK = "Block Invoice"
A_UNBLOCK = "Resolve Invoice Block"
A_CLEAR = "Clear Invoice"
A_PAY = "Pay Invoice"
A_DUP_REJ = "Reject Duplicate Invoice"

# --------------------------------------------------------------------------
# Master data configuration
# --------------------------------------------------------------------------
CATEGORIES = {
    # name: (median amount EUR, lognormal sigma, catalog probability)
    "Raw Materials": (6500, 1.0, 0.05),
    "MRO Spare Parts": (850, 1.0, 0.55),
    "IT Hardware": (2200, 0.9, 0.50),
    "Software & Licenses": (3800, 1.1, 0.10),
    "Facility Services": (1800, 0.9, 0.05),
    "Marketing Services": (4200, 1.0, 0.02),
    "Logistics & Freight": (1600, 0.8, 0.05),
    "Office Supplies": (180, 0.7, 0.90),
    "Professional Services": (7500, 0.9, 0.02),
}

DEPARTMENTS = {
    # name: (cost center, budget EUR, case weight, maverick prob, L1 approval median days, category mix)
    "Production": ("CC-1100", 9_500_000, 0.28, 0.04, 1.2,
                   {"Raw Materials": .60, "MRO Spare Parts": .20, "Logistics & Freight": .10,
                    "Professional Services": .05, "Office Supplies": .05}),
    "Maintenance": ("CC-1200", 2_100_000, 0.18, 0.08, 1.0,
                    {"MRO Spare Parts": .70, "Raw Materials": .10, "Facility Services": .10, "Office Supplies": .10}),
    "Engineering": ("CC-1300", 2_600_000, 0.12, 0.07, 3.4,
                    {"IT Hardware": .20, "Software & Licenses": .30, "Professional Services": .30,
                     "Raw Materials": .10, "Office Supplies": .10}),
    "IT": ("CC-1400", 1_900_000, 0.10, 0.12, 1.4,
           {"IT Hardware": .45, "Software & Licenses": .45, "Professional Services": .10}),
    "Facilities": ("CC-1500", 1_200_000, 0.10, 0.22, 1.8,
                   {"Facility Services": .60, "MRO Spare Parts": .20, "Office Supplies": .20}),
    "Marketing": ("CC-1600", 900_000, 0.07, 0.27, 2.0,
                  {"Marketing Services": .70, "Professional Services": .15, "Office Supplies": .15}),
    "Logistics": ("CC-1700", 1_400_000, 0.10, 0.06, 0.9,
                  {"Logistics & Freight": .80, "Office Supplies": .10, "MRO Spare Parts": .10}),
    "HR": ("CC-1800", 600_000, 0.05, 0.10, 1.6,
           {"Professional Services": .50, "Office Supplies": .30, "Software & Licenses": .20}),
    # support functions (no requisitions of their own in this dataset)
    "Procurement": ("CC-9100", 0, 0.0, 0.0, 0, {}),
    "Finance": ("CC-9200", 0, 0.0, 0.0, 0, {}),
}

FIRST = ["Anna", "Lukas", "Sophie", "Jonas", "Lea", "Felix", "Marie", "Paul", "Laura", "Leon", "Julia",
         "Maximilian", "Hannah", "Tim", "Lena", "Jan", "Sarah", "Niklas", "Katharina", "David", "Clara",
         "Moritz", "Johanna", "Simon", "Elena", "Tobias", "Miriam", "Florian", "Nina", "Stefan", "Carla",
         "Markus", "Ines", "Matthias", "Vanessa", "Andreas", "Theresa", "Daniel", "Franziska", "Philipp",
         "Ayşe", "Mehmet", "Priya", "Arjun", "Olena", "Tomasz", "Giulia", "Marco"]
LAST = ["Brandt", "Kessler", "Vogel", "Hartmann", "Lorenz", "Seidel", "Engel", "Krüger", "Albrecht",
        "Busch", "Franke", "Graf", "Haas", "Jansen", "Keller", "Lindner", "Möller", "Naumann", "Ott",
        "Pohl", "Reuter", "Sauer", "Thiel", "Ulrich", "Voigt", "Winkler", "Ziegler", "Baumann",
        "Dietrich", "Ernst", "Fuchs", "Gerber", "Horn", "Jäger", "Kraus", "Lang", "Marx", "Nowak",
        "Yilmaz", "Sharma", "Kowalski", "Rossi", "Shevchenko", "Arslan"]

SUPPLIER_STEMS = {
    "Raw Materials": ["Stahlhandel", "Metallwerk", "Aluguss", "Kunststofftechnik", "Rohstoff", "Blechbearbeitung", "Profilstahl"],
    "MRO Spare Parts": ["Industriebedarf", "Antriebstechnik", "Lagertechnik", "Werkzeugbau", "Hydraulik", "Normteile", "Dichtungstechnik"],
    "IT Hardware": ["IT-Systeme", "Computerhandel", "Netzwerktechnik", "Hardware Solutions", "Datentechnik"],
    "Software & Licenses": ["Software", "Digital Solutions", "Cloud Services", "Lizenzservice", "CAD Systems"],
    "Facility Services": ["Gebäudeservice", "Reinigungsdienst", "Haustechnik", "Facility Management", "Gartenpflege", "Sicherheitsdienst"],
    "Marketing Services": ["Werbeagentur", "Messebau", "Druckerei", "Media", "Kommunikation", "Eventagentur"],
    "Logistics & Freight": ["Spedition", "Logistik", "Transporte", "Kurierdienst", "Frachtservice"],
    "Office Supplies": ["Bürobedarf", "Office Supplies", "Papierhandel", "Büroeinrichtung"],
    "Professional Services": ["Consulting", "Ingenieurbüro", "Unternehmensberatung", "Personalservice", "Steuerberatung", "Prüftechnik"],
}
SUPPLIER_PREFIX = ["Alpen", "Franken", "Main", "Rhein", "Donau", "Nord", "Süd", "Ost", "West", "Isar", "Weser",
                   "Altmühl", "Tauber", "Elbe", "Neckar", "Spree", "Saale", "Mosel", "Inn", "Lech"]
LEGAL = ["GmbH", "GmbH & Co. KG", "AG", "KG", "e.K.", "s.r.o.", "Sp. z o.o.", "B.V.", "GmbH"]
CITIES = [("Nürnberg", "DE"), ("Ansbach", "DE"), ("München", "DE"), ("Stuttgart", "DE"), ("Frankfurt am Main", "DE"),
          ("Würzburg", "DE"), ("Augsburg", "DE"), ("Regensburg", "DE"), ("Erlangen", "DE"), ("Köln", "DE"),
          ("Hamburg", "DE"), ("Leipzig", "DE"), ("Ulm", "DE"), ("Linz", "AT"), ("Salzburg", "AT"),
          ("Zürich", "CH"), ("Plzeň", "CZ"), ("Wrocław", "PL"), ("Eindhoven", "NL")]


# --------------------------------------------------------------------------
# Time helpers
# --------------------------------------------------------------------------
def lognorm_days(median: float, sigma: float = 0.8) -> float:
    return median * math.exp(rng.gauss(0, sigma))


def season_factor(d: datetime) -> float:
    if d.month == 8:
        return 1.55                      # summer holidays
    if d.month == 12 and d.day >= 15:
        return 1.75                      # year-end
    if d.month == 1 and d.day <= 7:
        return 1.4
    return 1.0


def to_workday(d: datetime) -> datetime:
    """Move a timestamp into office hours on a working day (Mon–Fri, 08–18)."""
    if d.hour < 8:
        d = d.replace(hour=8, minute=rng.randint(0, 59))
    elif d.hour >= 18:
        d = (d + timedelta(days=1)).replace(hour=8, minute=rng.randint(0, 59))
    while d.weekday() >= 5:
        d = (d + timedelta(days=1)).replace(hour=8 + rng.randint(0, 2), minute=rng.randint(0, 59))
    return d


def after(d: datetime, days: float, work=True) -> datetime:
    out = d + timedelta(days=max(days, 0.01))
    return to_workday(out) if work else out


def next_pay_run(d: datetime) -> datetime:
    """Payment runs happen Tuesday and Friday at 10:00."""
    cur = d.replace(hour=10, minute=0, second=0, microsecond=0)
    if cur < d:
        cur += timedelta(days=1)
    while cur.weekday() not in (1, 4):
        cur += timedelta(days=1)
    return cur


def last_pay_run_on_or_before(d: datetime) -> datetime:
    cur = d.replace(hour=10, minute=0, second=0, microsecond=0)
    while cur.weekday() not in (1, 4):
        cur -= timedelta(days=1)
    return cur


def iso(d: datetime | None) -> str | None:
    return d.strftime("%Y-%m-%d %H:%M:%S") if d else None


def wchoice(mapping: dict):
    keys = list(mapping)
    return rng.choices(keys, weights=[mapping[k] for k in keys])[0]


def unique_name(used: set) -> str:
    while True:
        n = f"{rng.choice(FIRST)} {rng.choice(LAST)}"
        if n not in used:
            used.add(n)
            return n


# --------------------------------------------------------------------------
# Generation
# --------------------------------------------------------------------------
def build_master(conn):
    dept_ids = {}
    for i, (name, cfg) in enumerate(DEPARTMENTS.items(), start=1):
        conn.execute("INSERT INTO departments VALUES (?,?,?,?)", (i, name, cfg[0], cfg[1]))
        dept_ids[name] = i

    used: set[str] = set()
    emp = defaultdict(list)          # role key -> list of (id, name)
    eid = 0

    def add(name, role, dept, limit=None):
        nonlocal eid
        eid += 1
        conn.execute("INSERT INTO employees VALUES (?,?,?,?,?)", (eid, name, role, dept_ids[dept], limit))
        return eid, name

    for dept, cfg in DEPARTMENTS.items():
        if cfg[2] == 0:
            continue
        emp[("L1", dept)].append(add(unique_name(used), "Approver L1 (Head of Department)", dept, 1000))
        for _ in range(4):
            emp[("REQ", dept)].append(add(unique_name(used), "Requester", dept))
    emp["L2"].append(add(unique_name(used), "Approver L2 (Head of Procurement)", "Procurement", 10000))
    emp["L2b"].append(add(unique_name(used), "Approver L2 (Deputy, Procurement)", "Procurement", 10000))
    emp["L3"].append(add(unique_name(used), "Approver L3 (CFO)", "Finance", None))
    for _ in range(5):
        emp["BUYER"].append(add(unique_name(used), "Buyer", "Procurement"))
    for _ in range(4):
        emp["AP"].append(add(unique_name(used), "AP Clerk", "Finance"))

    suppliers = defaultdict(list)   # category -> list of supplier dicts
    sid = 0
    names = set()
    for cat, stems in SUPPLIER_STEMS.items():
        n = rng.randint(6, 8)
        for _ in range(n):
            while True:
                nm = f"{rng.choice(SUPPLIER_PREFIX)} {rng.choice(stems)} {rng.choice(LEGAL)}"
                if nm not in names:
                    names.add(nm)
                    break
            sid += 1
            city, country = rng.choice(CITIES[:13]) if rng.random() < 0.78 else rng.choice(CITIES[13:])
            terms = rng.choices([14, 30, 45, 60], weights=[15, 50, 20, 15])[0]
            disc_pct, disc_days = (0.0, 0)
            if rng.random() < 0.42:
                disc_pct, disc_days = rng.choice([(2.0, 10), (3.0, 14), (2.0, 14)])
            s = dict(id=sid, name=nm, city=city, country=country, category=cat,
                     contracted=1 if rng.random() < 0.65 else 0, payment_terms_days=terms,
                     discount_pct=disc_pct, discount_days=disc_days,
                     e_invoicing=1 if rng.random() < 0.33 else 0,
                     avg_lead_time_days=round(rng.uniform(3, 21), 1),
                     # hidden behavioural trait (not stored): how often their invoices mismatch
                     _variance_factor=rng.choice([0.5, 0.8, 1.0, 1.0, 1.3, 2.2, 3.0]))
            conn.execute(
                "INSERT INTO suppliers VALUES (:id,:name,:city,:country,:category,:contracted,"
                ":payment_terms_days,:discount_pct,:discount_days,:e_invoicing,:avg_lead_time_days)", s)
            suppliers[cat].append(s)
        # every category needs at least one contracted and one non-contracted supplier
        if not any(s["contracted"] for s in suppliers[cat]):
            suppliers[cat][0]["contracted"] = 1
            conn.execute("UPDATE suppliers SET contracted=1 WHERE id=?", (suppliers[cat][0]["id"],))
        if all(s["contracted"] for s in suppliers[cat]):
            suppliers[cat][-1]["contracted"] = 0
            conn.execute("UPDATE suppliers SET contracted=0 WHERE id=?", (suppliers[cat][-1]["id"],))
    return dept_ids, emp, suppliers


def random_start() -> datetime:
    start = datetime(YEAR, 1, 2)
    while True:
        d = start + timedelta(days=rng.uniform(0, 347), hours=rng.uniform(0, 9))
        # mild seasonality in demand: more requisitions in Q1/Q4
        w = 1.0 + 0.25 * math.cos((d.timetuple().tm_yday / 365) * 2 * math.pi)
        if rng.random() < w / 1.25:
            return to_workday(d.replace(hour=8 + rng.randint(0, 8), minute=rng.randint(0, 59)))


def generate(conn):
    dept_ids, emp, suppliers = build_master(conn)
    dept_names = [d for d, c in DEPARTMENTS.items() if c[2] > 0]
    dept_weights = [DEPARTMENTS[d][2] for d in dept_names]

    ev_rows, case_rows, pr_rows, appr_rows, po_rows, gr_rows, inv_rows, pay_rows = ([] for _ in range(8))
    po_counter = 4500000000
    inv_counter = 0

    for n in range(1, N_CASES + 1):
        case_id = f"C-{n:06d}"
        dept = rng.choices(dept_names, weights=dept_weights)[0]
        _, budget, _, mav_p, l1_median, mix = DEPARTMENTS[dept]
        cat = wchoice(mix)
        med, sig, cat_p = CATEGORIES[cat]
        amount = round(min(med * math.exp(rng.gauss(0, sig)), 250_000), 2)
        amount = max(amount, 12.0)
        maverick = rng.random() < mav_p
        contracted = [s for s in suppliers[cat] if s["contracted"]]
        other = [s for s in suppliers[cat] if not s["contracted"]]
        if maverick:
            supplier = rng.choice(other) if rng.random() < 0.75 else rng.choice(contracted)
        else:
            supplier = rng.choice(contracted) if rng.random() < 0.9 else rng.choice(other)
        catalog = (not maverick) and rng.random() < cat_p
        requester = rng.choice(emp[("REQ", dept)])
        buyer = rng.choice(emp["BUYER"])
        ap = rng.choice(emp["AP"])
        events: list[tuple[str, datetime, str]] = []

        def ev(act, t, who):
            events.append((act, t, who))

        start = random_start()
        levels = 1 if amount < 1000 else (2 if amount < 10000 else 3)
        rework = 0
        pr_id = None
        retro = 0

        if not maverick:
            # ---------------- Requisition & approval ----------------
            pr_id = f"PR-{YEAR}-{n:06d}"
            t = start
            ev(A_PR, t, requester[1])
            rejected_once = False
            lvl = 1
            while lvl <= levels:
                if lvl == 1:
                    approver = emp[("L1", dept)][0]
                    median = l1_median
                elif lvl == 2:
                    approver = emp["L2"][0] if rng.random() < 0.85 else emp["L2b"][0]
                    median = 2.6
                else:
                    approver = emp["L3"][0]
                    median = 4.5
                if catalog and lvl == 1:
                    median *= 0.6
                wait = lognorm_days(median * season_factor(t), 0.75)
                decided = after(t, wait)
                # low-value catalog items are (almost) never rejected: the approval adds wait, not control
                p_reject = 0.006 if (catalog and amount < 1000) else 0.06
                reject = (not rejected_once) and rng.random() < p_reject
                appr_rows.append((case_id, pr_id, lvl, approver[0], iso(t), iso(decided),
                                  "Rejected" if reject else "Approved", round((decided - t).total_seconds() / 3600, 2)))
                if reject:
                    rejected_once = True
                    rework = 1
                    ev(A_REJ, decided, approver[1])
                    t = after(decided, lognorm_days(1.8, 0.6))
                    ev(A_REWORK, t, requester[1])
                    lvl = 1
                    continue
                ev(A_AP[lvl], decided, approver[1])
                t = decided
                lvl += 1
            pr_rows.append((pr_id, case_id, dept_ids[dept], requester[0], cat,
                            f"{cat} – {dept} request", amount, iso(start),
                            "Rejected-Reworked" if rework else "Approved"))

            # ---------------- Purchase order ----------------
            po_counter += 1
            po_id = f"PO-{po_counter}"
            po_t = after(t, lognorm_days(0.15 if catalog else 1.3, 0.7))
            ev(A_PO, po_t, "SYSTEM (Catalog)" if catalog else buyer[1])
            sent = po_t + timedelta(minutes=5) if catalog else after(po_t, lognorm_days(0.25, 0.6))
            ev(A_SEND, sent, "SYSTEM (Catalog)" if catalog else buyer[1])
            promised = sent + timedelta(days=supplier["avg_lead_time_days"])
            actual_lead = supplier["avg_lead_time_days"] * math.exp(rng.gauss(0.05, 0.35))
            gr_t = after(sent, actual_lead)
            on_time = 1 if gr_t <= promised + timedelta(days=1) else 0
            ev(A_GR, gr_t, requester[1])
            po_rows.append((po_id, case_id, pr_id, supplier["id"], buyer[0], iso(po_t), iso(sent), amount,
                            int(catalog), iso(promised), 0))
            gr_rows.append((po_id, case_id, iso(gr_t), on_time))

            # ---------------- Invoice ----------------
            inv_received = after(gr_t, rng.gauss(2.5, 4.0))
            inv_received = max(inv_received, after(sent, 1))
        else:
            # ---------------- Maverick: goods ordered by phone/e-mail, invoice first ----------------
            po_counter += 1
            po_id = f"PO-{po_counter}"
            inv_received = start
            gr_t = None

        inv_counter += 1
        inv_id = f"INV-{YEAR}-{inv_counter:06d}"
        if supplier["e_invoicing"] and rng.random() < 0.9:
            channel = "E-Invoice"
        else:
            channel = "PDF E-Mail" if rng.random() < 0.65 else "Paper"
        transit = {"E-Invoice": 0.05, "PDF E-Mail": 0.6, "Paper": 3.2}[channel]
        inv_date = inv_received - timedelta(days=transit * rng.uniform(0.6, 1.4))
        inv_amount = amount
        ev(A_INV, inv_received, ap[1])

        blocked = 0
        unblock_t = None
        if maverick:
            match = "No PO"
            blocked = 1
            ev(A_BLOCK, after(inv_received, lognorm_days(0.3, 0.5)), ap[1])
            retro = 1
            po_t = after(inv_received, lognorm_days(5.0, 0.7))
            ev(A_PO, po_t, buyer[1])
            gr_t = after(po_t, lognorm_days(0.8, 0.6))
            ev(A_GR, gr_t, requester[1])
            po_rows.append((po_id, case_id, None, supplier["id"], buyer[0], iso(po_t), None, amount, 0, None, 1))
            gr_rows.append((po_id, case_id, iso(gr_t), 1))
            unblock_t = after(gr_t, lognorm_days(0.6, 0.5))
            ev(A_UNBLOCK, unblock_t, ap[1])
            clear_t = after(unblock_t, lognorm_days(0.3, 0.5))
        else:
            vf = supplier["_variance_factor"]
            r = rng.random()
            p_price = 0.055 * vf
            p_qty = (0.06 if cat == "Raw Materials" else 0.03) * vf
            if r < p_price:
                match = "Price Variance"
                inv_amount = round(amount * (1 + rng.uniform(0.02, 0.12)), 2)
            elif r < p_price + p_qty:
                match = "Quantity Variance"
                inv_amount = round(amount * rng.choice([0.5, 0.8, 1.1, 1.2]), 2)
            else:
                match = "Matched"
            ready = max(inv_received, gr_t)
            if match != "Matched":
                blocked = 1
                b_t = after(ready, lognorm_days(0.2, 0.5))
                ev(A_BLOCK, b_t, ap[1])
                unblock_t = after(b_t, lognorm_days(6.5, 0.7))
                ev(A_UNBLOCK, unblock_t, buyer[1])
                clear_t = after(unblock_t, lognorm_days(0.3, 0.5))
            else:
                handling = {"E-Invoice": 0.35, "PDF E-Mail": 2.2, "Paper": 4.6}[channel]
                clear_t = after(ready, lognorm_days(handling, 0.6))
        ev(A_CLEAR, clear_t, "SYSTEM (Auto-Match)" if (channel == "E-Invoice" and not blocked) else ap[1])

        # ---------------- Payment ----------------
        due = inv_date + timedelta(days=supplier["payment_terms_days"])
        disc_deadline = inv_date + timedelta(days=supplier["discount_days"]) if supplier["discount_pct"] else None
        disc_avail = round(inv_amount * supplier["discount_pct"] / 100, 2) if supplier["discount_pct"] else 0.0
        disc_taken = 0.0
        pay_t = None
        if disc_deadline and clear_t <= disc_deadline - timedelta(days=1) and rng.random() < 0.85:
            cand = last_pay_run_on_or_before(disc_deadline)
            if cand >= clear_t:
                pay_t = cand
                disc_taken = disc_avail
        if pay_t is None:
            if clear_t <= due - timedelta(days=1):
                pay_t = last_pay_run_on_or_before(due)
                if pay_t < clear_t:
                    pay_t = next_pay_run(clear_t)
            else:
                pay_t = next_pay_run(clear_t)
        if rng.random() < 0.04:                      # liquidity hold / manual payment block
            pay_t = next_pay_run(pay_t + timedelta(days=rng.uniform(7, 14)))
        days_late = max(0, (pay_t.date() - due.date()).days)
        ev(A_PAY, pay_t, "SYSTEM (Payment Run)")
        inv_rows.append(dict(id=inv_id, case_id=case_id, po_id=po_id, supplier_id=supplier["id"],
                             supplier_invoice_no=f"RE-{rng.randint(10000, 99999)}", invoice_date=iso(inv_date),
                             received_at=iso(inv_received), channel=channel, amount_eur=inv_amount,
                             match_status=match, blocked=blocked, block_resolved_at=iso(unblock_t),
                             cleared_at=iso(clear_t), due_date=iso(due), discount_deadline=iso(disc_deadline),
                             discount_available_eur=disc_avail, is_duplicate=0, duplicate_of=None,
                             duplicate_caught=None))
        pay_rows.append((inv_id, case_id, iso(pay_t), round(inv_amount - disc_taken, 2), disc_taken, days_late))

        # ---------------- Duplicate invoice (supplier re-sends) ----------------
        dup_paid = 0.0
        if rng.random() < 0.013:
            inv_counter += 1
            dup_id = f"INV-{YEAR}-{inv_counter:06d}"
            dup_t = after(inv_received, rng.uniform(5, 25))
            ev(A_INV, dup_t, ap[1])
            caught = rng.random() < 0.7
            dup_inv = dict(inv_rows[-1])
            dup_inv.update(id=dup_id, received_at=iso(dup_t), is_duplicate=1, duplicate_of=inv_id,
                           duplicate_caught=int(caught), discount_available_eur=0,
                           supplier_invoice_no=dup_inv["supplier_invoice_no"].replace("RE-", rng.choice(["RE", "RE ", "R-"])),
                           blocked=0, block_resolved_at=None, match_status="Matched")
            if caught:
                rej_t = after(dup_t, lognorm_days(1.5, 0.5))
                ev(A_DUP_REJ, rej_t, ap[1])
                dup_inv["cleared_at"] = None
            else:
                c2 = after(dup_t, lognorm_days(1.5, 0.5))
                ev(A_CLEAR, c2, ap[1])
                p2 = next_pay_run(c2)
                ev(A_PAY, p2, "SYSTEM (Payment Run)")
                dup_inv["cleared_at"] = iso(c2)
                pay_rows.append((dup_id, case_id, iso(p2), inv_amount, 0.0, 0))
                dup_paid = inv_amount
            inv_rows.append(dup_inv)

        # ---------------- Case summary & event log ----------------
        events.sort(key=lambda e: e[1])
        variant = " > ".join(e[0] for e in events)
        end = events[-1][1]
        cycle = (end - events[0][1]).total_seconds() / 86400
        disc_lost = round(disc_avail - disc_taken, 2)
        happy = int(not maverick and not rework and not blocked and days_late == 0 and dup_paid == 0
                    and A_DUP_REJ not in variant)
        case_rows.append((case_id, dept_ids[dept], cat, supplier["id"], amount, iso(events[0][1]), iso(end),
                          round(cycle, 2), int(maverick), 0 if maverick else levels, rework, blocked,
                          int(days_late > 0), disc_lost, dup_paid, variant, happy))
        for act, t, who in events:
            ev_rows.append((case_id, act, iso(t), who, dept))

    conn.executemany("INSERT INTO cases VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", case_rows)
    conn.executemany("INSERT INTO requisitions VALUES (?,?,?,?,?,?,?,?,?)", pr_rows)
    conn.executemany("INSERT INTO approvals (case_id, requisition_id, level, approver_id, requested_at, decided_at,"
                     " decision, wait_hours) VALUES (?,?,?,?,?,?,?,?)", appr_rows)
    conn.executemany("INSERT INTO purchase_orders VALUES (?,?,?,?,?,?,?,?,?,?,?)", po_rows)
    conn.executemany("INSERT INTO goods_receipts (po_id, case_id, received_at, on_time) VALUES (?,?,?,?)", gr_rows)
    conn.executemany(
        "INSERT INTO invoices VALUES (:id,:case_id,:po_id,:supplier_id,:supplier_invoice_no,:invoice_date,"
        ":received_at,:channel,:amount_eur,:match_status,:blocked,:block_resolved_at,:cleared_at,:due_date,"
        ":discount_deadline,:discount_available_eur,:is_duplicate,:duplicate_of,:duplicate_caught)", inv_rows)
    conn.executemany("INSERT INTO payments (invoice_id, case_id, paid_at, amount_eur, discount_taken_eur, days_late)"
                     " VALUES (?,?,?,?,?,?)", pay_rows)
    conn.executemany("INSERT INTO event_log (case_id, activity, ts, resource, department) VALUES (?,?,?,?,?)", ev_rows)
    conn.commit()
    return len(case_rows), len(ev_rows)


# --------------------------------------------------------------------------
# Analyst workspace seed: a starting improvement backlog based on the data
# --------------------------------------------------------------------------
def seed_workspace(conn):
    q = lambda sql: conn.execute(sql).fetchone()[0] or 0
    lost_disc = q("SELECT SUM(discount_lost_eur) FROM cases")
    dup_paid = q("SELECT SUM(duplicate_paid_eur) FROM cases")
    mav_spend = q("SELECT SUM(amount_eur) FROM cases WHERE maverick=1")
    paper = q("SELECT COUNT(*) FROM invoices WHERE channel IN ('Paper','PDF E-Mail')")
    now = datetime(2026, 1, 15, 9, 0).strftime("%Y-%m-%d %H:%M:%S")
    items = [
        ("Auto-approve catalog orders below €1,000",
         "Low-value catalog requisitions wait days for a Head-of-Department approval that is almost never rejected.",
         "Configure a workflow rule: catalog items < €1,000 within cost-centre budget skip Level-1 approval; monthly post-hoc review.",
         "Approval", "Median PR→PO lead time (days)", 38000, "S", "Must", "Approved", "Head of Procurement"),
        ("Enforce 'No PO, No Pay' policy",
         f"Maverick buying: €{mav_spend:,.0f} spend arrived as invoices without a PO, bypassing contracts and budget checks.",
         "AP returns PO-less invoices to supplier; buyers publish catalogs for Facilities & Marketing; monthly maverick report per department.",
         "Compliance", "Maverick spend share (%)", round(mav_spend * 0.08 * 0.6), "M", "Must", "Analysed", "CPO"),
        ("Capture early-payment discounts (Skonto)",
         f"€{lost_disc:,.0f} of offered early-payment discounts were not taken because invoices cleared too late.",
         "Prioritise discount-bearing invoices in the AP work queue; add a 'discount due' payment-run proposal.",
         "Payment", "Discount capture rate (%)", round(lost_disc * 0.7), "S", "Must", "In Delivery", "Head of AP"),
        ("Roll out e-invoicing (XRechnung / ZUGFeRD) to top suppliers",
         f"{paper:,} invoices arrived as paper or PDF and needed manual data entry; Germany's B2B e-invoicing mandate applies from 2025 to 2028.",
         "Onboard top-30 suppliers by volume to structured e-invoices; enable auto-match for matched invoices.",
         "Invoice", "Touchless invoice rate (%)", round(paper * 6.5), "L", "Should", "Analysed", "Head of AP"),
        ("Duplicate-invoice detection rule",
         f"Duplicate invoices worth €{dup_paid:,.0f} were paid twice, because the invoice number format differed only slightly.",
         "Fuzzy duplicate check on supplier + amount + date ±30 days + normalised invoice number before posting.",
         "Invoice", "Duplicate payments (€)", round(dup_paid * 0.95), "S", "Must", "Idea", "Head of AP"),
        ("Supplier price-master clean-up for high-variance suppliers",
         "A handful of suppliers cause a disproportionate share of price-variance blocks (3-way match failures).",
         "Quarterly price-list sync with top-variance suppliers; tolerance rule ±2% / €50 auto-accept.",
         "Supplier", "First-time match rate (%)", 15000, "M", "Should", "Idea", "Category Manager"),
    ]
    for it in items:
        conn.execute("INSERT INTO initiatives (title, problem, proposed_change, area, kpi, impact_eur, effort,"
                     " priority, status, owner, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
                     (*it, now, now))
        iid = conn.execute("SELECT last_insert_rowid()").fetchone()[0]
        conn.execute("INSERT INTO initiative_history (initiative_id, changed_at, field, old_value, new_value)"
                     " VALUES (?,?,?,?,?)", (iid, now, "created", None, it[0]))
    conn.execute("INSERT INTO case_notes (case_id, tag, note, created_at) "
                 "SELECT id, 'Evidence', 'Example of a retroactive PO: the invoice arrived before any PO existed.', ? "
                 "FROM cases WHERE maverick=1 ORDER BY amount_eur DESC LIMIT 1", (now,))
    conn.commit()


def main():
    if db.DB_PATH.exists():
        db.DB_PATH.unlink()
    conn = db.connect()
    db.init_schema(conn)
    n_cases, n_events = generate(conn)
    seed_workspace(conn)
    conn.execute("ANALYZE")
    conn.commit()
    conn.close()
    print(f"Generated {n_cases:,} cases and {n_events:,} events -> {db.DB_PATH}")


if __name__ == "__main__":
    main()
