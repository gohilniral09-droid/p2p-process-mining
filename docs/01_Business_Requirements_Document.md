# Business Requirements Document (BRD)
## Procure-to-Pay Process Analysis & Optimisation: "P2P Lens"

| | |
|---|---|
| **Company** | Nordwerk Industrietechnik GmbH (fictional mid-sized manufacturer, ~450 employees, Bavaria) |
| **Document owner** | Niral Gohil, Business Analyst |
| **Sponsor** | CFO |
| **Version / status** | 1.0, approved for implementation |
| **Related documents** | 02 Process Analysis · 03 User Stories · 04 UAT · 05 Findings & Recommendations · 06 Data Model |

> **Note:** This is a portfolio case study. The company, people and data are fictional. The dataset is synthetic but realistic: 3,400 purchase cases and about 31,000 process events for FY 2025.

---

## 1. Executive summary
Procurement and Accounts Payable report long lead times, frequent invoice exceptions and late payments, but no one can quantify where time and money are lost. The P2P process runs across five departments and three systems (ERP, e-mail, paper). Nobody has an end-to-end view.

This initiative will:
1. Make the real AS-IS process visible by **mining the event log** from ERP records.
2. **Quantify** bottlenecks, compliance gaps and financial leakage.
3. Design and justify a **TO-BE process**, with a business case management can decide on.
4. Provide a **persistent analysis workspace** to track improvement initiatives through delivery.

The analysis identified **≈ €299k of annual value at stake**. The recommended TO-BE scenario returns **≈ €250k per year** with a payback period of **under 6 months**.

## 2. Background & problem statement
| Symptom (stakeholder interviews) | Who reported it |
|---|---|
| "Simple orders take a week before the PO goes out." | Production, Maintenance |
| "We spend our mornings typing invoices and chasing buyers about price differences." | Accounts Payable |
| "Suppliers call us about late payments, and we still miss Skonto." | Treasury |
| "Some departments order directly from suppliers and send us the invoice afterwards." | Procurement |
| "I approve hundreds of small requests I never reject." | Head of Procurement |

**Problem statement:** The P2P process has no end-to-end transparency. Approvals are slow, buying without a PO is common, and invoice handling is manual. As a result, cycle times are long, controls are weak, and avoidable cash is lost through missed discounts, duplicate payments and off-contract prices.

## 3. Business objectives & success KPIs
| ID | Objective (SMART) | KPI | Baseline FY 2025 | Target (12 months) |
|---|---|---|---|---|
| OBJ-1 | Reduce requisition-to-PO lead time | Median PR → PO days | 7.1 days | ≤ 3 days |
| OBJ-2 | Increase process compliance | Maverick spend share | 9.9 % | ≤ 3 % |
| OBJ-3 | Increase invoice automation | Touchless invoice rate | 36.2 % | ≥ 65 % |
| OBJ-4 | Improve invoice quality | First-time match rate | 76.6 % | ≥ 90 % |
| OBJ-5 | Stop cash leakage | Discount capture rate · duplicate payments | 71.2 % · €106k | ≥ 95 % · €0 |
| OBJ-6 | Transparency | Process KPIs available monthly, drillable to case level | none | available |

## 4. Scope
**In scope**
- End-to-end P2P for indirect and direct materials: requisition → approval → PO → goods receipt → invoice → payment.
- All 8 requesting departments, Procurement, Accounts Payable, Treasury.
- Event-log extraction, process mining, KPI dashboard, TO-BE design, business case, improvement backlog.

**Out of scope**
- Supplier sourcing and tendering (Source-to-Contract).
- Travel & expenses, payroll.
- Selecting an ERP vendor. The evaluation of options in the process analysis covers only the configuration choices.

## 5. Stakeholders (RACI)
| Stakeholder | Role in project | Analysis | TO-BE design | Approval policy | Sign-off |
|---|---|---|---|---|---|
| CFO | Sponsor | I | A | A | A |
| Head of Procurement | Process owner (Purchase) | C | R | R | C |
| Head of Accounts Payable | Process owner (Invoice / Pay) | C | R | C | C |
| Department heads (8) | Approvers L1, requesters | C | C | C | I |
| IT / ERP team | System configuration | C | C | I | I |
| Works council (Betriebsrat) | Co-determination on employee data analysis | C | I | I | C |
| Data Protection Officer | GDPR / DSGVO review | C | I | I | C |
| **Business Analyst** | Requirements, analysis, design, UAT | **R** | **R** | C | R |

## 6. Current state (summary)
The full analysis is in *02 Process Analysis*. In short:
- **43 process variants** for one standard process. Only **66 %** of cases follow the happy path.
- Median **2.9 days per approval step**, and Engineering needs 3.9 days at Level 1. **One person approves 85 % of all Level-2 requests.**
- **459 catalog orders under €1,000** waited a combined **823 days** for approval. Only 6 were rejected.
- **10.2 %** of cases (9.9 % of spend) are **maverick buying**: the invoice arrives first and the PO is created afterwards.
- **23 %** of invoices are blocked at 3-way match, with a median of about 7 days to resolve.
- **€41k** of early-payment discounts lost; **15 duplicate invoices paid twice (€106k)**.

## 7. Business requirements
| ID | Requirement | Priority | Objective |
|---|---|---|---|
| BR-01 | Low-value catalog orders within budget shall be approved without manual intervention. | Must | OBJ-1 |
| BR-02 | Approval levels shall depend on value and risk, not apply as a blanket rule. Level-2 approval only ≥ €10,000. | Must | OBJ-1 |
| BR-03 | Approvals shall support delegation and escalation (reminder after 2 working days, deputy after 4). | Should | OBJ-1 |
| BR-04 | Invoices without a valid PO shall not be paid ("No PO, No Pay"), except for a defined list of exempt categories. | Must | OBJ-2 |
| BR-05 | Departments with high maverick rates shall get catalogs or frame contracts for their recurring needs. | Should | OBJ-2 |
| BR-06 | Suppliers shall be onboarded to structured e-invoicing (XRechnung / ZUGFeRD), prioritised by invoice volume. | Must | OBJ-3 |
| BR-07 | Invoices matching PO and goods receipt within tolerance (±2 % or €50) shall be posted automatically. | Must | OBJ-3, OBJ-4 |
| BR-08 | Potential duplicate invoices shall be detected and held before posting. | Must | OBJ-5 |
| BR-09 | Payment proposals shall prioritise invoices with an expiring early-payment discount. | Must | OBJ-5 |
| BR-10 | Process KPIs shall be available monthly, filterable by department, category and period, and drillable to single cases. | Must | OBJ-6 |
| BR-11 | Improvement initiatives shall be tracked with owner, KPI, impact, status and audit trail. | Should | OBJ-6 |

## 8. Functional requirements: P2P Lens analytics workspace
| ID | Requirement | Traces to |
|---|---|---|
| FR-01 | The system shall reconstruct an event log (case, activity, timestamp, resource) from requisition, approval, PO, goods receipt, invoice and payment records. | BR-10 |
| FR-02 | The system shall display an executive overview with KPIs, a trend per month and automatically generated key findings. | BR-10 |
| FR-03 | The system shall discover and display a process map (directly-follows graph), switchable between frequency and median wait time, with a filter for rare paths. | BR-10 |
| FR-04 | The system shall list process variants with case count, share and median cycle time, and open a variant on the process map. | BR-10 |
| FR-05 | The system shall analyse approval waiting time by department × level, by approver and by month. | BR-01–03 |
| FR-06 | The system shall analyse maverick buying, 3-way-match exceptions and duplicate invoices. | BR-04, 07, 08 |
| FR-07 | The system shall analyse payment punctuality, discount capture and invoice channel efficiency. | BR-06, 09 |
| FR-08 | All analysis views shall respect a global filter (department, category, period). | BR-10 |
| FR-09 | Users shall be able to search, filter and open single cases, with timeline, documents and wait times. | BR-10 |
| FR-10 | Users shall be able to add, view and delete persistent analyst notes on cases. | BR-11 |
| FR-11 | Users shall be able to model TO-BE levers in a what-if simulator, change assumptions, and save and reload scenarios. | Business case |
| FR-12 | Users shall be able to manage improvement initiatives on a Kanban board (create, edit, move, delete) with an automatic audit trail and CSV export. | BR-11 |
| FR-13 | Users shall be able to run read-only SQL against the data model, with a library of documented analysis queries. | Transparency |

## 9. Non-functional requirements
| ID | Category | Requirement |
|---|---|---|
| NFR-01 | Performance | Every dashboard view loads in < 1 s for 3,400 cases / 31k events (measured: max ≈ 220 ms per API call). |
| NFR-02 | Security | The SQL Lab is strictly read-only: read-only connection, statement allow-list, SQLite authorizer, 4 s time limit, 500-row cap. |
| NFR-03 | Data protection (GDPR / DSGVO) | Employee names in the event log are pseudonymised in production. Analysis is done at process level and never used to assess individual performance (agreement with the works council, §87 (1) No. 6 BetrVG). |
| NFR-04 | Usability | Responsive layout, light and dark mode, keyboard-accessible controls, colour-blind-safe palette. Status colours always come with an icon and a label. |
| NFR-05 | Auditability | Every change to an initiative is written to an immutable history table. |
| NFR-06 | Portability | Runs locally with Python 3.11+ and no external services. |

## 10. Assumptions, constraints, dependencies
- **Assumptions:** fully-loaded FTE cost €62/h; 9 minutes per manual approval; 8 % price premium on off-contract buying; €14.50 / €9.20 / €3.10 processing cost per paper / PDF / e-invoice. All of these can be edited in the simulator.
- **Constraints:** Germany's B2B e-invoicing mandate (Wachstumschancengesetz) is phasing in, and receiving e-invoices has been mandatory since 01/2025. The works council must agree before process mining is used in production.
- **Dependencies:** ERP workflow configuration (IT); supplier cooperation for e-invoicing.

## 11. Risks
| Risk | Probability | Impact | Mitigation |
|---|---|---|---|
| Department heads resist losing approval control | Medium | Medium | Monthly post-hoc review report; budget check stays in place |
| Suppliers slow to adopt e-invoicing | High | Medium | Prioritise top 30 suppliers by volume; offer a supplier portal as a fallback |
| "No PO, No Pay" disrupts urgent purchases | Medium | High | Exempt-category list, emergency PO process, 3-month grace period |
| Works council concerns about monitoring | Medium | High | Early involvement, pseudonymisation, process-level KPIs only |

## 12. Glossary
| Term | Meaning |
|---|---|
| P2P | Procure-to-Pay: from purchase need to supplier payment |
| PR / PO | Purchase requisition / purchase order |
| Maverick buying | Purchasing outside the agreed process (no PO, or off-contract) |
| 3-way match | Check of PO ↔ goods receipt ↔ invoice for price and quantity |
| Skonto | Early-payment discount (for example 2 % within 10 days) |
| XRechnung / ZUGFeRD | German structured e-invoice formats (EN 16931) |
| Happy path | Case without rework, block, maverick step, late payment or duplicate |
| Variant | A unique sequence of activities that a case follows |

## 13. Sign-off
| Role | Name | Decision | Date |
|---|---|---|---|
| Sponsor (CFO) | *fictional* | Approved | 2026-01-20 |
| Process owner Procurement | *fictional* | Approved | 2026-01-20 |
| Process owner AP | *fictional* | Approved with comment: e-invoicing in phase 2 | 2026-01-21 |
| Business Analyst | Niral Gohil | Author | 2026-01-15 |
