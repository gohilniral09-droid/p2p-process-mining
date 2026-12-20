-- P2P Lens: analysis query library (SQLite)
-- Every insight in the app is backed by one of these queries.
-- Custom aggregates MEDIAN(x) and P90(x) are registered by backend/db.py.

-- ========================================================================
-- Directly-follows graph (process map)
-- Business question: Which activity follows which, how often, and how long is the wait in between?
-- ========================================================================
-- Process discovery: build the directly-follows graph from the event log
WITH seq AS (
  SELECT case_id, activity, ts,
         LEAD(activity) OVER (PARTITION BY case_id ORDER BY ts, id) AS next_activity,
         LEAD(ts)       OVER (PARTITION BY case_id ORDER BY ts, id) AS next_ts
  FROM event_log
)
SELECT activity        AS from_activity,
       next_activity   AS to_activity,
       COUNT(*)        AS transitions,
       ROUND(MEDIAN((julianday(next_ts) - julianday(ts)) * 24), 1) AS median_wait_hours
FROM seq
WHERE next_activity IS NOT NULL
GROUP BY 1, 2
ORDER BY transitions DESC;

-- ========================================================================
-- Process variants
-- Business question: How many different paths do cases take, and how far from the happy path are they?
-- ========================================================================
SELECT variant,
       COUNT(*)                                       AS cases,
       ROUND(100.0 * COUNT(*) / (SELECT COUNT(*) FROM cases), 1) AS share_pct,
       ROUND(MEDIAN(cycle_days), 1)                   AS median_cycle_days
FROM cases
GROUP BY variant
ORDER BY cases DESC
LIMIT 15;

-- ========================================================================
-- Approval waiting time by department and level
-- Business question: Where do requisitions wait longest for approval?
-- ========================================================================
SELECT d.name                           AS department,
       a.level,
       COUNT(*)                         AS approvals,
       ROUND(MEDIAN(a.wait_hours)/24, 2) AS median_days,
       ROUND(P90(a.wait_hours)/24, 2)    AS p90_days
FROM approvals a
JOIN cases c       ON c.id = a.case_id
JOIN departments d ON d.id = c.department_id
GROUP BY d.name, a.level
ORDER BY median_days DESC;

-- ========================================================================
-- Approval effort on low-value catalog orders
-- Business question: How much approval effort goes into catalog orders under €1,000, and how often are they rejected?
-- ========================================================================
SELECT COUNT(DISTINCT a.case_id)                    AS cases,
       COUNT(*)                                      AS approvals,
       SUM(a.decision = 'Rejected')                  AS rejections,
       ROUND(100.0 * AVG(a.decision = 'Rejected'), 2) AS rejection_rate_pct,
       ROUND(SUM(a.wait_hours) / 24, 0)              AS total_wait_days
FROM approvals a
JOIN cases c            ON c.id = a.case_id
JOIN purchase_orders po ON po.case_id = c.id
WHERE po.catalog_item = 1
  AND c.amount_eur < 1000;

-- ========================================================================
-- Maverick buying by department
-- Business question: Which departments buy without a purchase order?
-- ========================================================================
SELECT d.name AS department,
       COUNT(*)                                        AS cases,
       SUM(c.maverick)                                 AS po_less_cases,
       ROUND(100.0 * AVG(c.maverick), 1)               AS maverick_pct,
       ROUND(SUM(CASE WHEN c.maverick = 1 THEN c.amount_eur END), 0) AS maverick_spend_eur
FROM cases c
JOIN departments d ON d.id = c.department_id
GROUP BY d.name
ORDER BY maverick_pct DESC;

-- ========================================================================
-- Retroactive purchase orders
-- Business question: Which POs were created only after the invoice had arrived?
-- ========================================================================
SELECT po.id AS po, po.case_id, s.name AS supplier, po.amount_eur,
       i.received_at AS invoice_received, po.created_at AS po_created,
       ROUND(julianday(po.created_at) - julianday(i.received_at), 1) AS days_after_invoice
FROM purchase_orders po
JOIN invoices i  ON i.po_id = po.id AND i.is_duplicate = 0
JOIN suppliers s ON s.id = po.supplier_id
WHERE po.created_at > i.received_at
ORDER BY po.amount_eur DESC
LIMIT 50;

-- ========================================================================
-- 3-way match exceptions by supplier
-- Business question: Which suppliers cause the most invoice blocks?
-- ========================================================================
SELECT s.name AS supplier, s.category,
       COUNT(*) AS invoices,
       SUM(i.match_status = 'Price Variance')    AS price_variance,
       SUM(i.match_status = 'Quantity Variance') AS qty_variance,
       ROUND(100.0 * AVG(i.match_status IN ('Price Variance','Quantity Variance')), 1) AS variance_rate_pct
FROM invoices i
JOIN suppliers s ON s.id = i.supplier_id
WHERE i.is_duplicate = 0
GROUP BY s.id
HAVING invoices >= 15
ORDER BY variance_rate_pct DESC
LIMIT 10;

-- ========================================================================
-- Lost early-payment discounts (Skonto)
-- Business question: How much discount was offered, taken and lost per supplier?
-- ========================================================================
SELECT s.name AS supplier,
       s.discount_pct || '% / ' || s.discount_days || ' days' AS terms,
       ROUND(SUM(i.discount_available_eur), 2)   AS offered_eur,
       ROUND(SUM(p.discount_taken_eur), 2)       AS taken_eur,
       ROUND(SUM(i.discount_available_eur) - SUM(p.discount_taken_eur), 2) AS lost_eur
FROM invoices i
JOIN payments p  ON p.invoice_id = i.id
JOIN suppliers s ON s.id = i.supplier_id
WHERE i.discount_available_eur > 0
GROUP BY s.id
ORDER BY lost_eur DESC
LIMIT 15;

-- ========================================================================
-- Duplicate invoice detection
-- Business question: Which invoices look like duplicates (same supplier, same amount, within 30 days)?
-- ========================================================================
-- Fuzzy duplicate rule: same supplier + same amount + received within 30 days
SELECT a.id AS invoice_a, b.id AS invoice_b, s.name AS supplier, a.amount_eur,
       a.supplier_invoice_no AS number_a, b.supplier_invoice_no AS number_b,
       ROUND(julianday(b.received_at) - julianday(a.received_at), 1) AS days_apart,
       (SELECT COUNT(*) FROM payments p WHERE p.invoice_id = b.id) AS b_was_paid
FROM invoices a
JOIN invoices b  ON b.supplier_id = a.supplier_id
                AND b.amount_eur  = a.amount_eur
                AND b.id > a.id
                AND julianday(b.received_at) - julianday(a.received_at) BETWEEN 0 AND 30
JOIN suppliers s ON s.id = a.supplier_id
ORDER BY b_was_paid DESC, a.amount_eur DESC;

-- ========================================================================
-- Invoice channel efficiency
-- Business question: How much faster are e-invoices cleared than paper or PDF invoices?
-- ========================================================================
SELECT channel,
       COUNT(*)                                                  AS invoices,
       ROUND(MEDIAN(julianday(cleared_at) - julianday(received_at)), 2) AS median_days_to_clear,
       ROUND(100.0 * AVG(blocked), 1)                            AS block_rate_pct
FROM invoices
WHERE is_duplicate = 0
GROUP BY channel
ORDER BY median_days_to_clear;

-- ========================================================================
-- Monthly KPI trend
-- Business question: How do volume, spend and cycle time change over the year?
-- ========================================================================
SELECT substr(started_at, 1, 7)         AS month,
       COUNT(*)                          AS cases,
       ROUND(SUM(amount_eur), 0)         AS spend_eur,
       ROUND(MEDIAN(cycle_days), 1)      AS median_cycle_days,
       ROUND(100.0 * AVG(happy_path), 1) AS happy_path_pct
FROM cases
GROUP BY 1
ORDER BY 1;
