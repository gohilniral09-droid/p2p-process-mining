<!-- ============================== HEADER ============================== -->
<div align="center">

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:0B1220,50:1E3A8A,100:2563EB&height=220&section=header&animation=fadeIn&text=P2P%20Lens&fontSize=60&fontColor=FFFFFF&fontAlignY=38&desc=Procure-to-Pay%20Process%20Mining%20%C2%B7%20BA%20Case%20Study&descSize=18&descAlignY=60" width="100%" alt="P2P Lens: Procure-to-Pay Process Mining, Business Analysis Case Study"/>

<a href="https://p2p-process-mining.onrender.com">
  <img src="https://readme-typing-svg.demolab.com?font=Fira+Code&weight=600&size=22&duration=3500&pause=900&color=2563EB&center=true&vCenter=true&width=720&lines=3%2C400%20purchases%20%C2%B7%2031%2C175%20events%20%C2%B7%20one%20real%20process;Only%2066%25%20follow%20the%20designed%20happy%20path;%E2%82%AC299k%20a%20year%20at%20stake%2C%20found%20in%20the%20data;AS-IS%20%E2%86%92%20TO-BE%20%E2%86%92%20business%20case%20%E2%86%92%20backlog" alt="Animated summary: 3,400 purchases, 31,175 events; only 66% follow the happy path; €299k a year at stake"/>
</a>

<p>
  <a href="https://p2p-process-mining.onrender.com"><img src="https://img.shields.io/badge/▶%20Live%20demo-p2p--process--mining.onrender.com-2563EB?style=for-the-badge&logo=render&logoColor=white" alt="Live demo"/></a>
</p>

<p>
  <a href="https://github.com/gohilniral09-droid/p2p-process-mining/actions/workflows/deploy.yml"><img src="https://github.com/gohilniral09-droid/p2p-process-mining/actions/workflows/deploy.yml/badge.svg" alt="Deploy to Render"/></a>
  <img src="https://img.shields.io/badge/Python-3.11-3776AB?logo=python&logoColor=white" alt="Python 3.11"/>
  <img src="https://img.shields.io/badge/FastAPI-backend-009688?logo=fastapi&logoColor=white" alt="FastAPI"/>
  <img src="https://img.shields.io/badge/SQLite-15%20tables-003B57?logo=sqlite&logoColor=white" alt="SQLite"/>
  <img src="https://img.shields.io/badge/JavaScript-no%20framework-F7DF1E?logo=javascript&logoColor=black" alt="Vanilla JavaScript"/>
  <img src="https://img.shields.io/badge/BPMN-2.0-FC5D0D?logo=camunda&logoColor=white" alt="BPMN 2.0"/>
  <a href="https://github.com/gohilniral09-droid/p2p-process-mining/actions/workflows/tests.yml"><img src="https://github.com/gohilniral09-droid/p2p-process-mining/actions/workflows/tests.yml/badge.svg" alt="UAT checks"/></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-334155" alt="MIT licence"/></a>
</p>

<p>
  <a href="#-the-story-in-30-seconds"><b>Story</b></a> ·
  <a href="#-key-findings"><b>Findings</b></a> ·
  <a href="#-screenshots"><b>Screenshots</b></a> ·
  <a href="#-how-it-works"><b>How it works</b></a> ·
  <a href="#-ba-deliverables"><b>BA deliverables</b></a> ·
  <a href="#-run-it-locally"><b>Run it</b></a> ·
  <a href="#-skills-demonstrated"><b>Skills</b></a>
</p>

</div>

> [!NOTE]
> **Nordwerk Industrietechnik GmbH is a fictional company and all data is synthetic** (generated with a fixed seed).
> The patterns it contains (approval bottlenecks, maverick buying, invoice blocks, lost Skonto) are modelled on
> typical findings in real Procure-to-Pay process-mining projects.

<br/>

<div align="center">
  <a href="https://p2p-process-mining.onrender.com">
    <img src="docs/screenshots/01_overview.png" width="92%" alt="Executive overview: KPIs, value at stake and findings generated from the data"/>
  </a>
  <br/><sub><i>Executive overview: every number is calculated live from the event log. Click the image to open the live demo.</i></sub>
</div>

<br/>

## 📖 The story in 30 seconds

A mid-sized German manufacturer handled **3,400 purchases (€17.45M) in 2025**. On paper, every purchase follows one clean path.
In reality, **only 66% do**. This project answers the four questions every process owner asks:

<table>
<tr>
<td width="25%" align="center">🔍<br/><b>What really happens?</b><br/><sub>Process discovered from 31,175 system events, not from interviews alone</sub></td>
<td width="25%" align="center">⏱️<br/><b>Where do we lose time?</b><br/><sub>Approval waits, invoice blocks, payment delays, down to the single case</sub></td>
<td width="25%" align="center">💶<br/><b>What does it cost?</b><br/><sub><b>€299k a year</b> in price premiums, duplicate payments, lost discounts and manual work</sub></td>
<td width="25%" align="center">🚀<br/><b>What do we do about it?</b><br/><sub>TO-BE design, <b>€250k/yr</b> business case, prioritised backlog with owners</sub></td>
</tr>
</table>

### The process: designed vs. real

```mermaid
flowchart TB
    S(["Start"]) --> PR["Create requisition"]
    PR --> AP{"Approval L1 / L2 / L3"}
    AP --> PO["Create purchase order"]
    PO --> GR["Goods receipt"]
    GR --> INV["Receive invoice"]
    INV --> CL["Clear invoice"]
    CL --> PAY["Pay invoice"]
    PAY --> E(["End"])

    AP -. "rework 9.3%" .-> PR
    S -. "maverick buying 10.2% (no PO)" .-> INV
    INV -. "retroactive PO" .-> PO
    INV -. "blocked 23%" .-> BL["Block & resolve invoice"]
    BL -.-> CL
    INV -. "duplicate" .-> DUP["Reject duplicate invoice"]

    classDef happy fill:#DBEAFE,stroke:#2563EB,color:#0B1220
    classDef pain fill:#FEE2E2,stroke:#DC2626,color:#7F1D1D
    classDef ends fill:#0B1220,stroke:#0B1220,color:#FFFFFF
    class PR,AP,PO,GR,INV,CL,PAY happy
    class BL,DUP pain
    class S,E ends
```

<sub>Solid lines are the designed happy path; dotted lines are deviations found in the event log.</sub>

<br/>

## 💡 Key findings

| # | Finding | Evidence | Impact |
|:-:|---|---|---|
| 1 | Only **66%** of purchases follow the designed happy path | 43 process variants; the top 3 cover 69.6% | Root of everything below |
| 2 | **Maverick buying:** 9.9% of spend has no PO (Marketing: **29.9%**) | Invoice arrives first, PO is raised afterwards | **€138k** price premium |
| 3 | **Approvals** add 2.9 days per step. 459 catalog orders under €1,000 waited **823 days** in total, and only **6** were rejected | Approval heatmap, approver workload | **0.38 FTE** freed |
| 4 | **Single point of failure:** one Level-2 approver signs **85%** of all L2 approvals | Approver workload | Continuity risk |
| 5 | Only **76.6%** first-time 3-way match. Paper invoices clear **7× slower** than e-invoices | Invoice channel analysis | **€13.6k** handling |
| 6 | **€41k** early-payment discounts lost (capture rate 71%) | Payment-term analysis | **€41k** |
| 7 | **15 duplicate invoices paid twice** | Same supplier, same amount, within 30 days | **€106k** |

### 💶 Where the €299k goes

```mermaid
%%{init: {"theme": "base", "themeVariables": {"pie1": "#2563EB", "pie2": "#DC2626", "pie3": "#F59E0B", "pie4": "#10B981", "pieStrokeColor": "#FFFFFF", "pieStrokeWidth": "2px", "pieOuterStrokeWidth": "0px", "pieSectionTextColor": "#FFFFFF", "pieTitleTextSize": "18px", "pieLegendTextSize": "14px"}}}%%
pie showData
    title Annual value at stake (€k)
    "Off-contract price premium" : 138
    "Duplicate payments" : 106
    "Lost early-payment discounts" : 41
    "Manual invoice handling" : 13.6
```

### 📈 TO-BE business case

| Lever | €/year |
|---|---:|
| Duplicate-invoice detection | 100,772 |
| "No PO, No Pay" policy | 92,111 |
| Capture early-payment discounts | 28,732 |
| Raise Level-2 approval threshold | 17,019 |
| E-invoicing (XRechnung / ZUGFeRD) | 7,332 |
| Auto-approve catalog orders < €1,000 | 4,324 |
| **Total** | **€250,290** |

<div align="center">

| 💰 Annual savings | ⏳ Payback | 📈 3-year ROI | 🕒 Capacity freed |
|:-:|:-:|:-:|:-:|
| **€250k** | **5.8 months** | **526%** | **613 h** (0.38 FTE) |

</div>

<br/>

## 📸 Screenshots

<table>
<tr>
<td width="50%"><img src="docs/screenshots/02_process_map.png" alt="Process map discovered from the event log"/><p align="center"><b>Process map</b><br/><sub>Discovered from the event log; frequency and wait-time modes</sub></p></td>
<td width="50%"><img src="docs/screenshots/03_bottlenecks.png" alt="Approval heatmap by department and level"/><p align="center"><b>Bottlenecks</b><br/><sub>Approval wait by department × level, and over the year</sub></p></td>
</tr>
<tr>
<td width="50%"><img src="docs/screenshots/04_case_explorer.png" alt="Case drawer with the event timeline of one purchase"/><p align="center"><b>Case explorer</b><br/><sub>One maverick purchase: invoice first, PO created 9 days later</sub></p></td>
<td width="50%"><img src="docs/screenshots/05_simulator.png" alt="What-if simulator with levers, savings, payback and ROI"/><p align="center"><b>What-if simulator</b><br/><sub>Move a lever and the business case recalculates</sub></p></td>
</tr>
<tr>
<td width="50%"><img src="docs/screenshots/06_backlog.png" alt="Improvement backlog Kanban board"/><p align="center"><b>Improvement backlog</b><br/><sub>MoSCoW, owner, KPI and a full audit trail</sub></p></td>
<td width="50%"><img src="docs/screenshots/07_sql_lab.png" alt="SQL Lab with the query library"/><p align="center"><b>SQL Lab</b><br/><sub>The 11 documented queries behind every insight</sub></p></td>
</tr>
</table>

<details>
<summary><b>🌙 Dark mode</b></summary>
<br/>
<img src="docs/screenshots/08_overview_dark.png" alt="Executive overview in dark mode"/>
</details>

<br/>

## 🧭 What's inside the app

| Area | View | The question it answers |
|---|---|---|
| **Analyse** | 📊 Executive overview | How healthy is P2P, and where is the money? |
| | 🗺️ Process map | What does the process *really* look like? (event log downloadable as CSV) |
| | 🔀 Variants | Which paths do purchases take, and how far from the happy path? |
| | ⏱️ Bottlenecks | Who and what makes purchases wait? |
| | 🛡️ Compliance | Where is procurement bypassed? |
| | 💶 Payments & cash | Are we paying on time and taking our discounts? |
| | 🏭 Suppliers | Which suppliers cause price variance and invoice blocks? |
| | 🔎 Case explorer | What happened to *this* purchase? (with persistent analyst notes) |
| **Improve** | 🎛️ What-if simulator | What is each fix worth? (saved scenarios) |
| | 📋 Improvement backlog | Who does what, by when, and what changed? (audit trail, CSV export) |
| **Tools** | 🧮 SQL Lab | Show me the query behind that number. (read-only sandbox) |
| | 📚 BA deliverables | BRD, BPMN, user stories, UAT and the findings report, inside the app |

Global filters (department, category, period) recalculate every view.

### ✨ Built to be explored

| Feature | What it does |
|---|---|
| 🎬 **Welcome intro** | A 10-second animated story that sets the scene on the first visit |
| ⌨️ **Command palette** | <kbd>Ctrl</kbd> <kbd>K</kbd> (or <kbd>/</kbd>) jumps to any view, opens a case by ID (`C-001011`) or runs an action; keys <kbd>1</kbd>–<kbd>9</kbd> switch views |
| 🌊 **Living process map** | Particles flow along every path, so the busiest routes are visible at a glance |
| 📈 **Charts that build themselves** | Lines draw in, bars grow, heatmap cells pop and KPIs count up |
| 🏆 **Exploration tour** | The sidebar tracks which of the 12 views you have seen; finish them all for a celebration |
| 🧭 **Story navigation** | Every page ends with "Next up", so the analysis reads like a guided storyline |
| 🎉 **Moments of delight** | Confetti when a scenario is saved or an initiative reaches *Done*, spotlight cards, glass toasts |
| ♿ **Respectful motion** | All animation switches off for users who prefer reduced motion |

<br/>

## ⚙️ How it works

### Analyst workflow

```mermaid
flowchart TB
    subgraph AN["🔍 Understand the AS-IS"]
        direction LR
        A["🗣️ Discover<br/>interviews, SIPOC"] --> B["🗄️ Extract<br/>ERP tables → event log"]
        B --> C["⛏️ Mine<br/>map, variants, waits"]
        C --> D["✅ Validate<br/>walk cases with owners"]
    end
    subgraph IM["🚀 Design the TO-BE"]
        direction LR
        E["🎯 Root cause<br/>5 Whys, fishbone"] --> F["✏️ TO-BE<br/>BPMN, options scored"]
        F --> G["💶 Business case<br/>simulator, ROI"]
        G --> H["📋 Backlog<br/>owners, KPIs, audit"]
    end
    AN --> IM
    classDef step fill:#EFF6FF,stroke:#2563EB,color:#0B1220
    class A,B,C,D,E,F,G,H step
```

### Architecture

```mermaid
flowchart TB
    U(["👤 Analyst / Manager<br/>browser"])

    subgraph FE["🎨 Frontend · vanilla JavaScript, no framework"]
        direction LR
        R["Router · filters · theme"]
        V["12 views"]
        C["Hand-built SVG charts"]
    end

    subgraph BE["⚙️ Backend · FastAPI"]
        direction LR
        API["REST API<br/>+ Pydantic validation"]
        AN["analytics.py<br/>process mining in SQL"]
        SIM["simulator.py<br/>TO-BE business case"]
        SQL["sql_lab.py<br/>read-only sandbox"]
    end

    subgraph DB["🗄️ SQLite · data/p2p.db"]
        direction LR
        M["Master data"]
        T["Transactions"]
        EL["Event log"]
        W["Analyst workspace<br/>(persistent)"]
    end

    U --> FE
    FE -- "JSON over HTTP" --> API
    API --> AN & SIM & SQL
    AN & SIM & SQL --> DB
    API -- "writes + audit trail" --> W

    classDef fe fill:#EFF6FF,stroke:#2563EB,color:#0B1220
    classDef be fill:#ECFDF5,stroke:#059669,color:#064E3B
    classDef db fill:#FFF7ED,stroke:#EA580C,color:#7C2D12
    class R,V,C fe
    class API,AN,SIM,SQL be
    class M,T,EL,W db
```

### Data model: 4 layers, 15 tables

```mermaid
erDiagram
    DEPARTMENTS ||--o{ EMPLOYEES : employs
    DEPARTMENTS ||--o{ REQUISITIONS : raises
    EMPLOYEES ||--o{ APPROVALS : decides
    REQUISITIONS ||--o{ APPROVALS : "needs"
    REQUISITIONS |o--o| PURCHASE_ORDERS : "becomes"
    SUPPLIERS ||--o{ PURCHASE_ORDERS : receives
    PURCHASE_ORDERS ||--o{ GOODS_RECEIPTS : "delivered by"
    PURCHASE_ORDERS |o--o{ INVOICES : "billed by"
    SUPPLIERS ||--o{ INVOICES : sends
    INVOICES ||--o{ PAYMENTS : "settled by"
    CASES ||--|{ EVENT_LOG : "has events"
    CASES ||--o{ CASE_NOTES : "annotated by"
    INITIATIVES ||--o{ INITIATIVE_HISTORY : "audited by"

    CASES {
        text id PK
        real amount_eur
        real cycle_days
        int maverick
        int happy_path
        text variant
    }
    EVENT_LOG {
        int id PK
        text case_id FK
        text activity
        text ts
        text resource
    }
    INITIATIVES {
        int id PK
        text title
        text priority
        text status
        real impact_eur
    }
```

<sub>The <b>event log</b> (case ID, activity, timestamp, resource) is the standard input format for process-mining tools such as Celonis and is the heart of this project.</sub>

### Engineering highlights

<table>
<tr>
<td width="50%" valign="top">

**Backend**
- Process discovery in pure SQL: directly-follows graph with `LEAD()` window functions
- Custom `MEDIAN` and `P90` aggregates registered in SQLite
- Pydantic validation on every write; status changes written to an audit table
- **5-layer SQL sandbox:** read-only connection · SELECT/WITH only · single statement · SQLite authorizer · 4 s timeout + 500-row cap

</td>
<td width="50%" valign="top">

**Frontend**
- Every chart hand-built in SVG: tooltips, crosshairs, no chart library
- Colour-blind-safe palette, validated for light *and* dark mode
- Responsive layout, deep links (`#/cases/C-001011`)
- 22 automated UAT checks run on every push (GitHub Actions); each view responds in < 1 s

</td>
</tr>
</table>

### Continuous deployment

```mermaid
sequenceDiagram
    autonumber
    actor Dev as Developer
    participant GH as GitHub
    participant R as Render
    participant GA as GitHub Actions
    Dev->>GH: git push (main)
    par Deploy
        GH->>R: webhook
        R->>R: pip install · start uvicorn
    and Verify
        GH->>GA: run "Deploy to Render"
        loop every 15 s
            GA->>R: GET /api/health
            R-->>GA: live commit SHA
        end
        GA->>R: smoke test /api/overview
        GA-->>GH: ✅ production deployment recorded
    end
```

<br/>

## 📚 BA deliverables

| | Document | What's inside |
|:-:|---|---|
| 📄 | [**01 · Business Requirements Document**](docs/01_Business_Requirements_Document.md) | Objectives, scope, stakeholders (RACI), FR/NFR with MoSCoW, GDPR, KPIs, risks |
| 🔄 | [**02 · Process Analysis AS-IS / TO-BE**](docs/02_Process_Analysis_AS-IS_TO-BE.md) | Method, SIPOC, BPMN models, pain points and root causes, solution scoring, business case |
| 🧩 | [**03 · User Stories**](docs/03_User_Stories.md) | Epics and stories with Gherkin acceptance criteria |
| ✅ | [**04 · UAT Test Cases**](docs/04_UAT_Test_Cases.md) | 26 test cases traced back to the requirements, plus the defect log |
| 📢 | [**05 · Findings & Recommendations**](docs/05_Findings_and_Recommendations.md) | Management summary and roadmap |
| 🗃️ | [**06 · Data Model & Method**](docs/06_Data_Model_and_Method.md) | ER model, event-log design, KPI definitions, data-generation assumptions |
| 🗺️ | [**BPMN AS-IS**](docs/bpmn/as_is.svg) · [**BPMN TO-BE**](docs/bpmn/to_be.svg) | Swimlane models with 6 lanes, numbered pain points and improvements |
| 🧮 | [**SQL query library**](docs/sql/p2p_analysis_queries.sql) | Every analysis query, documented by business question |

<details>
<summary><b>🗺️ Preview: BPMN AS-IS model</b></summary>
<br/>
<img src="docs/bpmn/as_is.svg" alt="BPMN AS-IS swimlane model with numbered pain points"/>
</details>

<details>
<summary><b>🗺️ Preview: BPMN TO-BE model</b></summary>
<br/>
<img src="docs/bpmn/to_be.svg" alt="BPMN TO-BE swimlane model with numbered improvements"/>
</details>

<br/>

## 🚀 Run it locally

> [!TIP]
> **No installation needed to look around:** open the **[live demo](https://p2p-process-mining.onrender.com)**.
> It runs on a free plan, so if it has been idle the first load takes 30–60 seconds.

**Requirements:** Python 3.10+. No Node, no build step, no external services.

```powershell
git clone https://github.com/gohilniral09-droid/p2p-process-mining.git
cd p2p-process-mining
.\run.ps1          # Windows: creates a venv, installs 3 packages, starts the app
```

```bash
./run.sh           # macOS / Linux
```

Then open **http://127.0.0.1:8000** (interactive API docs at `/docs`). On first start the dataset is generated
automatically in about 3 seconds. `.\run.ps1 -Reset` rebuilds it (and clears your notes, initiatives and scenarios).

<details>
<summary><b>🧪 Run the automated UAT checks</b></summary>
<br/>

With the app running:

```powershell
python tests/uat_api_check.py http://127.0.0.1:8000
```

22 checks: KPI reconciliation against SQL, filters, note persistence, input validation, audit trail, event-log export,
saved scenarios, SQL sandbox security (DELETE / multi-statement / PRAGMA rejected) and performance (each view < 1 s).

</details>

<details>
<summary><b>🔌 API reference (selection)</b></summary>
<br/>

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/overview` · `/api/process-map` · `/api/variants` · `/api/bottlenecks` | Analytics; all accept `dept`, `cat`, `start`, `end` |
| `GET` | `/api/compliance` · `/api/payments` · `/api/suppliers` | Compliance, cash and supplier analytics |
| `GET` | `/api/cases` · `/api/cases/{id}` | Case list (flags, search, sort, paging) and case detail |
| `POST` `DELETE` | `/api/cases/{id}/notes` · `/api/notes/{id}` | Analyst notes |
| `GET` `POST` `PATCH` `DELETE` | `/api/initiatives` | Improvement backlog; `PATCH` writes the audit history |
| `GET` | `/api/initiatives.csv` | Excel-ready export (semicolon, UTF-8 BOM) |
| `POST` | `/api/simulate` · `/api/scenarios` | Business-case simulation and saved scenarios |
| `POST` | `/api/sql/run` | Read-only SQL sandbox |
| `GET` | `/api/event-log.csv` | Event log (case, activity, timestamp, resource): import into Celonis, Disco, ProM or PM4Py |
| `GET` | `/api/health` | Liveness check and deployed commit |

Full interactive docs: **[/docs](https://p2p-process-mining.onrender.com/docs)**

</details>

<details>
<summary><b>📁 Project structure</b></summary>
<br/>

```
p2p-process-mining/
├── backend/        app.py · analytics.py · simulator.py · sql_lab.py · db.py · schema.sql · generate_data.py
├── frontend/       index.html · assets/css/app.css · assets/js/{app,core,charts}.js · assets/js/pages/*
├── docs/           6 BA documents · bpmn/ · sql/ · screenshots/
├── tests/          uat_api_check.py
├── tools/          render_bpmn.py · export_sql.py · capture_screenshots.py
├── .github/        workflows/tests.yml (UAT checks on every push) · deploy.yml (Render release → GitHub deployment)
├── data/           p2p.db (generated, git-ignored)
└── run.ps1 · run.sh · requirements.txt · LICENSE
```

</details>

<br/>

## 🎓 Skills demonstrated

| BA competency | Where to see it |
|---|---|
| 📝 Requirements engineering (BRD, FR/NFR, MoSCoW, RACI) | [`docs/01`](docs/01_Business_Requirements_Document.md) |
| 🔄 Process modelling (BPMN 2.0 swimlanes, AS-IS / TO-BE) | [`docs/02`](docs/02_Process_Analysis_AS-IS_TO-BE.md), [`docs/bpmn/`](docs/bpmn) |
| ⛏️ Process mining & data analysis (event logs, variants, bottlenecks) | Process map, Variants, Bottlenecks |
| 🧮 SQL (window functions, CTEs, custom aggregates) | SQL Lab, [`docs/sql/`](docs/sql/p2p_analysis_queries.sql) |
| 💶 Business case & ROI | What-if simulator, [`docs/02`](docs/02_Process_Analysis_AS-IS_TO-BE.md) |
| 🧩 Agile artefacts (epics, user stories, Gherkin) | [`docs/03`](docs/03_User_Stories.md) |
| ✅ Testing (UAT, traceability, automated checks) | [`docs/04`](docs/04_UAT_Test_Cases.md), [`tests/`](tests) |
| 📢 Stakeholder communication (management summary, roadmap) | [`docs/05`](docs/05_Findings_and_Recommendations.md), Executive overview |
| 📊 Dashboard & KPI design | Overview and all analytics views |
| 🛡️ Compliance awareness (GDPR, segregation of duties, audit trail) | [`docs/01`](docs/01_Business_Requirements_Document.md), backlog history |

<br/>

<!-- ============================== FOOTER ============================== -->
<div align="center">

### 👋 Built by **Niral Gohil**, Business Analyst

<sub>Process analysis · Requirements engineering · Data-driven improvement</sub>

<p>
  <a href="https://github.com/gohilniral09-droid"><img src="https://img.shields.io/badge/GitHub-gohilniral09--droid-181717?style=for-the-badge&logo=github" alt="GitHub profile"/></a>
  <a href="https://p2p-process-mining.onrender.com"><img src="https://img.shields.io/badge/Live%20demo-open-2563EB?style=for-the-badge&logo=render&logoColor=white" alt="Live demo"/></a>
</p>

<sub>If this case study was useful, a ⭐ on the repo is appreciated · Released under the <a href="LICENSE">MIT licence</a>.</sub>

<a href="#top">⬆ Back to top</a>

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:0B1220,50:1E3A8A,100:2563EB&height=130&section=footer&animation=fadeIn" width="100%" alt=""/>

</div>
