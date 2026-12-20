"""P2P Lens: FastAPI application.

    uvicorn backend.app:app --reload        (from the project root)

REST API under /api, single-page frontend served from /frontend.
Interactive API docs: /docs
"""
from __future__ import annotations

import csv
import io
import json
import os
import threading
from datetime import datetime
from typing import Literal, Optional

from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import analytics as an
from . import db, simulator, sql_lab

app = FastAPI(
    title="P2P Lens API",
    version="1.0.0",
    description="Procure-to-Pay process mining & improvement workspace "
                "(fictional company, synthetic data).",
)

_lock = threading.Lock()          # SQLite: serialise writes from the workspace endpoints

if not db.DB_PATH.exists():       # first start: build the synthetic FY 2025 dataset (~3 s)
    from . import generate_data
    generate_data.main()


def get_conn():
    if not db.DB_PATH.exists():
        raise HTTPException(503, "Database not found. Run: python -m backend.generate_data")
    conn = db.connect()
    try:
        yield conn
    finally:
        conn.close()


def filters(dept: Optional[int] = None, cat: Optional[str] = None,
            start: Optional[str] = Query(None, pattern=r"^\d{4}-\d{2}$"),
            end: Optional[str] = Query(None, pattern=r"^\d{4}-\d{2}$")) -> an.Filters:
    return an.Filters(dept=dept, cat=cat or None, start=start, end=end)


def now() -> str:
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")


@app.get("/api/health", tags=["system"])
def health():
    """Liveness check; on Render it also reports which Git commit is deployed."""
    return {"status": "ok", "commit": os.environ.get("RENDER_GIT_COMMIT", "local")}


# ---------------------------------------------------------------------------
# Analytics (read-only)
# ---------------------------------------------------------------------------
@app.get("/api/meta", tags=["analytics"])
def get_meta(conn=Depends(get_conn)):
    return an.meta(conn)


@app.get("/api/overview", tags=["analytics"])
def get_overview(f: an.Filters = Depends(filters), conn=Depends(get_conn)):
    return an.overview(conn, f)


@app.get("/api/process-map", tags=["process mining"])
def get_process_map(variant: Optional[str] = None, f: an.Filters = Depends(filters), conn=Depends(get_conn)):
    return an.process_map(conn, f, variant)


@app.get("/api/event-log.csv", tags=["process mining"])
def export_event_log(f: an.Filters = Depends(filters), conn=Depends(get_conn)):
    """The (filtered) event log in the standard case / activity / timestamp format.

    Ready to import into process-mining tools such as Celonis, Disco, ProM or PM4Py.
    """
    w, p = f.where("c")
    data = db.rows(conn, f"""
        SELECT e.case_id, e.activity, e.ts AS timestamp, e.resource, e.department,
               c.category, s.name AS supplier, c.amount_eur
        FROM event_log e
        JOIN cases c ON c.id = e.case_id
        JOIN suppliers s ON s.id = c.supplier_id
        WHERE {w}
        ORDER BY e.case_id, e.ts, e.id""", p)
    buf = io.StringIO()
    out = csv.DictWriter(buf, fieldnames=["case_id", "activity", "timestamp", "resource", "department",
                                          "category", "supplier", "amount_eur"])
    out.writeheader()
    out.writerows(data)
    return StreamingResponse(iter([buf.getvalue()]), media_type="text/csv",
                             headers={"Content-Disposition": "attachment; filename=p2p_event_log.csv"})


@app.get("/api/variants", tags=["process mining"])
def get_variants(limit: int = Query(20, ge=1, le=100), f: an.Filters = Depends(filters), conn=Depends(get_conn)):
    return an.variants(conn, f, limit)


@app.get("/api/bottlenecks", tags=["analytics"])
def get_bottlenecks(f: an.Filters = Depends(filters), conn=Depends(get_conn)):
    return an.bottlenecks(conn, f)


@app.get("/api/compliance", tags=["analytics"])
def get_compliance(f: an.Filters = Depends(filters), conn=Depends(get_conn)):
    return an.compliance(conn, f)


@app.get("/api/payments", tags=["analytics"])
def get_payments(f: an.Filters = Depends(filters), conn=Depends(get_conn)):
    return an.payments(conn, f)


@app.get("/api/suppliers", tags=["analytics"])
def get_suppliers(f: an.Filters = Depends(filters), conn=Depends(get_conn)):
    return an.suppliers(conn, f)


@app.get("/api/cases", tags=["cases"])
def list_cases(q: Optional[str] = None, flag: Optional[str] = None,
               sort: Literal["amount", "cycle", "started", "id"] = "started", desc: bool = True,
               page: int = Query(1, ge=1), size: int = Query(25, ge=5, le=200),
               f: an.Filters = Depends(filters), conn=Depends(get_conn)):
    return an.case_list(conn, f, q, flag, sort, desc, page, size)


@app.get("/api/cases/{case_id}", tags=["cases"])
def get_case(case_id: str, conn=Depends(get_conn)):
    d = an.case_detail(conn, case_id)
    if not d:
        raise HTTPException(404, "Case not found")
    return d


# ---------------------------------------------------------------------------
# Analyst workspace: case notes
# ---------------------------------------------------------------------------
class NoteIn(BaseModel):
    tag: Literal["Root cause", "Follow-up", "Evidence", "Question"] = "Evidence"
    note: str = Field(min_length=1, max_length=2000)


@app.post("/api/cases/{case_id}/notes", status_code=201, tags=["workspace"])
def add_note(case_id: str, body: NoteIn, conn=Depends(get_conn)):
    if not db.one(conn, "SELECT id FROM cases WHERE id=?", (case_id,)):
        raise HTTPException(404, "Case not found")
    with _lock:
        cur = conn.execute("INSERT INTO case_notes (case_id, tag, note, created_at) VALUES (?,?,?,?)",
                           (case_id, body.tag, body.note.strip(), now()))
        conn.commit()
    return db.one(conn, "SELECT * FROM case_notes WHERE id=?", (cur.lastrowid,))


@app.get("/api/notes", tags=["workspace"])
def all_notes(conn=Depends(get_conn)):
    return db.rows(conn, "SELECT n.*, c.category, c.amount_eur FROM case_notes n JOIN cases c ON c.id=n.case_id "
                         "ORDER BY n.created_at DESC")


@app.delete("/api/notes/{note_id}", status_code=204, tags=["workspace"])
def delete_note(note_id: int, conn=Depends(get_conn)):
    with _lock:
        conn.execute("DELETE FROM case_notes WHERE id=?", (note_id,))
        conn.commit()


# ---------------------------------------------------------------------------
# Analyst workspace: improvement initiatives (with audit trail)
# ---------------------------------------------------------------------------
Area = Literal["Approval", "Compliance", "Invoice", "Payment", "Supplier", "Data"]
Effort = Literal["S", "M", "L"]
Priority = Literal["Must", "Should", "Could", "Won't"]
Status = Literal["Idea", "Analysed", "Approved", "In Delivery", "Done"]


class InitiativeIn(BaseModel):
    title: str = Field(min_length=3, max_length=160)
    problem: str = Field(min_length=3, max_length=2000)
    proposed_change: str = Field(min_length=3, max_length=2000)
    area: Area
    kpi: Optional[str] = Field(None, max_length=160)
    impact_eur: float = Field(0, ge=0, le=100_000_000)
    effort: Effort = "M"
    priority: Priority = "Should"
    status: Status = "Idea"
    owner: Optional[str] = Field(None, max_length=120)


class InitiativePatch(BaseModel):
    title: Optional[str] = Field(None, min_length=3, max_length=160)
    problem: Optional[str] = Field(None, max_length=2000)
    proposed_change: Optional[str] = Field(None, max_length=2000)
    area: Optional[Area] = None
    kpi: Optional[str] = Field(None, max_length=160)
    impact_eur: Optional[float] = Field(None, ge=0, le=100_000_000)
    effort: Optional[Effort] = None
    priority: Optional[Priority] = None
    status: Optional[Status] = None
    owner: Optional[str] = Field(None, max_length=120)


@app.get("/api/initiatives", tags=["workspace"])
def list_initiatives(conn=Depends(get_conn)):
    return db.rows(conn, """SELECT * FROM initiatives ORDER BY
        CASE priority WHEN 'Must' THEN 1 WHEN 'Should' THEN 2 WHEN 'Could' THEN 3 ELSE 4 END, impact_eur DESC""")


@app.post("/api/initiatives", status_code=201, tags=["workspace"])
def create_initiative(body: InitiativeIn, conn=Depends(get_conn)):
    ts = now()
    with _lock:
        cur = conn.execute(
            "INSERT INTO initiatives (title, problem, proposed_change, area, kpi, impact_eur, effort, priority,"
            " status, owner, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
            (body.title, body.problem, body.proposed_change, body.area, body.kpi, body.impact_eur, body.effort,
             body.priority, body.status, body.owner, ts, ts))
        conn.execute("INSERT INTO initiative_history (initiative_id, changed_at, field, old_value, new_value)"
                     " VALUES (?,?,?,?,?)", (cur.lastrowid, ts, "created", None, body.title))
        conn.commit()
    return db.one(conn, "SELECT * FROM initiatives WHERE id=?", (cur.lastrowid,))


@app.patch("/api/initiatives/{iid}", tags=["workspace"])
def update_initiative(iid: int, body: InitiativePatch, conn=Depends(get_conn)):
    cur = db.one(conn, "SELECT * FROM initiatives WHERE id=?", (iid,))
    if not cur:
        raise HTTPException(404, "Initiative not found")
    changes = {k: v for k, v in body.model_dump(exclude_unset=True).items() if v != cur[k]}
    if changes:
        ts = now()
        with _lock:
            sets = ", ".join(f"{k}=?" for k in changes)
            conn.execute(f"UPDATE initiatives SET {sets}, updated_at=? WHERE id=?", (*changes.values(), ts, iid))
            conn.executemany("INSERT INTO initiative_history (initiative_id, changed_at, field, old_value, new_value)"
                             " VALUES (?,?,?,?,?)",
                             [(iid, ts, k, None if cur[k] is None else str(cur[k]), None if v is None else str(v))
                              for k, v in changes.items()])
            conn.commit()
    return db.one(conn, "SELECT * FROM initiatives WHERE id=?", (iid,))


@app.delete("/api/initiatives/{iid}", status_code=204, tags=["workspace"])
def delete_initiative(iid: int, conn=Depends(get_conn)):
    with _lock:
        conn.execute("DELETE FROM initiatives WHERE id=?", (iid,))
        conn.commit()


@app.get("/api/initiatives/{iid}/history", tags=["workspace"])
def initiative_history(iid: int, conn=Depends(get_conn)):
    return db.rows(conn, "SELECT * FROM initiative_history WHERE initiative_id=? ORDER BY changed_at DESC, id DESC", (iid,))


@app.get("/api/initiatives.csv", tags=["workspace"])
def export_initiatives(conn=Depends(get_conn)):
    data = db.rows(conn, "SELECT id, title, area, priority, status, effort, impact_eur, kpi, owner, problem,"
                         " proposed_change, created_at, updated_at FROM initiatives ORDER BY id")
    buf = io.StringIO()
    buf.write("\ufeff")                                         # Excel-friendly UTF-8
    w = csv.DictWriter(buf, fieldnames=list(data[0].keys()) if data else ["id"], delimiter=";")
    w.writeheader()
    w.writerows(data)
    return StreamingResponse(iter([buf.getvalue()]), media_type="text/csv",
                             headers={"Content-Disposition": "attachment; filename=p2p_improvement_backlog.csv"})


# ---------------------------------------------------------------------------
# What-if simulator & saved scenarios
# ---------------------------------------------------------------------------
class SimIn(BaseModel):
    levers: dict = {}
    assumptions: dict = {}


class ScenarioIn(SimIn):
    name: str = Field(min_length=1, max_length=120)


@app.get("/api/simulator/defaults", tags=["simulator"])
def sim_defaults(conn=Depends(get_conn)):
    return {"levers": simulator.DEFAULT_LEVERS, "assumptions": simulator.DEFAULT_ASSUMPTIONS,
            "baseline": simulator.baseline(conn)}


@app.post("/api/simulate", tags=["simulator"])
def simulate(body: SimIn, conn=Depends(get_conn)):
    return simulator.simulate(conn, body.levers, body.assumptions)


@app.get("/api/scenarios", tags=["simulator"])
def list_scenarios(conn=Depends(get_conn)):
    out = db.rows(conn, "SELECT * FROM scenarios ORDER BY created_at DESC")
    for s in out:
        s["params"] = json.loads(s.pop("params_json"))
        s["result"] = json.loads(s.pop("result_json"))
    return out


@app.post("/api/scenarios", status_code=201, tags=["simulator"])
def save_scenario(body: ScenarioIn, conn=Depends(get_conn)):
    result = simulator.simulate(conn, body.levers, body.assumptions)
    with _lock:
        cur = conn.execute("INSERT INTO scenarios (name, params_json, result_json, created_at) VALUES (?,?,?,?)",
                           (body.name, json.dumps(result["inputs"]), json.dumps(
                               {k: result[k] for k in ("total_annual_eur", "hours_freed", "fte_freed",
                                                       "payback_months", "three_year_roi_pct", "levers")}), now()))
        conn.commit()
    return {"id": cur.lastrowid, "name": body.name}


@app.delete("/api/scenarios/{sid}", status_code=204, tags=["simulator"])
def delete_scenario(sid: int, conn=Depends(get_conn)):
    with _lock:
        conn.execute("DELETE FROM scenarios WHERE id=?", (sid,))
        conn.commit()


# ---------------------------------------------------------------------------
# SQL Lab
# ---------------------------------------------------------------------------
class SqlIn(BaseModel):
    sql: str = Field(min_length=1, max_length=20000)


@app.get("/api/sql/library", tags=["sql lab"])
def sql_library():
    return sql_lab.LIBRARY


@app.get("/api/sql/schema", tags=["sql lab"])
def sql_schema():
    return sql_lab.schema()


@app.post("/api/sql/run", tags=["sql lab"])
def sql_run(body: SqlIn):
    try:
        return sql_lab.run(body.sql)
    except ValueError as e:
        raise HTTPException(400, str(e))


# ---------------------------------------------------------------------------
# Frontend
# ---------------------------------------------------------------------------
@app.middleware("http")
async def revalidate_static(request, call_next):
    """Static files are revalidated (ETag) on every load, so a new release shows at once."""
    response = await call_next(request)
    if request.url.path.startswith(("/assets", "/project-docs")) or request.url.path == "/":
        response.headers["Cache-Control"] = "no-cache"
    return response


FRONTEND = db.ROOT / "frontend"
DOCS = db.ROOT / "docs"
app.mount("/assets", StaticFiles(directory=FRONTEND / "assets"), name="assets")
if DOCS.exists():
    app.mount("/project-docs", StaticFiles(directory=DOCS), name="docs")


@app.get("/", include_in_schema=False)
def index():
    return FileResponse(FRONTEND / "index.html")
