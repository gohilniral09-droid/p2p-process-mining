# P2P Lens: Procure-to-Pay Process Mining & Improvement Case Study

[![Deploy to Render](https://github.com/gohilniral09-droid/p2p-process-mining/actions/workflows/deploy.yml/badge.svg)](https://github.com/gohilniral09-droid/p2p-process-mining/deployments/production)
![Python](https://img.shields.io/badge/Python-3.11-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-backend-009688?logo=fastapi&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-database-003B57?logo=sqlite&logoColor=white)

### 🔗 [Live demo: p2p-process-mining.onrender.com](https://p2p-process-mining.onrender.com)
<sub>Hosted on a free plan: if the app has been idle, the first load takes 30–60 seconds while it wakes up.</sub>

> A full business-analysis case study, delivered as a working product: from raw ERP records to a
> discovered process, quantified pain points, a TO-BE design with a business case, and a tracked
> improvement backlog.

**Company:** Nordwerk Industrietechnik GmbH, a *fictional* German manufacturer (≈ 450 employees).
**Scope:** Procure-to-Pay, fiscal year 2025: 3,400 purchases, 31,175 events, €17.45M spend.
**Author:** Niral Gohil, Business Analyst.

> ⚠️ All data is **synthetic** (generated with a fixed seed) and the company is fictional. The patterns
> (approval bottlenecks, maverick buying, invoice blocks, lost Skonto) are modelled on typical findings in
> P2P process-mining projects.

![Executive overview: KPIs, value at stake and findings generated from the data](docs/screenshots/01_overview.png)

---

## The headline findings

| # | Finding | Evidence | Value |
|---|---|---|---|
| 1 | Only **66%** of purchases follow the designed happy path | 43 process variants; top 3 cover 69.6% | — |
| 2 | **Maverick buying**: 9.9% of spend has no PO (Marketing 29.9%) | Invoice arrives first, PO raised retroactively | €138k price premium |
| 3 | **Approvals** add 2.9 days per step; 459 catalog orders < €1,000 waited 823 days in total, and only 6 were rejected | Approval heatmap, approver workload | 0.38 FTE freed |
| 4 | **Single point of failure**: one Level-2 approver signs 85% of L2 approvals | Approver workload | Risk |
| 5 | Only **76.6%** first-time 3-way match; paper invoices clear 7× slower than e-invoices | Invoice channel analysis | €13.6k handling |
| 6 | **€41k** early-payment discounts lost (capture 71%) | Payment-term analysis | €41k |
| 7 | **15 duplicate invoices paid twice** | Same supplier, amount, 30-day window | €106k |

**€299k annual value at stake** → TO-BE business case: **€250k/yr, payback 5.8 months, 3-year ROI 526%**.

---

## Screenshots

### Process map: discovered from 31,175 events, not drawn by hand
Line width shows how often a path is taken. Red-bordered steps are rework or exceptions; curved lines
jumping backwards are loops such as retroactive POs and duplicate invoices.

![Process map discovered from the event log](docs/screenshots/02_process_map.png)

### Bottlenecks: where purchases wait, and for whom
![Approval heatmap by department and level, trend over the year](docs/screenshots/03_bottlenecks.png)

### Case explorer: the full story of a single purchase
A maverick purchase: the invoice arrives first, gets blocked, and the PO is created 9 days later.

![Case drawer with event timeline](docs/screenshots/04_case_explorer.png)

### What-if simulator: the TO-BE business case
![Simulator with improvement levers, savings, payback and ROI](docs/screenshots/05_simulator.png)

### Improvement backlog: prioritised, owned, audited
![Kanban backlog with MoSCoW priority, owner and value](docs/screenshots/06_backlog.png)

### SQL Lab: every insight is backed by a documented query
![SQL Lab with query library and results](docs/screenshots/07_sql_lab.png)

### Dark mode
![Executive overview in dark mode](docs/screenshots/08_overview_dark.png)

---

## What is inside

### The application (12 views)

| Area | View | What it answers |
|---|---|---|
| Analyse | **Executive overview** | KPIs with targets, value at stake, findings generated from the data |
| | **Process map** | Process discovered from the event log: frequency and performance mode, rare-path filter, variant filter |
| | **Variants** | Which paths do cases take, and how far from the happy path? |
| | **Bottlenecks** | Approval heatmap (department × level), approver workload, seasonal trend |
| | **Compliance** | Maverick buying, retroactive POs, 3-way-match exceptions |
| | **Payments & cash** | On-time payment, Skonto capture, duplicates, invoice channels |
| | **Suppliers** | Spend, price variance and invoice-block rate per supplier |
| | **Case explorer** | Drill into any purchase: timeline, documents, **persistent analyst notes** |
| Improve | **What-if simulator** | TO-BE levers → annual value, hours saved, payback, ROI; **saved scenarios** |
| | **Improvement backlog** | Kanban with MoSCoW, owner, KPI and a **full audit trail**; CSV export |
| Tools | **SQL Lab** | The 11 SQL queries behind every insight, runnable in a read-only sandbox |
| | **BA deliverables** | BRD, BPMN, user stories, UAT and the findings report, rendered in the app |

Global filters (department, category, period) recalculate every view. Light and dark themes.

### The BA deliverables (`docs/`)

| Document | Content |
|---|---|
| [01 Business Requirements Document](docs/01_Business_Requirements_Document.md) | Objectives, scope, stakeholders (RACI), FR/NFR with MoSCoW, GDPR, KPIs, risks |
| [02 Process Analysis AS-IS / TO-BE](docs/02_Process_Analysis_AS-IS_TO-BE.md) | Method, SIPOC, BPMN models, pain points with root causes, solution scoring, business case |
| [03 User Stories](docs/03_User_Stories.md) | Epics and stories with Gherkin acceptance criteria |
| [04 UAT Test Cases](docs/04_UAT_Test_Cases.md) | 23 test cases with traceability to the requirements |
| [05 Findings & Recommendations](docs/05_Findings_and_Recommendations.md) | Management summary and roadmap |
| [06 Data Model & Method](docs/06_Data_Model_and_Method.md) | ER model, event-log design, KPI definitions, data-generation assumptions |
| [BPMN AS-IS](docs/bpmn/as_is.svg) / [TO-BE](docs/bpmn/to_be.svg) | Swimlane models: 6 lanes, numbered pain points and improvements |
| [SQL query library](docs/sql/p2p_analysis_queries.sql) | Every analysis query, documented by business question |

---

## Run it

**Try it online first:** https://p2p-process-mining.onrender.com (no installation needed).

To run it on your own computer you need **Python 3.10+**. No Node, no build step, no external services.

```powershell
.\run.ps1
```

This creates a virtual environment, installs the 3 dependencies and starts the app at
**http://127.0.0.1:8000** (interactive API docs at `/docs`). On first start the dataset is generated
automatically (about 3 seconds). On macOS or Linux use `./run.sh`.

Manual alternative:

```powershell
python -m venv .venv; .\.venv\Scripts\Activate.ps1; pip install -r requirements.txt
python -m uvicorn backend.app:app --port 8000
```

Reset the data (this also removes your notes, initiatives and scenarios): `.\run.ps1 -Reset`.

### Tests

With the app running:

```powershell
python tests/uat_api_check.py http://127.0.0.1:8000
```

This runs 21 automated UAT checks: KPI reconciliation, filters, note persistence, input validation,
the audit trail, scenarios, SQL sandbox security and performance (each view < 1 s).

---

## Architecture

```
frontend/ (vanilla ES modules, no framework)       backend/ (FastAPI)
┌──────────────────────────────────────┐   JSON    ┌─────────────────────────────────────┐
│ app.js       router, filters, theme  │ ───────▶ │ app.py        REST API + validation │
│ charts.js    SVG charts (no library) │          │ analytics.py  process-mining SQL    │
│ pages/*      12 views                │ ◀─────── │ simulator.py  TO-BE business case   │
└──────────────────────────────────────┘          │ sql_lab.py    read-only sandbox     │
                                                  └──────────────┬──────────────────────┘
                                                                 ▼
                                                  SQLite  data/p2p.db  (4 layers, 15 tables)
```

**Data model: 4 layers**
1. **Master data:** departments, employees, suppliers
2. **Transactions:** requisitions, approvals, purchase orders, goods receipts, invoices, payments
3. **Process mining:** `cases` and `event_log` (case id, activity, timestamp, resource): the standard event-log format
4. **Analyst workspace (persistent):** initiatives and their history (audit trail), case notes, saved scenarios

**Backend highlights**
- Process discovery in SQL: directly-follows graph with `LEAD()` window functions; custom `MEDIAN` and `P90` aggregates
- Pydantic validation on every write; status changes are written to an audit table
- SQL Lab security in 5 layers: read-only connection, SELECT/WITH only, single statement, SQLite authorizer, 4 s timeout and 500-row cap

**Frontend highlights**
- Every chart is hand-built SVG: hover tooltips, crosshairs and a validated colour-blind-safe palette
- Light/dark themes, responsive layout, deep links (for example `#/cases/C-001011`)

### API (selection)

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/overview` · `/api/process-map` · `/api/variants` · `/api/bottlenecks` | Analytics; all accept `dept`, `cat`, `start`, `end` |
| GET | `/api/cases` · `/api/cases/{id}` | Case list (flags, search, sort, paging) and case detail |
| POST/DELETE | `/api/cases/{id}/notes` · `/api/notes/{id}` | Analyst notes |
| GET/POST/PATCH/DELETE | `/api/initiatives` | Improvement backlog; PATCH writes the history |
| GET | `/api/initiatives.csv` | Excel-ready export (semicolon, UTF-8 BOM) |
| POST | `/api/simulate` · `/api/scenarios` | Business-case simulation and saved scenarios |
| POST | `/api/sql/run` | Read-only SQL sandbox |

---

## Project structure

```
p2p-lens/
├── backend/        app.py · analytics.py · simulator.py · sql_lab.py · db.py · schema.sql · generate_data.py
├── frontend/       index.html · assets/css/app.css · assets/js/{app,core,charts}.js · assets/js/pages/*
├── docs/           6 BA documents · bpmn/ · sql/
├── tests/          uat_api_check.py
├── tools/          render_bpmn.py · export_sql.py · capture_screenshots.py
├── .github/        workflows/deploy.yml (records each Render release as a GitHub deployment)
├── data/           p2p.db (generated, git-ignored)
├── run.ps1 · run.sh · requirements.txt
```

---

## Skills demonstrated

| BA competency | Where |
|---|---|
| Requirements engineering (BRD, FR/NFR, MoSCoW, RACI) | `docs/01` |
| Process modelling (BPMN 2.0 swimlanes, AS-IS / TO-BE) | `docs/02`, `docs/bpmn/` |
| Process mining and data analysis (event logs, variants, bottlenecks) | Process map, Variants, Bottlenecks |
| SQL (window functions, CTEs, aggregates) | SQL Lab, `docs/sql/` |
| Business case and ROI | What-if simulator, `docs/02` §6 |
| Agile artefacts (epics, user stories, Gherkin) | `docs/03` |
| Testing (UAT, traceability, automated checks) | `docs/04`, `tests/` |
| Stakeholder communication (management summary, roadmap) | `docs/05`, Executive overview |
| Dashboarding and KPI design | Overview, all analytics views |
| Compliance awareness (GDPR, segregation of duties, audit trail) | `docs/01` §7, backlog history |
