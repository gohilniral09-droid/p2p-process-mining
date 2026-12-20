# Data Model & Method
### How P2P Lens turns ERP records into a process

---

## 1. Architecture
```
 ERP extracts (synthetic)          SQLite database (data/p2p.db)              FastAPI backend               Browser (SPA)
 ───────────────────────          ─────────────────────────────             ───────────────               ──────────────
 requisitions, approvals,   ──►   Layer 1  master data                ──►   /api/overview         ──►    Dashboard, process map,
 POs, goods receipts,             Layer 2  transactions                     /api/process-map             variants, bottlenecks,
 invoices, payments               Layer 3  cases + event_log                /api/variants …              case explorer, simulator,
                                  Layer 4  analyst workspace  ◄──────────   /api/initiatives …   ◄──     backlog, SQL Lab
                                           (notes, initiatives,             /api/scenarios
                                            audit trail, scenarios)         /api/sql/run (read-only)
```
- **Backend:** Python 3.11, FastAPI, SQLite (raw SQL, window functions, custom `MEDIAN()` and `P90()` aggregates).
- **Frontend:** dependency-free JavaScript (ES modules). Every chart is hand-built SVG or HTML, so the app works offline.
- **Persistence:** analyst notes, initiatives (with audit trail) and simulator scenarios are stored in the same database.

## 2. Entity-relationship model
| Table | Key | Relationships | Purpose |
|---|---|---|---|
| `departments` | id | 1 : n employees, requisitions, cases | Cost centres and budgets |
| `employees` | id | n : 1 departments | Requesters, approvers L1–L3, buyers, AP clerks |
| `suppliers` | id | 1 : n purchase_orders, invoices | Terms, Skonto, contract and e-invoice flags |
| `requisitions` | id (PR-…) | 1 : 1 case · 1 : n approvals | Purchase requests |
| `approvals` | id | n : 1 requisitions, employees | One row per approval decision, incl. wait time |
| `purchase_orders` | id (PO-…) | 1 : 1 case · n : 1 supplier | `retroactive = 1` → PO created after the invoice |
| `goods_receipts` | id | n : 1 purchase_orders | On-time flag versus the promised date |
| `invoices` | id (INV-…) | n : 1 case, PO, supplier | Channel, 3-way-match status, block, duplicate link |
| `payments` | id | n : 1 invoices | Discount taken, days late |
| `cases` | id (C-…) | 1 : n event_log | One row per purchase: flags, variant, cycle time |
| `event_log` | id | n : 1 cases | **case_id · activity · timestamp · resource** |
| `initiatives` / `initiative_history` | id | 1 : n | Improvement backlog plus immutable audit trail |
| `case_notes` | id | n : 1 cases | Analyst evidence |
| `scenarios` | id | none | Saved what-if scenarios (JSON parameters and results) |

## 3. Event-log design
| Activity | Source table / field | Resource |
|---|---|---|
| Create Purchase Requisition | `requisitions.created_at` | Requester |
| Approve PR (Level 1 / 2 / 3) | `approvals.decided_at` where decision = Approved | Approver |
| Reject PR · Rework PR | `approvals` (Rejected) · resubmission | Approver · Requester |
| Create Purchase Order · Send PO to Supplier | `purchase_orders.created_at / sent_at` | Buyer or *SYSTEM (Catalog)* |
| Record Goods Receipt | `goods_receipts.received_at` | Requester |
| Receive Invoice | `invoices.received_at` | AP clerk |
| Block Invoice · Resolve Invoice Block | `invoices.blocked` · `block_resolved_at` | AP clerk · Buyer |
| Clear Invoice | `invoices.cleared_at` | AP clerk or *SYSTEM (Auto-Match)* |
| Reject Duplicate Invoice | duplicate caught by AP | AP clerk |
| Pay Invoice | `payments.paid_at` | *SYSTEM (Payment Run)* |

**Case notion:** one case = one purchase (requisition or, for maverick buying, the first invoice). The **variant** is the ordered activity sequence of a case.

## 4. KPI definitions
| KPI | Definition | SQL basis |
|---|---|---|
| End-to-end cycle time | Last event − first event per case (median) | `MEDIAN(cases.cycle_days)` |
| Requisition → PO | `purchase_orders.created_at − requisitions.created_at` (median) | join PO ↔ PR |
| Approval wait | Requested → decided per approval step (median, P90) | `approvals.wait_hours` |
| Happy-path rate | Cases with no maverick step, rework, invoice block, late payment or duplicate | `AVG(cases.happy_path)` |
| Maverick share | Cases (or spend) without a requisition / PO before the invoice | `cases.maverick` |
| First-time match rate | 1 − share of cases with an invoice block | `cases.invoice_blocked` |
| Touchless invoice rate | E-invoices cleared without a block | `invoices.channel, blocked` |
| On-time payment | Paid on or before the due date | `payments.days_late = 0` |
| Discount capture | Discount taken ÷ discount offered | `payments.discount_taken_eur / invoices.discount_available_eur` |
| Directly-follows relation | Activity *b* immediately follows *a* in the same case | `LEAD(activity) OVER (PARTITION BY case_id ORDER BY ts)` |

## 5. Synthetic data: assumptions (transparency)
The dataset is generated by `backend/generate_data.py` (seed 42, reproducible). It simulates behaviour that is typical of a German Mittelstand manufacturer:
- **Volume:** 3,400 purchases in 2025, with seasonality (more in Q1/Q4, slower approvals in August and late December), working hours only, and payment runs on Tuesdays and Fridays.
- **Amounts:** log-normal per category (for example office supplies €180 median, raw materials €6,500).
- **Approvals:** L1 for all, L2 ≥ €1,000, L3 ≥ €10,000. Department-specific speed; ~6 % rejection rate (≈ 0.6 % for low-value catalog orders).
- **Maverick buying:** department-specific probability (Marketing 27 %, Facilities 22 %, Production 4 %).
- **Invoices:** channel driven by the supplier's e-invoice capability; price and quantity variances driven by a hidden supplier "quality" trait; ~1.3 % duplicates, ~70 % caught.
- **Payments:** discount taken only if the invoice is cleared before the deadline, plus a 4 % random liquidity hold.

All findings in this case study come from this data. The method and the SQL carry over unchanged to a real ERP extract (for example SAP tables EBAN, EKKO/EKPO, MSEG, RBKP, BSAK, CDHDR).

## 6. Data protection (GDPR / DSGVO) & co-determination
- Process mining processes employee data (who approved what, and when). In production:
  - **Pseudonymise** the resource field. Show roles, not names.
  - Analyse at **process level** only. No individual performance ranking.
  - Involve the **works council** before go-live (§87 (1) No. 6 BetrVG: technical systems able to monitor employees) and conclude a works agreement (Betriebsvereinbarung).
  - Document the processing in the **record of processing activities** (Art. 30 GDPR); consider a DPIA (Art. 35).
- Supplier data is business data. Keep it to the minimum the analysis needs.
