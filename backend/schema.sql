-- =====================================================================
-- P2P Lens — Procure-to-Pay Process Mining
-- Database schema (SQLite)
--
-- Layer 1  Master data        departments, employees, suppliers
-- Layer 2  Transactional data requisitions, approvals, purchase_orders,
--                             goods_receipts, invoices, payments
-- Layer 3  Process mining     cases, event_log
-- Layer 4  Analyst workspace  initiatives, initiative_history,
--                             case_notes, scenarios
-- =====================================================================

PRAGMA foreign_keys = ON;

-- ---------- Layer 1: master data -------------------------------------

CREATE TABLE IF NOT EXISTS departments (
    id              INTEGER PRIMARY KEY,
    name            TEXT    NOT NULL UNIQUE,
    cost_center     TEXT    NOT NULL UNIQUE,
    annual_budget_eur REAL  NOT NULL
);

CREATE TABLE IF NOT EXISTS employees (
    id              INTEGER PRIMARY KEY,
    name            TEXT    NOT NULL,
    role            TEXT    NOT NULL,          -- Requester | Buyer | Approver L1 | Approver L2 | Approver L3 | AP Clerk
    department_id   INTEGER REFERENCES departments(id),
    approval_limit_eur REAL
);

CREATE TABLE IF NOT EXISTS suppliers (
    id                  INTEGER PRIMARY KEY,
    name                TEXT    NOT NULL UNIQUE,
    city                TEXT    NOT NULL,
    country             TEXT    NOT NULL,
    category            TEXT    NOT NULL,
    contracted          INTEGER NOT NULL CHECK (contracted IN (0,1)),   -- framework agreement in place
    payment_terms_days  INTEGER NOT NULL,
    discount_pct        REAL    NOT NULL DEFAULT 0,                     -- early-payment (Skonto) %
    discount_days       INTEGER NOT NULL DEFAULT 0,
    e_invoicing         INTEGER NOT NULL CHECK (e_invoicing IN (0,1)),  -- sends XRechnung / ZUGFeRD
    avg_lead_time_days  REAL    NOT NULL
);

-- ---------- Layer 2: transactional data --------------------------------

CREATE TABLE IF NOT EXISTS requisitions (
    id              TEXT    PRIMARY KEY,                  -- PR-2025-000001
    case_id         TEXT    NOT NULL UNIQUE,
    department_id   INTEGER NOT NULL REFERENCES departments(id),
    requester_id    INTEGER NOT NULL REFERENCES employees(id),
    category        TEXT    NOT NULL,
    description     TEXT    NOT NULL,
    amount_eur      REAL    NOT NULL,
    created_at      TEXT    NOT NULL,
    status          TEXT    NOT NULL                      -- Approved | Rejected-Reworked
);

CREATE TABLE IF NOT EXISTS approvals (
    id              INTEGER PRIMARY KEY,
    case_id         TEXT    NOT NULL,
    requisition_id  TEXT    NOT NULL REFERENCES requisitions(id),
    level           INTEGER NOT NULL CHECK (level BETWEEN 1 AND 3),
    approver_id     INTEGER NOT NULL REFERENCES employees(id),
    requested_at    TEXT    NOT NULL,
    decided_at      TEXT    NOT NULL,
    decision        TEXT    NOT NULL CHECK (decision IN ('Approved','Rejected')),
    wait_hours      REAL    NOT NULL
);

CREATE TABLE IF NOT EXISTS purchase_orders (
    id              TEXT    PRIMARY KEY,                  -- PO-4500000001
    case_id         TEXT    NOT NULL UNIQUE,
    requisition_id  TEXT    REFERENCES requisitions(id),  -- NULL => no requisition (maverick)
    supplier_id     INTEGER NOT NULL REFERENCES suppliers(id),
    buyer_id        INTEGER NOT NULL REFERENCES employees(id),
    created_at      TEXT    NOT NULL,
    sent_at         TEXT,
    amount_eur      REAL    NOT NULL,
    catalog_item    INTEGER NOT NULL CHECK (catalog_item IN (0,1)),
    promised_date   TEXT,
    retroactive     INTEGER NOT NULL DEFAULT 0            -- PO created after the invoice ("after-the-fact PO")
);

CREATE TABLE IF NOT EXISTS goods_receipts (
    id              INTEGER PRIMARY KEY,
    po_id           TEXT    NOT NULL REFERENCES purchase_orders(id),
    case_id         TEXT    NOT NULL,
    received_at     TEXT    NOT NULL,
    on_time         INTEGER NOT NULL CHECK (on_time IN (0,1))
);

CREATE TABLE IF NOT EXISTS invoices (
    id                  TEXT    PRIMARY KEY,              -- INV-...
    case_id             TEXT    NOT NULL,
    po_id               TEXT    REFERENCES purchase_orders(id),
    supplier_id         INTEGER NOT NULL REFERENCES suppliers(id),
    supplier_invoice_no TEXT    NOT NULL,
    invoice_date        TEXT    NOT NULL,
    received_at         TEXT    NOT NULL,
    channel             TEXT    NOT NULL CHECK (channel IN ('E-Invoice','PDF E-Mail','Paper')),
    amount_eur          REAL    NOT NULL,
    match_status        TEXT    NOT NULL,                 -- Matched | Price Variance | Quantity Variance | No PO
    blocked             INTEGER NOT NULL CHECK (blocked IN (0,1)),
    block_resolved_at   TEXT,
    cleared_at          TEXT,
    due_date            TEXT    NOT NULL,
    discount_deadline   TEXT,
    discount_available_eur REAL NOT NULL DEFAULT 0,
    is_duplicate        INTEGER NOT NULL DEFAULT 0,
    duplicate_of        TEXT    REFERENCES invoices(id),
    duplicate_caught    INTEGER
);

CREATE TABLE IF NOT EXISTS payments (
    id              INTEGER PRIMARY KEY,
    invoice_id      TEXT    NOT NULL REFERENCES invoices(id),
    case_id         TEXT    NOT NULL,
    paid_at         TEXT    NOT NULL,
    amount_eur      REAL    NOT NULL,
    discount_taken_eur REAL NOT NULL DEFAULT 0,
    days_late       INTEGER NOT NULL DEFAULT 0
);

-- ---------- Layer 3: process mining --------------------------------------

CREATE TABLE IF NOT EXISTS cases (
    id              TEXT    PRIMARY KEY,                  -- C-000001
    department_id   INTEGER NOT NULL REFERENCES departments(id),
    category        TEXT    NOT NULL,
    supplier_id     INTEGER NOT NULL REFERENCES suppliers(id),
    amount_eur      REAL    NOT NULL,
    started_at      TEXT    NOT NULL,
    ended_at        TEXT    NOT NULL,
    cycle_days      REAL    NOT NULL,
    maverick        INTEGER NOT NULL CHECK (maverick IN (0,1)),
    approval_levels INTEGER NOT NULL,
    rework          INTEGER NOT NULL DEFAULT 0,
    invoice_blocked INTEGER NOT NULL DEFAULT 0,
    paid_late       INTEGER NOT NULL DEFAULT 0,
    discount_lost_eur REAL  NOT NULL DEFAULT 0,
    duplicate_paid_eur REAL NOT NULL DEFAULT 0,
    variant         TEXT    NOT NULL,                     -- activity sequence joined by ' > '
    happy_path      INTEGER NOT NULL CHECK (happy_path IN (0,1))
);

CREATE TABLE IF NOT EXISTS event_log (
    id              INTEGER PRIMARY KEY,
    case_id         TEXT    NOT NULL REFERENCES cases(id),
    activity        TEXT    NOT NULL,
    ts              TEXT    NOT NULL,
    resource        TEXT    NOT NULL,
    department      TEXT    NOT NULL
);

CREATE INDEX IF NOT EXISTS ix_event_case_ts   ON event_log(case_id, ts);
CREATE INDEX IF NOT EXISTS ix_event_activity  ON event_log(activity);
CREATE INDEX IF NOT EXISTS ix_cases_dept      ON cases(department_id);
CREATE INDEX IF NOT EXISTS ix_cases_started   ON cases(started_at);
CREATE INDEX IF NOT EXISTS ix_cases_variant   ON cases(variant);
CREATE INDEX IF NOT EXISTS ix_approvals_case  ON approvals(case_id);
CREATE INDEX IF NOT EXISTS ix_invoices_case   ON invoices(case_id);
CREATE INDEX IF NOT EXISTS ix_payments_inv    ON payments(invoice_id);

-- ---------- Layer 4: analyst workspace (user-generated, persisted) --------

CREATE TABLE IF NOT EXISTS initiatives (
    id              INTEGER PRIMARY KEY,
    title           TEXT    NOT NULL,
    problem         TEXT    NOT NULL,
    proposed_change TEXT    NOT NULL,
    area            TEXT    NOT NULL,      -- Approval | Compliance | Invoice | Payment | Supplier | Data
    kpi             TEXT,
    impact_eur      REAL    NOT NULL DEFAULT 0,
    effort          TEXT    NOT NULL CHECK (effort IN ('S','M','L')),
    priority        TEXT    NOT NULL CHECK (priority IN ('Must','Should','Could','Won''t')),
    status          TEXT    NOT NULL CHECK (status IN ('Idea','Analysed','Approved','In Delivery','Done')),
    owner           TEXT,
    created_at      TEXT    NOT NULL,
    updated_at      TEXT    NOT NULL
);

CREATE TABLE IF NOT EXISTS initiative_history (
    id              INTEGER PRIMARY KEY,
    initiative_id   INTEGER NOT NULL REFERENCES initiatives(id) ON DELETE CASCADE,
    changed_at      TEXT    NOT NULL,
    field           TEXT    NOT NULL,
    old_value       TEXT,
    new_value       TEXT
);

CREATE TABLE IF NOT EXISTS case_notes (
    id              INTEGER PRIMARY KEY,
    case_id         TEXT    NOT NULL REFERENCES cases(id),
    tag             TEXT    NOT NULL,      -- Root cause | Follow-up | Evidence | Question
    note            TEXT    NOT NULL,
    created_at      TEXT    NOT NULL
);

CREATE TABLE IF NOT EXISTS scenarios (
    id              INTEGER PRIMARY KEY,
    name            TEXT    NOT NULL,
    params_json     TEXT    NOT NULL,
    result_json     TEXT    NOT NULL,
    created_at      TEXT    NOT NULL
);
