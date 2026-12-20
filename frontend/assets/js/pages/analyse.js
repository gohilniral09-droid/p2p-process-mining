// Analysis pages: overview, process map, variants, bottlenecks, compliance, payments, suppliers
import { api, qs, fmt, esc, css, $, $$, icon, loading, table, inlineBar, statusBadge, tipRows, showTip, hideTip, seq, seriesColor } from '../core.js';
import { lineChart, columnChart, hbars, heatmap, sparkline, partBar } from '../charts.js';

const kpiTile = ({ label, value, unit = '', hint = '', spark = '', status = '' }) => `
  <div class="card kpi">${status ? `<div class="status">${status}</div>` : ''}
    <div class="label">${esc(label)}</div>
    <div class="value num">${value}${unit ? `<small>${unit}</small>` : ''}</div>
    ${hint ? `<div class="hint">${hint}</div>` : ''}${spark ? `<div class="spark">${spark}</div>` : ''}</div>`;

const insight = (sev, ic, title, body, link) => `
  <div class="card insight"><div class="ic ${sev}">${icon(ic)}</div>
    <div><h4>${title}</h4><p>${body}</p>${link ? `<p style="margin-top:6px"><a href="${link[0]}">${link[1]} →</a></p>` : ''}</div></div>`;

// ====================================================================== OVERVIEW
export async function overview(view, { isCurrent }) {
  view.innerHTML = loading(180) + `<div class="grid g-5 mt">${loading(110).repeat(5)}</div>`;
  const [d, b, c, p] = await Promise.all([
    api('/api/overview' + qs()), api('/api/bottlenecks' + qs()), api('/api/compliance' + qs()), api('/api/payments' + qs())]);
  if (!isCurrent()) return;
  const k = d.kpis, o = d.opportunity, t = d.trend;
  const status = (v, good, warn, invert = false) => {
    const okk = invert ? v <= good : v >= good, wr = invert ? v <= warn : v >= warn;
    return okk ? statusBadge('good', 'On target') : wr ? statusBadge('warn', 'Watch') : statusBadge('crit', 'Action');
  };

  // findings
  const l1 = b.heatmap.filter(h => h.level === 1);
  const slowL1 = [...l1].sort((a, z) => z.median_days - a.median_days)[0];
  const l1Med = l1.length ? l1.map(h => h.median_days).sort((a, z) => a - z)[Math.floor(l1.length / 2)] : null;
  const topMav = c.maverick_by_department[0];
  const dupNotCaught = c.duplicates.filter(x => !x.duplicate_caught);
  const lv = b.low_value_catalog;
  const topVar = c.variance_suppliers[0];
  const findings = [
    slowL1 && insight('crit', 'clock', `${esc(slowL1.department)} approvals are the slowest`,
      `Level-1 approval in ${esc(slowL1.department)} takes <span class="val">${fmt.days(slowL1.median_days)}</span> (median), against <span class="val">${fmt.days(l1Med)}</span> for the median department. 1 in 10 waits more than ${fmt.days(slowL1.p90_days)}.`, ['#/bottlenecks', 'See bottlenecks']),
    lv.cases && insight('serious', 'bolt', 'Approving catalog orders under €1,000 adds days, not control',
      `<span class="val">${fmt.int(lv.cases)}</span> low-value catalog orders waited <span class="val">${fmt.int(lv.total_wait_days)} days</span> in total for approval, and only ${fmt.int(lv.rejected)} were rejected.`, ['#/simulator', 'Model auto-approval']),
    topMav && insight('crit', 'shield', `Maverick buying: ${fmt.pct(k.maverick_spend_pct)} of spend has no PO`,
      `${esc(topMav.department)} is the worst department: <span class="val">${fmt.pct(topMav.maverick_pct)}</span> of its purchases bypass procurement (${fmt.eurK(topMav.maverick_spend)}). The invoice arrives first and the PO is raised afterwards.`, ['#/compliance', 'See compliance']),
    insight('serious', 'alert', `Only ${fmt.pct(k.first_time_match_pct)} of invoices match on the first attempt`,
      topVar ? `Blocked invoices sit for about a week. ${esc(topVar.supplier)} alone has a <span class="val">${fmt.pct(topVar.variance_rate)}</span> price or quantity variance rate.` : 'Blocked invoices sit for about a week before they are resolved.', ['#/compliance', 'See invoice quality']),
    dupNotCaught.length && insight('crit', 'copy', `${dupNotCaught.length} duplicate invoices were paid twice`,
      `<span class="val">${fmt.eur(k.duplicate_paid)}</span> left the company twice because the supplier re-sent an invoice with a slightly different number format.`, ['#/compliance', 'See duplicates']),
    insight('warn', 'euro', `${fmt.pct(p.kpis.discount_capture_pct)} of early-payment discounts captured`,
      `<span class="val">${fmt.eur(p.kpis.discount_lost)}</span> of Skonto was offered but lost, because invoices were cleared after the discount deadline.`, ['#/payments', 'See payments']),
  ].filter(Boolean);

  view.innerHTML = `
  <section class="hero">
    <div class="hero-grid">
      <div>
        <div class="eyebrow">Process intelligence · FY 2025</div>
        <h2>${fmt.int(k.cases)} purchases, ${fmt.int(state_events())} events: one view of how procurement really runs</h2>
        <p>The process is reconstructed from requisition, approval, PO, goods-receipt, invoice and payment records.
           Only <b>${fmt.pct(k.happy_path_pct, 0)}</b> of cases follow the designed happy path. The rest generate wait time, rework and cash leakage.</p>
      </div>
      <div>
        <div class="hero-figure num">${fmt.eurK(o.total)}<small>annual value at stake identified in the data</small></div>
        <div class="hero-chips">
          <div class="hero-chip"><span>Off-contract price premium</span><strong>${fmt.eurK(o.maverick_premium)}</strong></div>
          <div class="hero-chip"><span>Duplicate payments</span><strong>${fmt.eurK(o.duplicates_paid)}</strong></div>
          <div class="hero-chip"><span>Lost early-payment discounts</span><strong>${fmt.eurK(o.discounts_lost)}</strong></div>
          <div class="hero-chip"><span>Manual invoice handling</span><strong>${fmt.eurK(o.manual_invoice_cost)}</strong></div>
        </div>
      </div>
    </div>
  </section>

  <div class="grid g-5 mt">
    ${kpiTile({ label: 'Purchase cases', value: fmt.int(k.cases), hint: `${fmt.eurK(k.spend)} spend`, spark: sparkline(t.map(x => x.cases)) })}
    ${kpiTile({ label: 'End-to-end cycle time', value: fmt.dec(k.median_cycle_days), unit: 'days', hint: 'Median, requisition → payment', spark: sparkline(t.map(x => x.median_cycle_days), seriesColor(1)) })}
    ${kpiTile({ label: 'Happy-path rate', value: fmt.pct(k.happy_path_pct), hint: 'No rework, block, late payment or maverick buying', status: status(k.happy_path_pct, 80, 65), spark: sparkline(t.map(x => x.happy_path_pct), seriesColor(2)) })}
    ${kpiTile({ label: 'Requisition → PO', value: fmt.dec(k.pr_to_po_median_days), unit: 'days', hint: 'Median lead time incl. approvals', status: status(k.pr_to_po_median_days, 3, 5, true) })}
    ${kpiTile({ label: 'Approval wait per step', value: fmt.dec(k.approval_median_days, 2), unit: 'days', hint: `${fmt.pct(k.rework_pct)} of requisitions are reworked`, status: status(k.approval_median_days, 1, 2, true) })}
    ${kpiTile({ label: 'Maverick spend', value: fmt.pct(k.maverick_spend_pct), hint: `${fmt.pct(k.maverick_case_pct)} of cases have no PO`, status: status(k.maverick_spend_pct, 3, 6, true) })}
    ${kpiTile({ label: 'First-time match rate', value: fmt.pct(k.first_time_match_pct), hint: '3-way match without an invoice block', status: status(k.first_time_match_pct, 90, 80) })}
    ${kpiTile({ label: 'Touchless invoices', value: fmt.pct(k.touchless_invoice_pct), hint: 'E-invoice and auto-matched', status: status(k.touchless_invoice_pct, 60, 40) })}
    ${kpiTile({ label: 'On-time payments', value: fmt.pct(k.on_time_payment_pct), hint: 'Paid on or before the due date', status: status(k.on_time_payment_pct, 95, 90) })}
    ${kpiTile({ label: 'Early-payment discounts lost', value: fmt.eurK(k.discount_lost), hint: `Duplicates paid: ${fmt.eurK(k.duplicate_paid)}`, status: statusBadge('crit', 'Leakage') })}
  </div>

  <div class="section-title"><h2>Key findings</h2><p>Generated from the current filter</p></div>
  <div class="grid g-3">${findings.join('')}</div>

  <div class="grid g-21 mt-lg">
    <div class="card"><div class="card-head"><div><h3>Monthly spend: compliant vs. maverick</h3><p>By requisition month (maverick: by invoice month)</p></div></div><div class="chart" id="cSpend"></div></div>
    <div class="card"><div class="card-head"><div><h3>Median end-to-end cycle time</h3><p>Days from first activity to last payment, by start month</p></div></div><div class="chart" id="cCycle"></div></div>
  </div>
  <div class="card flush mt"><div class="card-head"><div><h3>Departments</h3><p>Click a column header to sort</p></div></div><div id="tDept" style="margin-top:12px"></div></div>`;

  columnChart($('#cSpend'), {
    data: t.map(x => ({ ...x, compliant: x.spend - x.maverick_spend })), x: 'month', xFmt: (m, long) => long ? fmt.monthY(m) : fmt.month(m),
    series: [{ key: 'compliant', label: 'Compliant (PO first)', color: seriesColor(0) }, { key: 'maverick_spend', label: 'Maverick (no PO)', color: seriesColor(1) }],
    yFmt: fmt.eurK, height: 250,
  });
  lineChart($('#cCycle'), {
    data: t, x: 'month', xFmt: (m, long) => long ? fmt.monthY(m) : fmt.month(m),
    series: [{ key: 'median_cycle_days', label: 'Median days', color: seriesColor(0) }], yFmt: (v) => `${fmt.dec(v, 0)} d`, height: 250, endLabels: false,
  });
  const mxSpend = Math.max(...d.by_department.map(x => x.spend));
  $('#tDept').appendChild(table([
    { key: 'department', label: 'Department' },
    { key: 'cases', label: 'Cases', r: true, fmt: fmt.int },
    { key: 'spend', label: 'Spend', html: (r) => inlineBar(r.spend, mxSpend, fmt.eurK(r.spend)) },
    { key: 'median_cycle_days', label: 'Median cycle', r: true, fmt: (v) => fmt.days(v) },
    { key: 'happy_path_pct', label: 'Happy path', html: (r) => inlineBar(r.happy_path_pct, 100, fmt.pct(r.happy_path_pct), r.happy_path_pct < 60 ? css('--serious') : seriesColor(2)) },
  ], d.by_department, { sortKey: 'spend' }));
}
import { state } from '../core.js';
const state_events = () => state.meta?.counts?.events ?? 0;

// ====================================================================== PROCESS MAP
export const pmState = { mode: 'freq', minShare: 0.5, variant: '' };
const LAYOUT = {
  'Create Purchase Requisition': [1, 0], 'Approve PR (Level 1)': [1, 1], 'Rework PR': [0, 1], 'Reject PR': [0, 2],
  'Approve PR (Level 2)': [1, 2], 'Approve PR (Level 3)': [1, 3], 'Create Purchase Order': [1, 4],
  'Send PO to Supplier': [1, 5], 'Record Goods Receipt': [1, 6], 'Receive Invoice': [1, 7], 'Block Invoice': [2, 7],
  'Resolve Invoice Block': [2, 8], 'Clear Invoice': [1, 8], 'Pay Invoice': [1, 9], 'Reject Duplicate Invoice': [0, 9],
  __start: [1, -1], __end: [1, 10],
};
const PERF = ['#fde3d3', '#f9bf9c', '#f69a66', '#f47230', '#d4561a', '#a8410f'];

export async function processMap(view, { isCurrent }) {
  view.innerHTML = loading(600);
  const [m, vs] = await Promise.all([
    api('/api/process-map' + qs(pmState.variant ? { variant: pmState.variant } : {})),
    api('/api/variants' + qs({ limit: 15 }))]);
  if (!isCurrent()) return;
  if (pmState.variant && !vs.variants.some(v => v.variant === pmState.variant)) pmState.variant = '';

  view.innerHTML = `
  <div class="pm-toolbar">
    <div class="seg-ctl" id="pmMode"><button data-m="freq" class="${pmState.mode === 'freq' ? 'on' : ''}">Frequency</button><button data-m="perf" class="${pmState.mode === 'perf' ? 'on' : ''}">Performance (wait time)</button></div>
    <label class="range">Paths ≥ <input type="range" id="pmMin" min="0" max="10" step="0.5" value="${pmState.minShare}"><b id="pmMinV" class="num">${pmState.minShare}%</b> of cases</label>
    <label class="select" style="flex-direction:row;align-items:center;gap:8px;text-transform:none;letter-spacing:0;font-size:12.5px;color:var(--ink-2);font-weight:500">Variant
      <select id="pmVar" style="max-width:300px"><option value="">All variants (${fmt.int(m.cases)} cases)</option>${vs.variants.map((v, i) =>
        `<option value="${esc(v.variant)}" ${v.variant === pmState.variant ? 'selected' : ''}>#${i + 1} · ${fmt.int(v.cases)} cases (${fmt.pct(v.share)})</option>`).join('')}</select></label>
    <span class="spacer"></span>
    <a class="btn" href="/api/event-log.csv${qs()}" download title="Event log in case / activity / timestamp format: import into Celonis, Disco, ProM or PM4Py">${icon('download')} Event log (CSV)</a>
  </div>
  <div class="pm-layout">
    <div class="card" style="padding:8px"><div class="pm-canvas" id="pmCanvas"></div></div>
    <div class="pm-side" id="pmSide"></div>
  </div>`;
  const draw = () => drawMap($('#pmCanvas'), m, $('#pmSide'));
  draw();
  $('#pmMode').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; pmState.mode = b.dataset.m; $$('#pmMode button').forEach(x => x.classList.toggle('on', x === b)); draw(); });
  $('#pmMin').addEventListener('input', (e) => { pmState.minShare = +e.target.value; $('#pmMinV').textContent = `${pmState.minShare}%`; draw(); });
  $('#pmVar').addEventListener('change', (e) => { pmState.variant = e.target.value; processMap(view, { isCurrent }); });
}

function drawMap(el, m, side) {
  const NW = 206, NH = 50, COLX = [125, 405, 685], TOP = 50, ROWH = 84;
  const pos = (a) => { const [c, r] = LAYOUT[a] || [2, 9.6]; return [COLX[c], TOP + (r + 1) * ROWH]; };
  const nodes = Object.fromEntries(m.nodes.map(n => [n.activity, n]));
  const edges = [...m.edges];
  m.starts.forEach(s => edges.push({ source: '__start', target: s.activity, count: s.count, median_hours: null }));
  m.ends.forEach(s => edges.push({ source: s.activity, target: '__end', count: s.count, median_hours: null }));
  const minCount = (pmState.minShare / 100) * m.cases;
  const shown = edges.filter(e => e.count >= Math.max(1, minCount));
  const hidden = edges.length - shown.length;
  const maxC = Math.max(...edges.map(e => e.count));
  const maxN = Math.max(...m.nodes.map(n => n.cases));
  const perfVals = shown.filter(e => e.median_hours != null).map(e => e.median_hours);
  const lmin = Math.log1p(Math.min(...perfVals, 1)), lmax = Math.log1p(Math.max(...perfVals, 2));
  const perfColor = (h) => PERF[Math.min(5, Math.max(0, Math.round(((Math.log1p(h) - lmin) / (lmax - lmin || 1)) * 5)))];
  const W = 810, H = TOP + 11.6 * ROWH;
  const surface = css('--surface'), ink = css('--ink'), ink2 = css('--ink-2'), hair = css('--hair');

  const edgePath = (s, t) => {
    const [x1, y1] = pos(s), [x2, y2] = pos(t);
    const hs = s === '__start' ? [10, 10] : [NW / 2, NH / 2], ht = t === '__end' ? [10, 10] : [NW / 2, NH / 2];
    const [c1] = LAYOUT[s] || [2], [c2] = LAYOUT[t] || [2];
    let P;
    if (c1 === c2) {
      const dr = (y2 - y1) / ROWH;
      if (dr > 0 && dr <= 1.01) P = [[x1, y1 + hs[1]], [x1, y1 + hs[1] + 20], [x2, y2 - ht[1] - 20], [x2, y2 - ht[1]]];
      else {
        const left = dr > 0, side = left ? -1 : 1, bulge = Math.min(78, 26 + 7 * Math.abs(dr));
        const sx = x1 + side * hs[0], tx = x2 + side * ht[0];
        P = [[sx, y1], [sx + side * bulge, y1], [tx + side * bulge, y2], [tx, y2]];
      }
    } else {
      const dir = x2 > x1 ? 1 : -1;
      const sx = x1 + dir * hs[0], tx = x2 - dir * ht[0], xm = (sx + tx) / 2;
      P = [[sx, y1], [xm, y1], [xm, y2], [tx, y2]];
    }
    const mid = [0, 1].map(k => (P[0][k] + 3 * P[1][k] + 3 * P[2][k] + P[3][k]) / 8);
    return { d: `M${P[0]} C${P[1]} ${P[2]} ${P[3]}`, mid, end: P[3], before: P[2] };
  };

  let svg = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Discovered process map">
    <defs>${[...new Set(shown.map(e => edgeColor(e)))].map((c, i) => `<marker id="ah${i}" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="11" markerHeight="11" orient="auto-start-reverse"><path d="M0,1 L10,5 L0,9 z" fill="${c}"/></marker>`).join('')}</defs>`;
  const colors = [...new Set(shown.map(e => edgeColor(e)))];
  function edgeColor(e) {
    if (pmState.mode === 'perf') return e.median_hours == null ? css('--axis') : perfColor(e.median_hours);
    return seq(0.45 + 0.55 * Math.sqrt(e.count / maxC));
  }
  // edges (thin first so thick paths are on top); labels are placed afterwards without collisions
  const labels = [];
  [...shown].sort((a, b) => a.count - b.count).forEach(e => {
    const p = edgePath(e.source, e.target);
    const w = 1.2 + 9 * Math.sqrt(e.count / maxC);
    const col = edgeColor(e);
    const major = e.count >= m.cases * 0.03;          // label only the main paths; rare ones show on hover
    const label = !major ? '' : pmState.mode === 'perf' ? (e.median_hours == null ? '' : fmt.hours(e.median_hours)) : fmt.int(e.count);
    const tip = tipRows(`${pretty(e.source)} → ${pretty(e.target)}`, [
      ['Transitions', fmt.int(e.count)], ['Share of cases', fmt.pct((100 * e.count) / m.cases)],
      ...(e.median_hours != null ? [['Median wait', fmt.hours(e.median_hours)], ['Mean wait', fmt.hours(e.mean_hours)]] : [])]);
    svg += `<g class="pm-edge" data-tip="${esc(tip)}"><path class="hit" d="${p.d}" stroke-width="${Math.max(12, w + 6)}"/>
      <path class="vis" d="${p.d}" stroke="${col}" stroke-width="${w}" stroke-opacity=".9" stroke-linecap="round" marker-end="url(#ah${colors.indexOf(col)})"/></g>`;
    if (label) labels.push({ text: label, x: p.mid[0], y: p.mid[1], count: e.count, tip });
  });
  // edge labels: biggest paths first; nudge away from nodes and other labels, skip if no room (tooltip remains)
  const boxes = Object.keys(LAYOUT).filter(a => nodes[a]).map(a => { const [x, y] = pos(a); return [x - NW / 2, y - NH / 2, x + NW / 2, y + NH / 2]; });
  const hit = (b) => boxes.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]);
  const NUDGE = [[0, 0], [0, -15], [0, 15], [-22, 0], [22, 0], [0, -30], [0, 30], [-34, 0], [34, 0]];
  labels.sort((a, b) => b.count - a.count).forEach(l => {
    const lw = 7 * l.text.length + 10, lh = 16;
    for (const [dx, dy] of NUDGE) {
      const cx = l.x + dx, cy = l.y + dy, b = [cx - lw / 2, cy - lh / 2, cx + lw / 2, cy + lh / 2];
      if (hit(b) || b[0] < 0 || b[2] > W) continue;
      boxes.push(b);
      svg += `<g class="pm-label" data-tip="${esc(l.tip)}"><rect x="${b[0]}" y="${b[1]}" width="${lw}" height="${lh}" rx="5" fill="${surface}" fill-opacity=".92" stroke="${hair}"/>
        <text x="${cx}" y="${cy + 4}" text-anchor="middle" style="fill:${ink2}">${esc(l.text)}</text></g>`;
      break;
    }
  });
  // nodes
  for (const a of Object.keys(LAYOUT)) {
    const [x, y] = pos(a);
    if (a === '__start' || a === '__end') {
      svg += `<g class="pm-node"><circle cx="${x}" cy="${y}" r="10" fill="${a === '__start' ? css('--good') : ink}"/>
        <text x="${x + 18}" y="${y + 4}" style="fill:${ink2};font-size:11.5px;font-weight:600">${a === '__start' ? 'Start' : 'End'}</text></g>`;
      continue;
    }
    const n = nodes[a];
    if (!n) continue;
    const t = n.cases / maxN;
    const fill = pmState.mode === 'freq' ? seq(0.04 + t * 0.6) : surface;
    const txt = pmState.mode === 'freq' && Math.round((0.04 + t * 0.6) * 7) >= 4 ? '#fff' : ink;
    const badBorder = /Reject|Block|Rework/.test(a) ? css('--crit') : hair;
    const tip = tipRows(a, [['Cases', fmt.int(n.cases)], ['Events', fmt.int(n.events)], ['Share of cases', fmt.pct((100 * n.cases) / m.cases)]]);
    svg += `<g class="pm-node" data-tip="${esc(tip)}"><rect x="${x - NW / 2}" y="${y - NH / 2}" width="${NW}" height="${NH}" rx="11" fill="${fill}" stroke="${badBorder}"/>
      <text x="${x}" y="${y - 3}" text-anchor="middle" style="fill:${txt};font-size:12.5px;font-weight:650">${esc(a)}</text>
      <text x="${x}" y="${y + 14}" text-anchor="middle" style="fill:${txt};font-size:11px;opacity:.8">${fmt.int(n.cases)} cases</text></g>`;
  }
  svg += '</svg>';
  el.innerHTML = svg;
  const avail = el.clientWidth - 8;                     // fit narrower screens, keep text legible
  if (avail < W) {
    const w = Math.max(avail, W * 0.72);
    const s = el.querySelector('svg');
    s.setAttribute('width', w); s.setAttribute('height', (H * w) / W);
  }
  el.onmousemove = (e) => { const t = e.target.closest('[data-tip]'); t ? showTip(t.dataset.tip, e) : hideTip(); };
  el.onmouseleave = hideTip;

  const slow = m.edges.filter(e => e.count >= Math.max(20, m.cases * 0.01)).sort((a, b) => b.median_hours - a.median_hours).slice(0, 6);
  const legend = pmState.mode === 'perf'
    ? `<div class="legend" style="margin:0">Median wait between steps</div><div style="display:flex;gap:2px">${PERF.map(c => `<b style="flex:1;height:8px;border-radius:2px;background:${c}"></b>`).join('')}</div><div class="row" style="font-size:11.5px;color:var(--ink-3)"><span>shorter</span><span class="spacer"></span><span>longer</span></div>`
    : `<div class="legend" style="margin:0">Line width and colour = number of transitions. Node shade = number of cases.</div>`;
  side.innerHTML = `
    <div class="card"><div class="card-head"><div><h3>Map summary</h3></div></div>
      <dl class="kv"><dt>Cases</dt><dd>${fmt.int(m.cases)}</dd><dt>Activities</dt><dd>${m.nodes.length}</dd>
      <dt>Paths shown</dt><dd>${shown.length} of ${edges.length}</dd><dt>Hidden (rare)</dt><dd>${hidden}</dd></dl>
      <div class="mt">${legend}</div></div>
    <div class="card"><div class="card-head"><div><h3>Longest waits</h3><p>Median time between two steps</p></div></div>
      <div id="pmSlow"></div></div>
    <div class="callout">${icon('info')}<div><strong>How to read this map.</strong> It is discovered from the event log rather than drawn by hand.
      Red-bordered steps are rework or exceptions. Curved paths jumping <em>backwards</em> show loops: retroactive POs
      (invoice before PO), invoices that arrive before the goods, and duplicate invoices.</div></div>`;
  hbars($('#pmSlow'), {
    data: slow.map(e => ({ name: `${short(e.source)} → ${short(e.target)}`, days: e.median_hours / 24, n: e.count })),
    label: 'name', value: 'days', fmt: (v) => `${fmt.dec(v, 1)} d`, color: PERF[3],
    tip: (d) => tipRows(d.name, [['Median wait', `${fmt.dec(d.days, 1)} days`], ['Transitions', fmt.int(d.n)]]),
  });
  side.querySelectorAll('.hbar').forEach(h => h.style.gridTemplateColumns = '1fr 70px auto');
}
const pretty = (a) => a === '__start' ? 'Start' : a === '__end' ? 'End' : a;
const short = (a) => pretty(a).replace('Purchase Requisition', 'PR').replace('Purchase Order', 'PO').replace(' to Supplier', '').replace('Approve PR (Level ', 'Approve L').replace(')', '').replace('Record Goods Receipt', 'Goods receipt').replace('Resolve Invoice Block', 'Resolve block');

// ====================================================================== VARIANTS
const stepClass = (s) => /Reject|Block|Rework|Duplicate/.test(s) ? 'bad' : /Approve/.test(s) ? 'approve' : /Pay Invoice/.test(s) ? 'ok' : '';
export async function variants(view, { isCurrent }) {
  view.innerHTML = loading(500);
  const d = await api('/api/variants' + qs({ limit: 25 }));
  if (!isCurrent()) return;
  let cum = 0;
  const pareto = d.variants.map((v, i) => ({ rank: i + 1, cum: (cum += v.share) }));
  const top3 = pareto[Math.min(2, pareto.length - 1)]?.cum ?? 0;
  const happyShare = d.variants.filter(v => v.happy_path).reduce((a, v) => a + v.share, 0);
  view.innerHTML = `
  <div class="grid g-4">
    ${kpiTile({ label: 'Distinct variants', value: fmt.int(d.variant_count), hint: `across ${fmt.int(d.total_cases)} cases` })}
    ${kpiTile({ label: 'Top-3 variant coverage', value: fmt.pct(top3), hint: 'Share of cases in the 3 most common paths' })}
    ${kpiTile({ label: 'Happy-path variants', value: fmt.pct(happyShare), hint: 'Clean paths without exceptions (by approval depth)' })}
    ${kpiTile({ label: 'Long tail', value: fmt.int(Math.max(0, d.variant_count - 10)), hint: 'Variants outside the top 10: exceptions and loops' })}
  </div>
  <div class="grid g-21 mt" style="align-items:start">
    <div class="card flush"><div class="card-head"><div><h3>Top variants</h3><p>Click a variant to open it on the process map</p></div></div><div id="vList" style="margin-top:10px"></div></div>
    <div class="stack">
      <div class="card"><div class="card-head"><div><h3>Variant concentration</h3><p>Cumulative share of cases covered by the top N variants</p></div></div><div class="chart" id="vPareto"></div></div>
      <div class="callout">${icon('info')}<div><strong>Why it matters.</strong> A standard process should have few variants.
        Each extra variant is an exception someone handles by hand: a rework loop, an invoice block, a retroactive PO.
        Cut the long tail and the process can be automated.</div></div>
    </div>
  </div>`;
  $('#vList').innerHTML = d.variants.map((v, i) => `
    <div class="variant" data-v="${esc(v.variant)}">
      <div class="variant-head"><span class="rank">${i + 1}</span>
        <div style="flex:1">${inlineBar(v.share, d.variants[0].share, `${fmt.pct(v.share)}`)}</div>
        <span class="faint num" style="font-size:12px;min-width:150px;text-align:right">${fmt.int(v.cases)} cases · ${fmt.days(v.median_cycle_days)}</span>
        ${v.happy_path ? statusBadge('good', 'Happy path') : v.maverick ? statusBadge('crit', 'Maverick') : statusBadge('warn', 'Exception')}
      </div>
      <div class="steps">${v.steps.map((s, k) => `${k ? '<span class="arr">›</span>' : ''}<span class="step ${stepClass(s)}">${esc(short(s))}</span>`).join('')}</div>
    </div>`).join('');
  $('#vList').addEventListener('click', (e) => {
    const v = e.target.closest('.variant'); if (!v) return;
    pmState.variant = v.dataset.v; location.hash = '#/process';
  });
  lineChart($('#vPareto'), { data: pareto, x: 'rank', xFmt: (r, long) => long ? `Top ${r} variants` : r,
    series: [{ key: 'cum', label: 'Cumulative share', color: seriesColor(0) }], yFmt: (v) => `${fmt.dec(v, 0)}%`, height: 220, endLabels: false });
}

// ====================================================================== BOTTLENECKS
export async function bottlenecks(view, { isCurrent }) {
  view.innerHTML = loading(500);
  const b = await api('/api/bottlenecks' + qs());
  if (!isCurrent()) return;
  const depts = [...new Set(b.heatmap.map(h => h.department))];
  const lv = b.low_value_catalog;
  const lastMonth = state.meta?.months?.at(-1) ?? '9999-12';
  const months = [...new Set(b.monthly.map(x => x.month))].filter(m => m <= lastMonth);
  const monthly = months.map(mo => {
    const r = { month: mo };
    b.monthly.filter(x => x.month === mo).forEach(x => r[`l${x.level}`] = x.median_days);
    return r;
  });
  view.innerHTML = `
  ${lv.cases ? `<div class="callout">${icon('bolt')}<div><strong>Quick win:</strong> ${fmt.int(lv.cases)} catalog orders under €1,000
    waited a combined <strong>${fmt.int(lv.total_wait_days)} days</strong> for approval (median ${fmt.days(lv.median_wait_days, 2)} per order).
    Only <strong>${fmt.int(lv.rejected)}</strong> were rejected. The approval step adds wait time without adding control. <a href="#/simulator">Model auto-approval →</a></div></div>` : ''}
  <div class="grid g-2 mt">
    <div class="card"><div class="card-head"><div><h3>Approval wait: department × level</h3><p>Median days from approval request to decision</p></div></div><div id="bHeat"></div></div>
    <div class="card"><div class="card-head"><div><h3>Approval wait over the year</h3><p>Median days per approval level, by month. Note the August holidays and the year-end peak</p></div></div><div class="chart" id="bMonthly"></div></div>
  </div>
  <div class="grid g-2 mt">
    <div class="card flush"><div class="card-head"><div><h3>Approver workload</h3><p>A single Level-2 approver handles most of the volume: a structural bottleneck</p></div></div><div id="bApprovers" style="margin-top:12px"></div></div>
    <div class="card"><div class="card-head"><div><h3>Slowest process steps</h3><p>Median wait between two activities (≥ 30 transitions)</p></div></div><div id="bTrans"></div></div>
  </div>`;
  heatmap($('#bHeat'), {
    rows: depts, cols: [1, 2, 3], colLabel: (c) => `Level ${c}`, fmt: (v) => fmt.dec(v, 1), legendText: 'median days',
    cell: (r, c) => {
      const h = b.heatmap.find(x => x.department === r && x.level === c);
      return h && { v: h.median_days, tip: tipRows(`${r} · Level ${c}`, [['Approvals', fmt.int(h.approvals)], ['Median', fmt.days(h.median_days, 2)], ['90th percentile', fmt.days(h.p90_days, 1)]]) };
    },
  });
  lineChart($('#bMonthly'), { data: monthly, x: 'month', xFmt: (m, long) => long ? fmt.monthY(m) : fmt.month(m), height: 250,
    series: [{ key: 'l1', label: 'Level 1 (Dept head)', color: seriesColor(0) }, { key: 'l2', label: 'Level 2 (Procurement)', color: seriesColor(1) }, { key: 'l3', label: 'Level 3 (CFO)', color: seriesColor(2) }],
    yFmt: (v) => `${fmt.dec(v, 1)} d` });
  const mxA = Math.max(...b.approvers.map(a => a.approvals));
  $('#bApprovers').appendChild(table([
    { key: 'approver', label: 'Approver', html: (r) => `<div style="font-weight:550">${esc(r.approver)}</div><div class="faint" style="font-size:11.5px">${esc(r.role)}</div>` },
    { key: 'approvals', label: 'Approvals', html: (r) => inlineBar(r.approvals, mxA, fmt.int(r.approvals)) },
    { key: 'median_days', label: 'Median', r: true, fmt: (v) => fmt.days(v, 2) },
    { key: 'p90_days', label: 'P90', r: true, fmt: (v) => fmt.days(v, 1) },
    { key: 'rejections', label: 'Rejected', r: true, fmt: fmt.int },
  ], b.approvers, { sortKey: 'median_days' }));
  hbars($('#bTrans'), {
    data: b.slowest_transitions.map(e => ({ name: `${short(e.source)} → ${short(e.target)}`, days: e.median_hours / 24, n: e.count })),
    label: 'name', value: 'days', fmt: (v) => `${fmt.dec(v, 1)} d`, color: seriesColor(1),
    tip: (d) => tipRows(d.name, [['Median wait', `${fmt.dec(d.days, 1)} days`], ['Transitions', fmt.int(d.n)]]),
  });
  $('#bTrans').insertAdjacentHTML('beforeend', `<p class="faint" style="font-size:12px;margin:12px 0 0">Clear → Pay and PO → Goods receipt are long by design (payment terms and supplier lead time). The waits worth acting on are the internal ones: approvals, invoice blocks and invoice clearing.</p>`);
}

// ====================================================================== COMPLIANCE
export async function compliance(view, { isCurrent }) {
  view.innerHTML = loading(500);
  const [c, o] = await Promise.all([api('/api/compliance' + qs()), api('/api/overview' + qs())]);
  if (!isCurrent()) return;
  const k = o.kpis;
  const totalInv = c.match_status.reduce((a, x) => a + x.invoices, 0);
  const notCaught = c.duplicates.filter(x => !x.duplicate_caught);
  view.innerHTML = `
  <div class="grid g-4">
    ${kpiTile({ label: 'Maverick spend share', value: fmt.pct(k.maverick_spend_pct), hint: `${fmt.eurK(c.maverick_by_department.reduce((a, x) => a + x.maverick_spend, 0))} without a PO`, status: statusBadge('crit', 'Action') })}
    ${kpiTile({ label: 'Cases without PO', value: fmt.pct(k.maverick_case_pct), hint: 'PO raised only after the invoice arrived' })}
    ${kpiTile({ label: 'First-time match rate', value: fmt.pct(k.first_time_match_pct), hint: `${fmt.int(totalInv - (c.match_status.find(x => x.match_status === 'Matched')?.invoices || 0))} invoices blocked` })}
    ${kpiTile({ label: 'Duplicate payments', value: fmt.eur(k.duplicate_paid), hint: `${notCaught.length} paid twice · ${c.duplicates.length - notCaught.length} caught by AP`, status: statusBadge('crit', 'Leakage') })}
  </div>
  <div class="grid g-2 mt">
    <div class="card"><div class="card-head"><div><h3>Maverick buying by department</h3><p>Share of cases that started with an invoice instead of a requisition</p></div></div><div id="cDept"></div></div>
    <div class="card flush"><div class="card-head"><div><h3>By category</h3><p>Maverick spend and spend with non-contracted suppliers</p></div></div><div id="cCat" style="margin-top:12px"></div></div>
  </div>
  <div class="grid g-2 mt">
    <div class="card"><div class="card-head"><div><h3>3-way match outcome</h3><p>PO ↔ goods receipt ↔ invoice, for each original invoice</p></div></div><div id="cMatch"></div>
      <div class="mt" id="cMatchT"></div></div>
    <div class="card flush"><div class="card-head"><div><h3>Suppliers with the most invoice exceptions</h3><p>Price and quantity variance rate (≥ 15 invoices)</p></div></div><div id="cVar" style="margin-top:12px"></div></div>
  </div>
  <div class="card flush mt"><div class="card-head"><div><h3>Duplicate invoices</h3><p>The supplier re-sent the same invoice with a slightly different number. Red rows were paid twice.</p></div></div><div id="cDup" style="margin-top:12px"></div></div>`;
  hbars($('#cDept'), { data: c.maverick_by_department, label: 'department', value: 'maverick_pct', fmt: (v) => fmt.pct(v), color: seriesColor(1),
    tip: (d) => tipRows(d.department, [['Maverick cases', `${fmt.int(d.maverick_cases)} of ${fmt.int(d.cases)}`], ['Share', fmt.pct(d.maverick_pct)], ['Maverick spend', fmt.eur(d.maverick_spend)]]),
    valueText: (d) => `${fmt.pct(d.maverick_pct)} · ${fmt.eurK(d.maverick_spend)}` });
  $$('#cDept .hbar').forEach(h => h.style.gridTemplateColumns = 'minmax(90px,28%) 1fr 120px');
  const mxM = Math.max(...c.maverick_by_category.map(x => x.maverick_spend));
  $('#cCat').appendChild(table([
    { key: 'category', label: 'Category' },
    { key: 'maverick_spend', label: 'Maverick spend', html: (r) => inlineBar(r.maverick_spend, mxM, fmt.eurK(r.maverick_spend), seriesColor(1)) },
    { key: 'maverick_pct', label: 'Cases', r: true, fmt: (v) => fmt.pct(v) },
    { key: 'off_contract_spend_pct', label: 'Off-contract', r: true, fmt: (v) => fmt.pct(v) },
  ], c.maverick_by_category, { sortKey: 'maverick_spend' }));
  const colorOf = { 'Matched': css('--s3'), 'Price Variance': css('--s2'), 'Quantity Variance': css('--s4'), 'No PO': css('--s8') };
  partBar($('#cMatch'), { parts: c.match_status.map(x => ({ label: x.match_status, value: x.invoices, color: colorOf[x.match_status] || css('--s7') })), fmt: fmt.int });
  $('#cMatchT').appendChild(table([
    { key: 'match_status', label: 'Outcome' }, { key: 'invoices', label: 'Invoices', r: true, fmt: fmt.int },
    { key: 'amount', label: 'Amount', r: true, fmt: fmt.eurK },
    { key: 'median_block_days', label: 'Median days blocked', r: true, fmt: (v) => v == null ? '–' : fmt.days(v) },
  ], c.match_status, { sortKey: 'invoices' }));
  $('#cVar').appendChild(table([
    { key: 'supplier', label: 'Supplier', html: (r) => `<div style="font-weight:550">${esc(r.supplier)}</div><div class="faint" style="font-size:11.5px">${esc(r.category)}</div>` },
    { key: 'invoices', label: 'Invoices', r: true, fmt: fmt.int },
    { key: 'variance_rate', label: 'Variance rate', html: (r) => inlineBar(r.variance_rate, 60, fmt.pct(r.variance_rate), r.variance_rate > 20 ? css('--s8') : css('--s2')) },
  ], c.variance_suppliers, { sortKey: 'variance_rate', onRow: (r) => location.hash = `#/cases/${encodeURIComponent(r.supplier)}` }));
  $('#cDup').appendChild(table([
    { key: 'invoice', label: 'Duplicate', html: (r) => `<span class="mono">${esc(r.invoice)}</span>` },
    { key: 'duplicate_of', label: 'Original', html: (r) => `<span class="mono">${esc(r.duplicate_of)}</span>` },
    { key: 'supplier', label: 'Supplier' },
    { key: 'original_invoice_no', label: 'Number (orig. → dup.)', html: (r) => `<span class="mono">${esc(r.original_invoice_no)} → ${esc(r.supplier_invoice_no)}</span>` },
    { key: 'amount_eur', label: 'Amount', r: true, fmt: fmt.eur2 },
    { key: 'duplicate_caught', label: 'Outcome', html: (r) => r.duplicate_caught ? statusBadge('good', 'Caught by AP') : statusBadge('crit', 'Paid twice') },
  ], c.duplicates, { sortKey: 'amount_eur', onRow: (r) => location.hash = `#/cases/${r.case_id}` }));
}

// ====================================================================== PAYMENTS
export async function payments(view, { isCurrent }) {
  view.innerHTML = loading(500);
  const p = await api('/api/payments' + qs());
  if (!isCurrent()) return;
  const k = p.kpis;
  view.innerHTML = `
  <div class="grid g-4">
    ${kpiTile({ label: 'On-time payments', value: fmt.pct(k.on_time_pct), hint: `${fmt.int(k.payments)} payments` })}
    ${kpiTile({ label: 'Average delay when late', value: fmt.dec(k.avg_days_late), unit: 'days', hint: 'Late payments risk supplier relationships and dunning fees' })}
    ${kpiTile({ label: 'Discount capture rate', value: fmt.pct(k.discount_capture_pct), hint: `${fmt.eurK(k.discount_taken)} taken of ${fmt.eurK(k.discount_available)} offered`, status: k.discount_capture_pct >= 90 ? statusBadge('good', 'On target') : statusBadge('warn', 'Below 90%') })}
    ${kpiTile({ label: 'Discounts lost', value: fmt.eur(k.discount_lost), hint: 'Annualised: pure margin leakage', status: statusBadge('crit', 'Leakage') })}
  </div>
  <div class="grid g-2 mt">
    <div class="card"><div class="card-head"><div><h3>Early-payment discounts (Skonto)</h3><p>Offered by suppliers vs. actually taken</p></div></div><div id="pDisc"></div>
      <div class="mt" id="pLost"></div></div>
    <div class="card"><div class="card-head"><div><h3>On-time payment rate by month</h3><p>By payment month</p></div></div><div class="chart" id="pMonthly"></div></div>
  </div>
  <div class="card flush mt"><div class="card-head"><div><h3>Invoice channel efficiency</h3><p>Structured e-invoices (XRechnung / ZUGFeRD) clear much faster than PDF or paper. Germany's B2B e-invoicing mandate is phasing in from 2025.</p></div></div><div id="pChan" style="margin-top:12px"></div></div>`;
  partBar($('#pDisc'), { parts: [{ label: 'Taken', value: k.discount_taken || 0, color: seriesColor(2) }, { label: 'Lost', value: k.discount_lost || 0, color: seriesColor(1) }], fmt: fmt.eur });
  $('#pLost').innerHTML = `<div class="faint" style="font-size:12px;margin-bottom:8px;font-weight:600;text-transform:uppercase;letter-spacing:.04em">Top suppliers by lost discount</div><div id="pLostB"></div>`;
  hbars($('#pLostB'), { data: p.discount_lost_by_supplier.slice(0, 8), label: 'supplier', value: 'lost', fmt: fmt.eur, color: seriesColor(1),
    tip: (d) => tipRows(d.supplier, [['Lost', fmt.eur(d.lost)], ['Terms', `${d.discount_pct}% within ${d.discount_days} days`], ['Invoices with lost discount', fmt.int(d.invoices)]]) });
  lineChart($('#pMonthly'), { data: p.monthly.filter(x => x.payments >= 20), x: 'month', xFmt: (m, long) => long ? fmt.monthY(m) : fmt.month(m), height: 280,
    series: [{ key: 'on_time_pct', label: 'On-time %', color: seriesColor(0) }], yFmt: (v) => `${fmt.dec(v, 0)}%`, endLabels: false });
  const mxC = Math.max(...p.by_channel.map(c => c.median_clear_days));
  $('#pChan').appendChild(table([
    { key: 'channel', label: 'Channel', html: (r) => `<b>${esc(r.channel)}</b>` },
    { key: 'invoices', label: 'Invoices', r: true, fmt: fmt.int },
    { key: 'median_clear_days', label: 'Median days receipt → cleared', html: (r) => inlineBar(r.median_clear_days, mxC, fmt.days(r.median_clear_days, 2), r.channel === 'E-Invoice' ? seriesColor(2) : seriesColor(1)) },
    { key: 'block_rate', label: 'Block rate', r: true, fmt: (v) => fmt.pct(v) },
    { key: 'discount_capture_pct', label: 'Discount capture', r: true, fmt: (v) => fmt.pct(v) },
  ], p.by_channel, { sortKey: 'invoices' }));
}

// ====================================================================== SUPPLIERS
export async function suppliers(view, { isCurrent }) {
  view.innerHTML = loading(500);
  const s = await api('/api/suppliers' + qs());
  if (!isCurrent()) return;
  const mx = Math.max(...s.map(x => x.spend));
  const top10 = s.slice(0, 10).reduce((a, x) => a + x.spend, 0), total = s.reduce((a, x) => a + x.spend, 0);
  view.innerHTML = `
  <div class="grid g-4">
    ${kpiTile({ label: 'Active suppliers', value: fmt.int(s.length) })}
    ${kpiTile({ label: 'Top-10 spend concentration', value: fmt.pct((100 * top10) / (total || 1)) })}
    ${kpiTile({ label: 'Spend with contracted suppliers', value: fmt.pct((100 * s.filter(x => x.contracted).reduce((a, x) => a + x.spend, 0)) / (total || 1)) })}
    ${kpiTile({ label: 'Suppliers sending e-invoices', value: fmt.pct((100 * s.filter(x => x.e_invoicing).length) / (s.length || 1)), hint: 'Target for the e-invoicing roll-out' })}
  </div>
  <div class="card flush mt"><div class="card-head"><div><h3>Supplier scorecard</h3><p>Click a supplier to see its cases</p></div><span class="spacer"></span>
    <div class="search">${icon('search')}<input id="sSearch" placeholder="Search supplier or category…"></div></div><div id="sTable" style="margin-top:12px"></div></div>`;
  const cols = [
    { key: 'name', label: 'Supplier', html: (r) => `<div style="font-weight:550">${esc(r.name)}</div><div class="faint" style="font-size:11.5px">${esc(r.category)} · ${esc(r.city)}, ${esc(r.country)}</div>` },
    { key: 'contracted', label: 'Status', html: (r) => `<div class="flags">${r.contracted ? '<span class="badge info">Contract</span>' : '<span class="badge">No contract</span>'}${r.e_invoicing ? '<span class="badge good">E-invoice</span>' : ''}</div>` },
    { key: 'spend', label: 'Spend', html: (r) => inlineBar(r.spend, mx, fmt.eurK(r.spend)) },
    { key: 'cases', label: 'Cases', r: true, fmt: fmt.int },
    { key: 'on_time_delivery_pct', label: 'On-time delivery', r: true, html: (r) => `<span style="color:${r.on_time_delivery_pct < 70 ? 'var(--crit-ink)' : 'inherit'}">${fmt.pct(r.on_time_delivery_pct)}</span>` },
    { key: 'invoice_block_pct', label: 'Invoice blocks', r: true, html: (r) => `<span style="color:${r.invoice_block_pct > 30 ? 'var(--crit-ink)' : 'inherit'}">${fmt.pct(r.invoice_block_pct)}</span>` },
    { key: 'maverick_pct', label: 'Maverick', r: true, fmt: (v) => fmt.pct(v) },
    { key: 'payment_terms_days', label: 'Terms', r: true, html: (r) => `${r.payment_terms_days} d${r.discount_pct ? ` · ${r.discount_pct}%` : ''}` },
    { key: 'discount_lost', label: 'Discount lost', r: true, fmt: fmt.eur },
  ];
  const render = (q = '') => {
    const f = q ? s.filter(x => `${x.name} ${x.category} ${x.city}`.toLowerCase().includes(q.toLowerCase())) : s;
    $('#sTable').replaceChildren(table(cols, f, { sortKey: 'spend', onRow: (r) => location.hash = `#/cases/${encodeURIComponent(r.name)}` }));
  };
  render();
  $('#sSearch').addEventListener('input', (e) => render(e.target.value));
}
