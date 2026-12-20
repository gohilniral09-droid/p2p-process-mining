# User Stories & Acceptance Criteria
### P2P optimisation backlog · Scrum · INVEST format · Gherkin acceptance criteria

**Author:** Niral Gohil, Business Analyst (PSPO-trained) · **Prioritisation:** MoSCoW · **Estimation:** story points (Fibonacci)

---

## Epic overview
| Epic | Goal | Business requirements | Stories |
|---|---|---|---|
| E1 Process transparency | Fact-based view of the P2P process | BR-10, BR-11 | US-01 – US-06 |
| E2 Smart approvals | Shorter requisition → PO lead time | BR-01 – BR-03 | US-07 – US-09 |
| E3 Compliance | Less maverick buying | BR-04, BR-05 | US-10 – US-11 |
| E4 Invoice automation | Touchless, correct invoices | BR-06 – BR-08 | US-12 – US-14 |
| E5 Cash optimisation | Capture discounts, pay on time | BR-09 | US-15 |

---

## E1 Process transparency (P2P Lens)

### US-01 Executive overview · Must · 5 SP
**As a** CFO, **I want** one page with the key P2P KPIs and the value at stake, **so that** I can decide where to invest in improvement.

```gherkin
Scenario: KPIs reflect the selected filter
  Given I open the Executive overview
  When I select department "Marketing" in the global filter
  Then all KPI tiles, charts and findings only use Marketing cases
  And the maverick spend share shows the Marketing value

Scenario: Findings are generated from data
  Given the overview is loaded
  Then I see at least 5 key findings with a quantified value
  And each finding links to the page with the details
```

### US-02 Process map · Must · 8 SP
**As a** process owner, **I want** to see the process as it actually runs, **so that** I can find loops, skips and waiting times.

```gherkin
Scenario: Switch between frequency and performance
  Given the process map is displayed
  When I switch to "Performance"
  Then each path is coloured by its median waiting time
  And hovering over a path shows transitions, share of cases, median and mean wait

Scenario: Hide rare paths
  When I set "Paths ≥ 2 % of cases"
  Then paths with fewer than 2 % of cases are hidden
  And the summary shows how many paths are hidden
```

### US-03 Variant analysis · Should · 3 SP
**As a** Business Analyst, **I want** to see the most frequent process variants, **so that** I can quantify standardisation potential.

```gherkin
Scenario: Open a variant on the map
  Given the variant list is displayed sorted by frequency
  When I click variant #3
  Then the process map opens filtered to the cases of variant #3
```

### US-04 Bottleneck analysis · Must · 5 SP
**As a** Head of Procurement, **I want** approval waiting times by department, level and approver, **so that** I can redesign the approval matrix.

```gherkin
Scenario: Heatmap of approval waits
  Given I open Bottlenecks
  Then I see the median wait in days per department × approval level
  And hovering over a cell shows approvals count, median and 90th percentile
```

### US-05 Case drill-down with notes · Should · 5 SP
**As an** analyst, **I want** to open a single case and record my observations, **so that** I can use real examples as evidence in workshops.

```gherkin
Scenario: Add a persistent note
  Given I open case "C-001011"
  When I add a note with tag "Root cause" and text "No catalog for this service"
  Then the note is shown at the top of the notes list
  And the note is still there after reloading the page

Scenario: Timeline shows waiting time
  Then each event shows the time since the previous event
  And waits longer than 4 days are highlighted
```

### US-06 Improvement backlog with audit trail · Should · 5 SP
**As a** process owner, **I want** to manage improvement initiatives on a board, **so that** progress and decisions are traceable.

```gherkin
Scenario: Move an initiative
  Given initiative "Enforce 'No PO, No Pay'" has status "Analysed"
  When I drag it to "Approved"
  Then its status is saved as "Approved"
  And the audit trail shows "status: Analysed → Approved" with a timestamp

Scenario: Validation
  When I create an initiative without a title
  Then it is not saved and I see a validation message
```

---

## E2 Smart approvals

### US-07 Auto-approval of low-value catalog orders · Must · 8 SP
**As a** requester, **I want** catalog orders under €1,000 within budget to be approved automatically, **so that** my PO is sent the same day.

```gherkin
Scenario: Auto-approve
  Given a requisition for catalog items with a total of €640
  And the cost centre has remaining budget ≥ €640
  When I submit the requisition
  Then it is approved automatically by rule "AUTO-CAT-1000"
  And a PO is created and sent to the supplier within 15 minutes

Scenario: Over budget
  Given the cost centre has remaining budget < €640
  When I submit the requisition
  Then it is routed to the Head of Department for approval

Scenario: Post-hoc control
  Given the month has ended
  Then each Head of Department receives a list of their auto-approved orders
```

### US-08 Value-based approval matrix · Must · 5 SP
**As a** Head of Procurement, **I want** Level-2 approval only from €10,000, **so that** I review the orders that carry real risk.

```gherkin
Scenario Outline: Routing by value
  Given a non-catalog requisition of <amount>
  Then it requires approval levels <levels>
  Examples:
    | amount  | levels                 |
    | €800    | L1                     |
    | €4,500  | L1                     |
    | €12,000 | L1, L2                 |
    | €60,000 | L1, L2, L3 (CFO)       |
```

### US-09 Approval reminder & delegation · Should · 3 SP
**As a** requester, **I want** pending approvals to be escalated automatically, **so that** my request does not wait while the approver is absent.

```gherkin
Scenario: Escalation
  Given an approval has been pending for 2 working days
  Then the approver receives a reminder
  And after 4 working days the approval is assigned to the named deputy
```

---

## E3 Compliance

### US-10 "No PO, No Pay" · Must · 5 SP
**As** Accounts Payable, **I want** invoices without a valid PO to be returned to the supplier, **so that** purchasing follows the agreed process.

```gherkin
Scenario: Invoice without PO
  Given an incoming invoice without a PO reference
  And its category is not on the exempt list
  Then the invoice is not posted
  And the supplier receives a standard rejection asking for the PO number

Scenario: Exempt category
  Given an invoice for category "Utilities" without a PO
  Then it is routed to the cost-centre owner for approval
```

### US-11 Maverick monitoring · Should · 2 SP
**As a** CPO, **I want** a monthly maverick-buying report per department, **so that** I can follow up with department heads.

```gherkin
Scenario: Monthly report
  Given the month has ended
  Then I see maverick cases, maverick spend and share per department
  And I can open the underlying cases
```

---

## E4 Invoice automation

### US-12 E-invoice reception · Must · 8 SP
**As** Accounts Payable, **I want** to receive XRechnung / ZUGFeRD invoices directly into the ERP, **so that** I no longer type invoice data.

```gherkin
Scenario: Valid e-invoice
  Given a supplier sends a valid XRechnung (EN 16931)
  Then header and line data are created without manual entry
  And the invoice is matched automatically
```

### US-13 Tolerance-based 3-way match · Must · 5 SP
**As** Accounts Payable, **I want** small price differences to be accepted automatically, **so that** I only handle real exceptions.

```gherkin
Scenario Outline: Tolerance
  Given a PO line of €1,000 and a goods receipt for the full quantity
  When the invoice amount is <invoice>
  Then the invoice is <result>
  Examples:
    | invoice | result                        |
    | €1,015  | posted automatically          |
    | €1,050  | posted automatically (≤ €50)  |
    | €1,080  | blocked for price variance    |
```

### US-14 Duplicate invoice check · Must · 3 SP
**As a** Head of AP, **I want** possible duplicates to be held before posting, **so that** we never pay an invoice twice.

```gherkin
Scenario: Fuzzy duplicate
  Given invoice "RE-48213" from supplier S for €2,340.00 was posted on 03.03.
  When invoice "RE48213" from supplier S for €2,340.00 arrives on 21.03.
  Then the new invoice is held as "possible duplicate"
  And AP sees both invoices side by side
```

---

## E5 Cash optimisation

### US-15 Discount-optimised payment proposal · Must · 3 SP
**As** Treasury, **I want** the payment proposal to include invoices whose discount deadline falls before the next run, **so that** we capture every early-payment discount.

```gherkin
Scenario: Discount deadline
  Given an invoice with 2 % discount until Thursday
  And it is cleared on Monday
  When the Tuesday payment run is proposed
  Then the invoice is included with the discount deducted
```

---

## Definition of Ready / Done
| Definition of Ready | Definition of Done |
|---|---|
| User story in INVEST format · acceptance criteria agreed with the process owner · dependencies known · estimated · business value / KPI named | Acceptance criteria met · UAT passed and signed off · documentation updated · KPI measurable in P2P Lens · no open critical defects |
