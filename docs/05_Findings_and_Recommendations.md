# Findings & Recommendations
### Management summary: Procure-to-Pay, FY 2025 · Nordwerk Industrietechnik GmbH (fictional)

**Prepared for:** CFO, Head of Procurement, Head of Accounts Payable · **Prepared by:** Niral Gohil, Business Analyst

---

## At a glance
> Two thirds of purchases follow the designed process. The rest create wait time, rework and cash leakage worth **≈ €299k per year**. A configuration-led TO-BE (no new software licence) recovers **≈ €250k per year**, pays back in **< 6 months**, and frees **≈ 610 hours** of office capacity.

| | FY 2025 (AS-IS) | Target (TO-BE) |
|---|---|---|
| Requisition → PO (median) | 7.1 days | ≤ 3 days |
| Happy-path rate | 66 % | ≥ 85 % |
| Maverick spend | 9.9 % (€1.72M) | ≤ 3 % |
| First-time match rate | 76.6 % | ≥ 90 % |
| Touchless invoices | 36 % | ≥ 65 % |
| Discount capture | 71 % | ≥ 95 % |
| Duplicate payments | €106k | €0 |

## Key findings
**F1. Approval adds days, not control.**
The median wait is 2.9 days per approval step. 459 catalog orders under €1,000 waited a combined **823 days** for approval, and only **6 (1.3 %)** were rejected. Engineering's Level-1 approval takes **3.9 days**, twice the company median.

**F2. One person is a structural bottleneck.**
The Head of Procurement approves **85 %** of all Level-2 requests (1,923 of 2,268), because the threshold for Level 2 is only €1,000. Waits peak in August and late December.

**F3. One in ten purchases bypasses procurement.**
In **347 cases (€1.72M)** the goods were ordered informally and the PO was created about 5 days after the invoice. Marketing (29.9 % of cases) and Facilities (21.4 %) have no catalogs for their recurring services.

**F4. Invoice handling is still largely manual.**
1,835 invoices (54 %) arrived as paper or PDF. They take a median of **3.9 days (PDF) and 6.7 days (paper)** to clear, compared with **0.9 days** for e-invoices. Germany's B2B e-invoicing mandate makes the change unavoidable.

**F5. Nearly a quarter of invoices are blocked.**
Price variances (273), quantity variances (176) and missing POs (347) each block invoices for about **7–9 days**. Three suppliers have a variance rate above 30 %.

**F6. Cash leaks out.**
**€41k** of early-payment discounts were lost, and **15 duplicate invoices (€106k) were paid twice** because the invoice numbers differed only in formatting ("RE-12345" vs. "RE12345").

## Recommendations & business case
| # | Recommendation | Annual value | Effort | Priority |
|---|---|---|---|---|
| R1 | Duplicate-invoice detection rule (fuzzy match) | €101k | S | **Quick win** |
| R2 | "No PO, No Pay" plus catalogs for Facilities and Marketing (−60 % maverick) | €92k | M | Must |
| R3 | Discount-optimised payment proposal (recover 70 % of lost Skonto) | €29k | S | **Quick win** |
| R4 | Level-2 approval only ≥ €10,000; deputy and escalation rule | €17k + 3.4 days faster | S | **Quick win** |
| R5 | E-invoicing for 50 % of paper/PDF volume | €7k + 3.1 days faster | L | Should (mandatory by 2028) |
| R6 | Auto-approve catalog orders < €1,000 within budget | €4k + 1 day faster | S | Must (lead time) |
| | **Total (default scenario)** | **≈ €250k / year** | | |

**Investment:** ≈ €120k one-off (ERP configuration, supplier onboarding, catalog set-up, change management).
**Payback:** 5.8 months · **3-year ROI:** ≈ 526 % · **Capacity freed:** ≈ 613 h / year (≈ 0.4 FTE).

> The values come from the *What-if simulator* in P2P Lens, calculated on the actual 2025 cases. Every assumption (hourly cost, off-contract premium, processing cost per invoice) is visible and editable there. Approval levers mainly reduce lead time; their € value only counts approver time, so it is conservative.

## Roadmap
| Phase | Timing | Scope | KPI checkpoint |
|---|---|---|---|
| **1. Quick wins** | Months 0–3 | R1 duplicate check · R3 payment proposal · R4 approval matrix | Duplicate payments €0; L2 approvals −80 % |
| **2. Compliance** | Months 2–6 | R2 policy + catalogs (Facilities, Marketing) · R6 auto-approval | Maverick ≤ 5 %; PR → PO ≤ 4 days |
| **3. Automation** | Months 4–12 | R5 e-invoicing (top 30 suppliers) · tolerance matching | Touchless ≥ 65 %; first-time match ≥ 90 % |
| **4. Sustain** | Ongoing | Monthly KPI review in P2P Lens; initiative backlog | All targets |

## Change management (ADKAR)
| Stage | Action |
|---|---|
| Awareness | Show department heads *their own* data: waits, maverick share and examples from the Case Explorer |
| Desire | Position auto-approval as giving back time, with control retained through the monthly post-hoc review |
| Knowledge | 30-minute training per department on guided buying and catalogs; AP training on the exception queue |
| Ability | Hypercare for 4 weeks after go-live; super-users per department |
| Reinforcement | Monthly maverick report; KPI review in the management meeting |

## Risks to the business case
- **Supplier adoption of e-invoicing** is slower than planned → mitigated by the supplier portal fallback; the business case still holds without R5.
- **Works council** does not agree to process mining in production → process-level KPIs only, with pseudonymised resources.
- **Exempt categories for "No PO, No Pay"** are defined too broadly → reviewed quarterly by the CPO.

## Decision requested
1. Approve the TO-BE process and the new approval matrix.
2. Approve a budget of €120k for phases 1–3.
3. Nominate process owners for Purchase (Head of Procurement) and Invoice-to-Pay (Head of AP).
