# Process Analysis: AS-IS / TO-BE
### Procure-to-Pay · Nordwerk Industrietechnik GmbH (fictional) · FY 2025

**Author:** Niral Gohil, Business Analyst · **Method:** event-log process mining combined with interviews, workshops and observation

---

## 1. Approach
| Step | What was done | Output |
|---|---|---|
| 1. Discovery | 9 stakeholder interviews; 2 workshops with Procurement and AP; 1 day observing AP invoice entry | Symptom list, SIPOC, draft AS-IS |
| 2. Data | Extracted requisitions, approvals, POs, goods receipts, invoices and payments; built an event log with case ID, activity, timestamp and resource | 3,400 cases · 31,175 events |
| 3. Process mining | Discovered the process (directly-follows graph), variants, waiting times and rework loops | Fact-based AS-IS model |
| 4. Validation | Walked through the discovered map with process owners; checked outliers case by case in the Case Explorer | Validated pain points |
| 5. Root-cause analysis | 5 Whys and a fishbone per pain point in workshops | Root causes |
| 6. TO-BE design | Designed the target process; evaluated solution options on benefit, cost, risk and feasibility | TO-BE model, business case |

**SIPOC (summary)**

| Suppliers | Inputs | Process | Outputs | Customers |
|---|---|---|---|---|
| Departments, suppliers, ERP | Demand, budget, catalogs, contracts, invoices | Requisition → Approval → PO → Goods receipt → Invoice → Payment | Delivered goods, posted invoice, payment | Requesting departments, suppliers, Finance |

## 2. AS-IS process model

![AS-IS BPMN](bpmn/as_is.svg)

### AS-IS process KPIs (FY 2025)
| KPI | Value |
|---|---|
| Cases / spend | 3,400 / €17.45M |
| Distinct process variants | 43 (top 3 cover 69.6 %) |
| Happy-path rate | 66.0 % |
| Median end-to-end cycle (PR → payment) | 46.7 days (includes payment terms) |
| Median requisition → PO | 7.1 days |
| Median wait per approval step | 2.9 days |
| Requisitions reworked after rejection | 9.3 % |
| Maverick cases / spend | 10.2 % / 9.9 % |
| First-time match rate | 76.6 % |
| Touchless invoices | 36.2 % |
| On-time payments | 95.0 % |
| Discount capture | 71.2 % |

## 3. Pain points (numbered as in the AS-IS model)

| # | Pain point | Evidence from the data | Root cause (5 Whys) | Impact |
|---|---|---|---|---|
| 1 | **Slow Level-1 approval in some departments** | Engineering L1 median **3.9 days** vs. 1.9 days for the median department; P90 ≈ 10 days | Department head travels often; no deputy rule; approvals only through the ERP desktop client | Delayed POs and urgent orders, which push requesters towards maverick buying |
| 2 | **Single-person Level-2 bottleneck** | One approver handles **1,923 of 2,268** L2 approvals (85 %), median 3.2 days; Aug and Dec peaks | Threshold of €1,000 for L2 is far too low; deputy only used informally | Every order ≥ €1,000 waits a second time |
| 3 | **Maverick buying** | **347 cases (€1.72M)** started with an invoice; PO created **~5 days after** the invoice. Marketing 29.9 %, Facilities 21.4 % | No catalogs for services; slow approval (#1, #2); no consequence for PO-less invoices | Off-contract prices (≈ 8 % premium), no budget control, AP rework |
| 4 | **Manual invoice capture** | 1,835 paper/PDF invoices; median receipt → cleared **3.9 days (PDF) and 6.7 days (paper) vs. 0.9 days (e-invoice)** | Only a third of suppliers send structured e-invoices; nobody owns supplier onboarding | Effort, delay and missed discounts |
| 5 | **3-way-match exceptions** | 23.4 % of invoices blocked (price 273, quantity 176, no PO 347); median **~7 days** to resolve; 3 suppliers with a variance rate above 30 % | Outdated price master data; no tolerance rule; clarification by e-mail | Late payments, AP and buyer effort |
| 6 | **Lost early-payment discounts** | **€41k of €142k** offered discount lost (capture 71.2 %) | Payment runs plan for the due date, not the discount date; slow invoice clearing (#4, #5) | Direct margin loss |
| 7 | **Duplicate payments** | 46 duplicate invoices; **15 paid twice (€106k)** | Duplicate check compares only the exact invoice number ("RE-12345" vs. "RE12345") | Direct cash loss and recovery effort |

### Example: 5 Whys for pain point 3 (maverick buying)
1. *Why do invoices arrive without a PO?* Departments order directly from suppliers.
2. *Why do they order directly?* The official route takes a week for a €400 service.
3. *Why does it take a week?* Two approvals are required, and there is no catalog for recurring services.
4. *Why is there no catalog?* Procurement focuses on direct materials, and services were never categorised.
5. *Why is there no consequence?* AP creates a retroactive PO and pays anyway, so the shortcut works.

→ **Root causes:** missing catalogs for services, over-engineered approvals, and no "No PO, No Pay" enforcement.

## 4. TO-BE process model

![TO-BE BPMN](bpmn/to_be.svg)

### Improvements (numbered as in the TO-BE model)
| # | Change | Addresses pain point | Expected effect |
|---|---|---|---|
| 1 | Rule engine: catalog orders < €1,000 within budget are **auto-approved**; monthly post-hoc review | 1, 2 | 459 orders per year skip approval (−1 day median) |
| 2 | **Level 2 only ≥ €10,000**; deputy and escalation after 2 / 4 working days | 1, 2 | 1,830 fewer L2 approvals |
| 3 | **Catalogs and frame contracts** for Facilities and Marketing services; "No PO, No Pay" | 3 | Maverick spend −60 % |
| 4 | **E-invoicing** (XRechnung / ZUGFeRD) for top suppliers by volume | 4, 6 | Clearing time −3 days; touchless rate ≥ 65 % |
| 5 | **Auto 3-way match** with ±2 % / €50 tolerance, plus **fuzzy duplicate check** | 5, 7 | First-time match ≥ 90 %; duplicate payments eliminated |
| 6 | **Discount-optimised payment proposal** | 6 | Discount capture ≥ 95 % |

## 5. Gap analysis
| Dimension | AS-IS | TO-BE | Gap / change required | Owner |
|---|---|---|---|---|
| Approval policy | Blanket L1 for all, L2 ≥ €1k, L3 ≥ €10k | Rule-based: auto < €1k catalog, L2 ≥ €10k | New approval matrix; ERP workflow configuration | Head of Procurement, IT |
| Requisitioning | Free-text PR | Guided buying from catalogs | Catalog content for top categories | Category managers |
| Policy enforcement | PO-less invoices paid after a retroactive PO | "No PO, No Pay" with an exempt list | Policy, supplier communication, AP procedure | CPO, AP |
| Invoice receipt | Paper, PDF, e-invoice mixed | Structured e-invoice by default | Supplier onboarding campaign; e-invoice inbox | AP |
| Matching | Manual on any deviation | Automatic within tolerance | Tolerance rule; price master clean-up | AP, Procurement |
| Duplicate control | Exact invoice-number match | Fuzzy: supplier + amount + date ±30 d + normalised number | New check before posting | AP, IT |
| Payment | Due-date driven | Discount-date driven | Payment proposal logic | Treasury |
| Transparency | None | Monthly KPI dashboard, drillable to cases | P2P Lens in operation | BA / Process owners |

## 6. Solution options evaluation
Three options were evaluated with stakeholders on weighted criteria (score 1–5).

| Criterion | Weight | A: Configure existing ERP workflow + policy | B: New P2P suite (SaaS) | C: Policy changes only |
|---|---|---|---|---|
| Business benefit | 30 % | 4 | 5 | 2 |
| Cost (one-off + run) | 25 % | 4 | 2 | 5 |
| Implementation risk | 20 % | 4 | 2 | 4 |
| Feasibility / time to value | 15 % | 4 | 2 | 5 |
| Change effort for users | 10 % | 3 | 2 | 4 |
| **Weighted score** | | **3.9** | **2.9** | **3.8** |

**Recommendation: Option A.** Configure the existing ERP for rule-based approvals, tolerance matching, duplicate checks and payment proposals, and add the policy changes and e-invoice onboarding. Option C scores well on cost but cannot fix pain points 4–7. Option B should be reconsidered in 2027, once the processes are stable ("fix the process before you buy a tool").

## 7. Next steps
See *05 Findings & Recommendations* for the business case and roadmap, and *03 User Stories* for the delivery backlog.
