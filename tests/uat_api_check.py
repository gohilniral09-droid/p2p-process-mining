"""Automated API checks for the UAT test cases (docs/04_UAT_Test_Cases.md).

Start the app first, then run:
    python tests/uat_api_check.py [base_url]       (default http://127.0.0.1:8000)

Everything the checks create (notes, initiatives, scenarios) is cleaned up again.
UI-only cases (drag & drop, dark mode) are covered by manual UAT.
"""
from __future__ import annotations

import json
import os
import sys
import time
import urllib.error
import urllib.request

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8000"
results: list[tuple[str, bool, str]] = []


def call(method, path, body=None):
    req = urllib.request.Request(BASE + path, method=method, data=json.dumps(body).encode() if body is not None else None,
                                 headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req) as r:
            raw = r.read().decode("utf-8-sig")
            ctype = r.headers.get("Content-Type", "")
            return r.status, (json.loads(raw) if raw and "json" in ctype else raw)
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode()


def check(tc, ok, info=""):
    results.append((tc, bool(ok), info))


# TC-01 / TC-02 / TC-04: overview, filter, reconciliation
s, ov = call("GET", "/api/overview")
check("TC-01 overview loads with KPIs", s == 200 and len(ov["kpis"]) >= 10 and ov["trend"], f"{len(ov['kpis'])} KPIs")
meta = call("GET", "/api/meta")[1]
mkt = next(d["id"] for d in meta["departments"] if d["name"] == "Marketing")
s, ovm = call("GET", f"/api/overview?dept={mkt}")
check("TC-02 department filter recalculates", ovm["kpis"]["cases"] < ov["kpis"]["cases"]
      and ovm["kpis"]["maverick_spend_pct"] != ov["kpis"]["maverick_spend_pct"], f"Marketing cases={ovm['kpis']['cases']}")
s, q = call("POST", "/api/sql/run", {"sql": "SELECT COUNT(*) FROM cases"})
check("TC-04 KPI reconciles with SQL", q["rows"][0][0] == ov["kpis"]["cases"], f"{q['rows'][0][0]} = {ov['kpis']['cases']}")

# TC-05 / TC-07 / TC-08: process map & variants
s, pm = call("GET", "/api/process-map")
check("TC-05 process map has 15 activities", len(pm["nodes"]) == 15, f"{len(pm['nodes'])} activities")
rare = [e for e in pm["edges"] if e["count"] < 0.02 * pm["cases"]]
check("TC-07 rare paths exist to hide at 2 %", len(rare) > 0, f"{len(rare)} rare paths")
v = call("GET", "/api/variants?limit=3")[1]["variants"][2]
s, pmv = call("GET", "/api/process-map?variant=" + urllib.request.quote(v["variant"]))
check("TC-08 variant filter on map", pmv["cases"] == v["cases"], f"{pmv['cases']} cases")

# TC-09: heatmap
b = call("GET", "/api/bottlenecks")[1]
cell = next(h for h in b["heatmap"] if h["department"] == "Engineering" and h["level"] == 1)
check("TC-09 heatmap cell has median & P90", cell["median_days"] and cell["p90_days"] >= cell["median_days"])

# TC-10 – TC-13: case & notes
case = call("GET", "/api/cases?flag=maverick&size=5")[1]["items"][0]
d = call("GET", f"/api/cases/{case['id']}")[1]
check("TC-10 maverick case starts with invoice & retroactive PO", d["events"][0]["activity"] == "Receive Invoice"
      and d["documents"]["purchase_order"]["retroactive"] == 1, case["id"])
s, n = call("POST", f"/api/cases/{case['id']}/notes", {"tag": "Root cause", "note": "UAT test note"})
check("TC-11 add note", s == 201 and n["note"] == "UAT test note")
d2 = call("GET", f"/api/cases/{case['id']}")[1]
check("TC-12 note persisted", any(x["id"] == n["id"] for x in d2["notes"]))
s, _ = call("POST", f"/api/cases/{case['id']}/notes", {"tag": "Evidence", "note": ""})
check("TC-13 empty note rejected", s == 422, f"HTTP {s}")
call("DELETE", f"/api/notes/{n['id']}")

# TC-14 – TC-16: initiatives
inits = call("GET", "/api/initiatives")[1]
it = next(i for i in inits if i["status"] == "Analysed")
call("PATCH", f"/api/initiatives/{it['id']}", {"status": "Approved"})
hist = call("GET", f"/api/initiatives/{it['id']}/history")[1]
check("TC-14 status change audited", hist[0]["field"] == "status" and hist[0]["old_value"] == "Analysed"
      and hist[0]["new_value"] == "Approved")
call("PATCH", f"/api/initiatives/{it['id']}", {"status": "Analysed"})          # restore
s, _ = call("POST", "/api/initiatives", {"title": "ab", "problem": "xyz", "proposed_change": "xyz", "area": "Data"})
check("TC-15 short title rejected", s == 422, f"HTTP {s}")
s, csv = call("GET", "/api/initiatives.csv")
check("TC-16 CSV export (semicolon)", s == 200 and csv.splitlines()[0].startswith("id;title"))

# TC-17 / TC-18: simulator
r60 = call("POST", "/api/simulate", {"levers": {"maverick_reduction_pct": 60}})[1]
r100 = call("POST", "/api/simulate", {"levers": {"maverick_reduction_pct": 100}})[1]
check("TC-17 lever increases savings, shortens payback", r100["total_annual_eur"] > r60["total_annual_eur"]
      and r100["payback_months"] < r60["payback_months"])
s, sc = call("POST", "/api/scenarios", {"name": "UAT Conservative", "levers": {"maverick_reduction_pct": 35, "l2_threshold": 5000}})
saved = next(x for x in call("GET", "/api/scenarios")[1] if x["id"] == sc["id"])
check("TC-18 scenario saved & reloadable", saved["params"]["levers"]["maverick_reduction_pct"] == 35
      and saved["params"]["levers"]["l2_threshold"] == 5000)
call("DELETE", f"/api/scenarios/{sc['id']}")

# TC-19 – TC-21: SQL Lab security
s, m = call("POST", "/api/sql/run", {"sql": "DELETE FROM cases"})
check("TC-19 DELETE rejected", s == 400 and "Only SELECT" in m)
s, m = call("POST", "/api/sql/run", {"sql": "WITH x AS (SELECT 1) SELECT * FROM x; DROP TABLE cases"})
check("TC-20 multi-statement rejected", s == 400 and "one statement" in m)
s, m = call("POST", "/api/sql/run", {"sql": "SELECT * FROM pragma_table_info('cases')"})
check("TC-21 authorizer blocks PRAGMA", s == 400 and "not allowed" in m, "" if s == 400 else f"HTTP {s}: {str(m)[:120]}")
check("TC-19b data unchanged", call("POST", "/api/sql/run", {"sql": "SELECT COUNT(*) FROM cases"})[1]["rows"][0][0] == ov["kpis"]["cases"])

# TC-24: event-log export (standard process-mining format)
s, log = call("GET", "/api/event-log.csv")
lines = log.splitlines() if isinstance(log, str) else []
check("TC-24 event log export (case/activity/timestamp)", s == 200 and lines[0].startswith("case_id,activity,timestamp")
      and len(lines) - 1 == call("POST", "/api/sql/run", {"sql": "SELECT COUNT(*) FROM event_log"})[1]["rows"][0][0],
      f"{len(lines) - 1} events")

# TC-22: performance
slow = []
for p in ["/api/overview", "/api/process-map", "/api/variants", "/api/bottlenecks", "/api/compliance",
          "/api/payments", "/api/suppliers", "/api/cases"]:
    runs = []
    for _ in range(3):                      # best of 3: ignores one-off cold-cache or network spikes
        t = time.perf_counter(); call("GET", p); runs.append((time.perf_counter() - t) * 1000)
    slow.append((p, min(runs)))
mx = max(slow, key=lambda x: x[1])
check("TC-22 every view < 1 s", mx[1] < 1000, f"slowest {mx[0]} {mx[1]:.0f} ms")

w = max(len(r[0]) for r in results)
for tc, ok, info in results:
    print(f"{'PASS' if ok else 'FAIL'}  {tc.ljust(w)}  {info}")
    if not ok and os.environ.get("GITHUB_ACTIONS"):
        print(f"::error title=UAT check failed::{tc} {info}")   # shown on the run page and in the API
passed = sum(ok for _, ok, _ in results)
print(f"\n{passed}/{len(results)} checks passed")
sys.exit(0 if passed == len(results) else 1)
