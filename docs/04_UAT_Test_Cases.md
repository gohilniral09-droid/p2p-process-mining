# UAT Test Plan & Test Cases
### P2P Lens: release 1.0 (Epic E1 "Process transparency")

**Author / UAT coordinator:** Niral Gohil, Business Analyst · **Test type:** User Acceptance Test (black box, business scenarios)

---

## 1. Test plan
| Item | Definition |
|---|---|
| **Scope** | US-01 – US-06 (P2P Lens), plus simulator, SQL Lab and non-functional requirements NFR-01, NFR-02 and NFR-05 |
| **Out of scope** | ERP configuration stories E2 – E5. Their UAT runs in the ERP test system in phase 2; test cases are prepared in section 4. |
| **Testers** | Head of Procurement, Head of AP, Treasury analyst, Business Analyst |
| **Environment** | Local test instance, dataset FY 2025 (3,400 cases), Chrome / Edge, 1440 px and 1280 px |
| **Entry criteria** | Build deployed; test data loaded; acceptance criteria agreed; testers briefed |
| **Exit criteria** | 100 % of *Must* test cases executed; 0 open critical or high defects; process-owner sign-off |
| **Defect severity** | Critical (blocks business use) · High (wrong figures) · Medium (workaround exists) · Low (cosmetic) |

## 2. Test cases: P2P Lens release 1.0
| TC | Story | Scenario | Steps | Expected result | Result |
|---|---|---|---|---|---|
| TC-01 | US-01 | KPIs load | Open Executive overview | 10 KPI tiles, hero value at stake, 2 trend charts, department table shown | ✅ Pass |
| TC-02 | US-01 | Global filter | Select department "Marketing" | All KPIs recalculate; maverick share differs from the company total | ✅ Pass |
| TC-03 | US-01 | Findings link | Click "See bottlenecks" in a finding | Bottlenecks page opens with the same filter | ✅ Pass |
| TC-04 | US-01 | Reconciliation | Compare "Purchase cases" with `SELECT COUNT(*) FROM cases` in the SQL Lab | Identical (3,400) | ✅ Pass |
| TC-05 | US-02 | Map frequency | Open Process map | 15 activities, start/end, paths with counts; red border on exception steps | ✅ Pass |
| TC-06 | US-02 | Map performance | Switch to "Performance" | Paths coloured by median wait; labels show hours or days | ✅ Pass |
| TC-07 | US-02 | Rare paths | Set slider to 2 % | Paths < 2 % hidden; "Hidden (rare)" count increases | ✅ Pass |
| TC-08 | US-03 | Variant → map | Click variant #3 on Variants | Map opens filtered to that variant | ✅ Pass |
| TC-09 | US-04 | Heatmap | Open Bottlenecks; hover Engineering / Level 1 | Tooltip shows approvals, median and P90 | ✅ Pass |
| TC-10 | US-05 | Open case | Case explorer → filter "Maverick (no PO)" → open first case | Drawer shows timeline starting with "Receive Invoice", "Retroactive" PO badge | ✅ Pass |
| TC-11 | US-05 | Add note | Add note (tag Root cause) | Note appears, "Note saved" toast; count shown in list | ✅ Pass |
| TC-12 | US-05 | Note persistence | Reload page, reopen case | Note still present | ✅ Pass |
| TC-13 | US-05 | Empty note | Submit empty note | Nothing is saved | ✅ Pass |
| TC-14 | US-06 | Move initiative | Drag card from "Analysed" to "Approved" | Status saved; audit trail shows old → new | ✅ Pass |
| TC-15 | US-06 | Validation | Create initiative with title "ab" | Rejected with a validation message (min. 3 characters) | ✅ Pass |
| TC-16 | US-06 | CSV export | Click "Export CSV" | Semicolon-separated UTF-8 file opens correctly in Excel (DE locale) | ✅ Pass |
| TC-17 | Simulator | Lever change | Move "Maverick spend moved onto contracts" from 60 % to 100 % | Annual savings increase; payback decreases | ✅ Pass |
| TC-18 | Simulator | Save / load scenario | Save "Conservative"; change levers; Load | Levers restored exactly | ✅ Pass |
| TC-19 | NFR-02 | SQL read-only | Run `DELETE FROM cases` | Rejected: "Only SELECT … allowed"; data unchanged | ✅ Pass |
| TC-20 | NFR-02 | SQL injection via 2nd statement | Run `WITH x AS (SELECT 1) SELECT * FROM x; DROP TABLE cases` | Rejected: "Only one statement at a time" | ✅ Pass |
| TC-21 | NFR-02 | Authorizer | Run `SELECT * FROM pragma_table_info('cases')` | Rejected: "not allowed in the read-only SQL Lab" | ✅ Pass |
| TC-22 | NFR-01 | Performance | Measure API response of each dashboard view | Every call < 1 s (max measured ≈ 220 ms) | ✅ Pass |
| TC-23 | NFR-04 | Dark mode | Toggle theme | All views readable; charts re-coloured; choice remembered | ✅ Pass |
| TC-24 | US-02 | Event-log export | Click "Event log (CSV)" on the Process map | CSV with case_id, activity, timestamp, resource; row count equals `SELECT COUNT(*) FROM event_log`; respects filters | ✅ Pass |
| TC-25 | NFR-04 | Mobile layout | Open every view at 375 px width | No sideways scrolling; content stacks in one column | ✅ Pass |
| TC-26 | NFR-04 | Navigation & accessibility | Press Ctrl K, type `c-1011`, press Enter; then enable "reduce motion" in the OS | Case C-001011 opens; with reduced motion, all animation is switched off and content shows immediately | ✅ Pass |

> Automated: 22 API checks (`tests/uat_api_check.py`) run on every push via GitHub Actions. UI-only cases (drag & drop, CSV download, scenario load, dark mode, mobile, command palette) were executed manually in the browser.

**Result:** 26 / 26 passed · 0 open defects · release recommended.

## 3. Defect log (release 1.0, during testing)
| ID | Found in | Description | Severity | Fix | Status |
|---|---|---|---|---|---|
| D-01 | TC-05 | Process map too small on 1280 px screens; labels unreadable | Medium | Map now keeps its native size and scales down to at most 72 % | Closed |
| D-02 | TC-05 | Arrowheads grew with line width and covered labels | Low | Arrow size fixed in user-space units | Closed |
| D-03 | TC-10 | Case IDs wrapped at the hyphen in narrow tables | Low | No-wrap on ID / amount / date columns | Closed |
| D-04 | TC-21 | Authorizer error message was technical ("authorization denied") | Low | Mapped to a business-readable message | Closed |
| D-05 | TC-05 | Edge labels overlapped near the approval loop (e.g. "315" and "107" ran together) | Low | Labels placed largest-first with collision avoidance and a background pill | Closed |
| D-06 | TC-25 | Simulator scrolled sideways on phones (two-column layout did not collapse) | Medium | Layout stacks to one column below 1080 px | Closed |

## 4. Prepared test cases: phase 2 (ERP configuration, E2 – E5)
| TC | Story | Scenario | Expected result |
|---|---|---|---|
| TC-30 | US-07 | Catalog order €640, budget available | Auto-approved; PO sent ≤ 15 min |
| TC-31 | US-07 | Catalog order €640, budget exhausted | Routed to Head of Department |
| TC-32 | US-08 | Non-catalog €12,000 | Requires L1 + L2 |
| TC-33 | US-09 | Approval pending 4 working days | Reassigned to deputy; requester informed |
| TC-34 | US-10 | Invoice without PO, category "Marketing Services" | Not posted; supplier receives rejection |
| TC-35 | US-12 | Valid XRechnung | Posted without manual entry |
| TC-36 | US-13 | Invoice +1.5 % vs. PO | Posted automatically |
| TC-37 | US-13 | Invoice +8 % vs. PO | Blocked: price variance |
| TC-38 | US-14 | "RE48213" after "RE-48213", same supplier and amount | Held as possible duplicate |
| TC-39 | US-15 | 2 % Skonto deadline before next-but-one run | Included in next payment proposal |

## 5. Sign-off
| Role | Decision | Date |
|---|---|---|
| Head of Procurement (fictional) | Accepted | 2026-02-06 |
| Head of Accounts Payable (fictional) | Accepted | 2026-02-06 |
| Business Analyst, Niral Gohil | UAT completed | 2026-02-06 |
