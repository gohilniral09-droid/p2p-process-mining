// Improve: What-if simulator (TO-BE business case) and improvement backlog (Kanban with audit trail)
import { api, fmt, esc, $, $$, icon, loading, modal, toast, debounce, tipRows, seriesColor, applyIcons } from '../core.js';
import { hbars } from '../charts.js';
import { confetti } from '../fx.js';

// ====================================================================== SIMULATOR
const LEVERS = [
  { key: 'auto_approve_threshold', label: 'Auto-approve catalog orders below', min: 0, max: 5000, step: 250, f: (v) => v ? fmt.eur(v) : 'Off',
    help: 'Catalog items within budget skip approval. A monthly post-hoc review replaces the upfront check.' },
  { key: 'l2_threshold', label: 'Level-2 approval only above', min: 1000, max: 25000, step: 1000, f: (v) => v <= 1000 ? '€1,000 (as-is)' : fmt.eur(v),
    help: 'Today every order ≥ €1,000 also needs Procurement approval (Level 2).' },
  { key: 'maverick_reduction_pct', label: 'Maverick spend moved onto contracts', min: 0, max: 100, step: 5, f: (v) => `${v}%`,
    help: '"No PO, No Pay" policy plus catalogs for Facilities and Marketing.' },
  { key: 'einvoice_adoption_pct', label: 'Paper/PDF invoices converted to e-invoices', min: 0, max: 100, step: 5, f: (v) => `${v}%`,
    help: 'Supplier onboarding to XRechnung / ZUGFeRD, with auto-matching for clean invoices.' },
  { key: 'discount_capture_pct', label: 'Lost early-payment discounts recovered', min: 0, max: 100, step: 5, f: (v) => `${v}%`,
    help: 'Discount-bearing invoices go to the front of the AP queue and the payment run.' },
];
const ASSUMP = [
  ['hourly_cost_eur', 'Hourly cost (€)'], ['minutes_per_approval', 'Minutes per approval'], ['off_contract_premium_pct', 'Off-contract premium (%)'],
  ['maverick_handling_eur', 'Handling cost per PO-less invoice (€)'], ['cost_paper_invoice_eur', 'Cost per paper invoice (€)'], ['cost_pdf_invoice_eur', 'Cost per PDF invoice (€)'],
  ['cost_e_invoice_eur', 'Cost per e-invoice (€)'], ['duplicate_recovery_pct', 'Duplicate prevention (%)'], ['implementation_cost_eur', 'One-off implementation cost (€)'],
];
const LEVER_TO_INITIATIVE = {
  auto_approve: { area: 'Approval', kpi: 'Median PR→PO lead time (days)', effort: 'S' },
  l2_threshold: { area: 'Approval', kpi: 'Approvals per order', effort: 'S' },
  maverick: { area: 'Compliance', kpi: 'Maverick spend share (%)', effort: 'M' },
  einvoice: { area: 'Invoice', kpi: 'Touchless invoice rate (%)', effort: 'L' },
  discount: { area: 'Payment', kpi: 'Discount capture rate (%)', effort: 'S' },
  duplicate: { area: 'Invoice', kpi: 'Duplicate payments (€)', effort: 'S' },
};
const sim = { levers: null, assumptions: null, last: null };

export async function simulator(view, { isCurrent }) {
  view.innerHTML = loading(500);
  const def = await api('/api/simulator/defaults');
  if (!isCurrent()) return;
  sim.levers ??= { ...def.levers };
  sim.assumptions ??= { ...def.assumptions };
  view.innerHTML = `
  <div class="grid sim-layout">
    <div class="card"><div class="card-head"><div><h3>TO-BE levers</h3><p>Each lever is evaluated against the actual 2025 cases</p></div></div>
      <div id="levers">${LEVERS.map(l => `<div class="lever"><div class="lever-top"><label for="lv-${l.key}">${l.label}</label><output id="o-${l.key}"></output></div>
        <p>${l.help}</p><input type="range" id="lv-${l.key}" data-k="${l.key}" min="${l.min}" max="${l.max}" step="${l.step}" value="${sim.levers[l.key]}"></div>`).join('')}
        <div class="lever"><div class="lever-top"><label for="lv-dup">Duplicate-invoice detection rule</label>
          <label class="switch"><input type="checkbox" id="lv-dup" ${sim.levers.duplicate_detection ? 'checked' : ''}><span></span></label></div>
          <p>Fuzzy check on supplier, amount, date and normalised invoice number before posting.</p></div>
      </div>
      <details class="assumptions"><summary>Assumptions (editable)</summary>
        <div class="assump-grid">${ASSUMP.map(([k, l]) => `<label>${l}<input type="number" step="any" min="0" data-a="${k}" value="${sim.assumptions[k]}"></label>`).join('')}</div>
        <button class="ghost-btn mt" id="resetSim">Reset to defaults</button>
      </details>
    </div>
    <div class="stack">
      <div class="big-result" id="simTotals">${loading(70)}</div>
      <div class="card"><div class="card-head"><div><h3>Annual value by lever</h3><p>Hover a bar to see how it is calculated</p></div></div><div id="simBars"></div></div>
      <div class="card flush"><div class="card-head"><div><h3>Lever detail</h3><p>Send a lever to the improvement backlog as a new initiative</p></div></div><div id="simTable" style="margin-top:12px"></div></div>
      <div class="card"><div class="card-head"><div><h3>Saved scenarios</h3><p>Stored in the database. Compare options before the steering committee.</p></div></div>
        <form class="row" id="saveForm"><input id="scName" placeholder="Scenario name, e.g. 'Conservative 2026'" maxlength="120" style="flex:1"><button class="btn primary" type="submit">${icon('save')}Save scenario</button></form>
        <div id="scList" class="mt"></div></div>
    </div>
  </div>`;
  applyIcons(view);
  const outputs = () => LEVERS.forEach(l => $(`#o-${l.key}`).textContent = l.f(+sim.levers[l.key]));
  outputs();
  const run = debounce(async () => {
    try { sim.last = await api('/api/simulate', { method: 'POST', body: { levers: sim.levers, assumptions: sim.assumptions } }); }
    catch (e) { toast(e.message, true); return; }
    if (isCurrent()) renderResult(sim.last);
  }, 120);
  $('#levers').addEventListener('input', (e) => {
    if (e.target.dataset.k) { sim.levers[e.target.dataset.k] = +e.target.value; outputs(); }
    if (e.target.id === 'lv-dup') sim.levers.duplicate_detection = e.target.checked;
    run();
  });
  view.querySelector('.assump-grid').addEventListener('input', (e) => {
    const k = e.target.dataset.a; if (!k) return;
    const v = parseFloat(e.target.value);
    if (!Number.isNaN(v) && v >= 0) { sim.assumptions[k] = v; run(); }
  });
  $('#resetSim').addEventListener('click', () => { sim.levers = { ...def.levers }; sim.assumptions = { ...def.assumptions }; simulator(view, { isCurrent }); });
  $('#saveForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = $('#scName').value.trim() || `Scenario ${new Date().toLocaleString('en-GB')}`;
    await api('/api/scenarios', { method: 'POST', body: { name, levers: sim.levers, assumptions: sim.assumptions } });
    $('#scName').value = '';
    toast(`Scenario “${name}” saved. Load it any time below.`);
    confetti({ count: 90, origin: { x: e.submitter?.getBoundingClientRect().left ?? innerWidth / 2, y: e.submitter?.getBoundingClientRect().top ?? innerHeight / 2 } });
    loadScenarios(view, isCurrent);
  });
  run();
  loadScenarios(view, isCurrent);
}

function renderResult(r) {
  $('#simTotals').innerHTML = `
    <div><div class="label">Annual savings</div><div class="value hero-val">${fmt.eurK(r.total_annual_eur)}</div></div>
    <div><div class="label">Payback period</div><div class="value">${r.payback_months == null ? '–' : `${fmt.dec(r.payback_months)} mo`}</div></div>
    <div><div class="label">Capacity freed</div><div class="value">${fmt.int(r.hours_freed)} h</div><div class="faint" style="font-size:12px">≈ ${fmt.dec(r.fte_freed, 2)} FTE</div></div>
    <div><div class="label">3-year ROI</div><div class="value">${r.three_year_roi_pct == null ? '–' : fmt.pct(r.three_year_roi_pct, 0)}</div></div>`;
  hbars($('#simBars'), { data: r.levers, label: 'lever', value: 'annual_eur', fmt: fmt.eur, color: seriesColor(2),
    tip: (d) => tipRows(d.lever, [['Annual value', fmt.eur(d.annual_eur)], ['Hours freed', fmt.int(d.hours)], ...(d.days_saved_median ? [['Median days saved / case', fmt.dec(d.days_saved_median)]] : [])]) + `<div class="faint" style="margin-top:6px;font-size:12px">${esc(d.detail)}</div>` });
  $$('#simBars .hbar').forEach(h => h.style.gridTemplateColumns = 'minmax(160px,36%) 1fr auto');
  $('#simTable').innerHTML = `<div class="table-wrap"><table class="tbl"><thead><tr><th>Lever</th><th class="r">Annual €</th><th class="r">Hours</th><th class="r">Days saved</th><th></th></tr></thead><tbody>
    ${r.levers.map((l, i) => `<tr><td><div style="font-weight:600">${esc(l.lever)}</div><div class="faint" style="font-size:12px">${esc(l.detail)}</div></td>
      <td class="r">${fmt.eur(l.annual_eur)}</td><td class="r">${fmt.int(l.hours)}</td><td class="r">${l.days_saved_median ? fmt.days(l.days_saved_median) : '–'}</td>
      <td class="r"><button class="btn" data-push="${i}">${icon('plus')}Backlog</button></td></tr>`).join('')}</tbody></table></div>`;
  applyIcons($('#simTable'));
  $('#simTable').onclick = async (e) => {
    const b = e.target.closest('[data-push]'); if (!b) return;
    const l = r.levers[+b.dataset.push], m = LEVER_TO_INITIATIVE[l.key] || { area: 'Data', effort: 'M' };
    try {
      await api('/api/initiatives', { method: 'POST', body: { title: l.lever, problem: `Identified in the what-if simulator: ${l.detail}.`, proposed_change: l.detail,
        area: m.area, kpi: m.kpi, effort: m.effort, impact_eur: l.annual_eur, priority: 'Should', status: 'Idea', owner: '' } });
      toast(`“${l.lever}” added to the backlog`);
    } catch (err) { toast(err.message, true); }
  };
}

async function loadScenarios(view, isCurrent) {
  const list = await api('/api/scenarios');
  if (!isCurrent()) return;
  const el = $('#scList');
  if (!list.length) { el.innerHTML = '<div class="faint" style="font-size:13px">No saved scenarios yet.</div>'; return; }
  el.innerHTML = `<div id="scBars" style="margin-bottom:14px"></div><div class="table-wrap"><table class="tbl"><thead><tr><th>Scenario</th><th>Saved</th><th class="r">Annual €</th><th class="r">Payback</th><th class="r">3-yr ROI</th><th></th></tr></thead><tbody>
    ${list.map(s => `<tr><td style="font-weight:600">${esc(s.name)}</td><td class="faint">${fmt.dt(s.created_at)}</td><td class="r">${fmt.eur(s.result.total_annual_eur)}</td>
      <td class="r">${s.result.payback_months == null ? '–' : `${fmt.dec(s.result.payback_months)} mo`}</td><td class="r">${s.result.three_year_roi_pct == null ? '–' : fmt.pct(s.result.three_year_roi_pct, 0)}</td>
      <td class="r" style="white-space:nowrap"><button class="btn" data-load="${s.id}">Load</button> <button class="icon-btn" style="display:inline-grid;width:32px;height:32px;vertical-align:middle" data-del="${s.id}" aria-label="Delete scenario">${icon('trash')}</button></td></tr>`).join('')}
  </tbody></table></div>`;
  if (list.length > 1) hbars($('#scBars'), { data: list.map(s => ({ name: s.name, v: s.result.total_annual_eur })), label: 'name', value: 'v', fmt: fmt.eurK, color: seriesColor(0) });
  applyIcons(el);
  el.onclick = async (e) => {
    const ld = e.target.closest('[data-load]'), dl = e.target.closest('[data-del]');
    if (ld) {
      const s = list.find(x => x.id === +ld.dataset.load);
      sim.levers = { ...s.params.levers }; sim.assumptions = { ...s.params.assumptions };
      simulator(view, { isCurrent }); toast(`Loaded “${s.name}”`);
    }
    if (dl) { await api(`/api/scenarios/${dl.dataset.del}`, { method: 'DELETE' }); toast('Scenario deleted'); loadScenarios(view, isCurrent); }
  };
}

// ====================================================================== BACKLOG
const STATUSES = ['Idea', 'Analysed', 'Approved', 'In Delivery', 'Done'];
const PRIO = { Must: 'crit', Should: 'warn', Could: 'info', "Won't": '' };

export async function backlog(view, { isCurrent }) {
  view.innerHTML = loading(500);
  const items = await api('/api/initiatives');
  if (!isCurrent()) return;
  const total = items.filter(i => i.status !== "Won't").reduce((a, i) => a + i.impact_eur, 0);
  const committed = items.filter(i => ['Approved', 'In Delivery', 'Done'].includes(i.status)).reduce((a, i) => a + i.impact_eur, 0);
  view.innerHTML = `
  <div class="row wrap" style="margin-bottom:16px">
    <div class="card kpi" style="min-width:200px"><div class="label">Pipeline value</div><div class="value num">${fmt.eurK(total)}</div><div class="hint">${items.length} initiatives</div></div>
    <div class="card kpi" style="min-width:200px"><div class="label">Committed (approved or later)</div><div class="value num">${fmt.eurK(committed)}</div><div class="hint">${total ? fmt.pct((100 * committed) / total, 0) : '–'} of pipeline</div></div>
    <div class="card kpi" style="min-width:200px"><div class="label">Must-haves open</div><div class="value num">${items.filter(i => i.priority === 'Must' && i.status !== 'Done').length}</div><div class="hint">MoSCoW prioritisation</div></div>
    <span class="spacer"></span>
    <a class="btn" href="/api/initiatives.csv">${icon('download')}Export CSV</a>
    <button class="btn primary" id="newInit">${icon('plus')}New initiative</button>
  </div>
  <div class="kanban" id="kanban">${STATUSES.map(s => {
    const col = items.filter(i => i.status === s);
    return `<div class="kcol" data-status="${s}"><div class="kcol-head">${s}<span class="count">${col.length}</span><span class="sum">${fmt.eurK(col.reduce((a, i) => a + i.impact_eur, 0))}</span></div>
      ${col.map(i => `<article class="kcard" draggable="true" data-id="${i.id}" tabindex="0">
        <h4>${esc(i.title)}</h4>
        <div class="meta"><span class="badge ${PRIO[i.priority]}">${esc(i.priority)}</span><span class="badge">${esc(i.area)}</span><span class="badge">Effort ${i.effort}</span></div>
        <div class="impact">${fmt.eurK(i.impact_eur)}<span>${esc(i.owner || 'Unassigned')}</span></div></article>`).join('')}</div>`;
  }).join('')}</div>
  <p class="faint" style="font-size:12px;margin-top:10px">Drag cards between columns to change their status. Every change is written to the audit trail.</p>`;
  applyIcons(view);
  let dragId = null;
  const kb = $('#kanban');
  kb.addEventListener('dragstart', (e) => { const c = e.target.closest('.kcard'); if (!c) return; dragId = c.dataset.id; c.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; });
  kb.addEventListener('dragend', (e) => { e.target.closest('.kcard')?.classList.remove('dragging'); $$('.kcol').forEach(c => c.classList.remove('drop')); });
  kb.addEventListener('dragover', (e) => { const col = e.target.closest('.kcol'); if (!col) return; e.preventDefault(); $$('.kcol').forEach(c => c.classList.toggle('drop', c === col)); });
  kb.addEventListener('drop', async (e) => {
    const col = e.target.closest('.kcol'); if (!col || !dragId) return;
    e.preventDefault();
    const it = items.find(i => i.id === +dragId);
    if (it && it.status !== col.dataset.status) {
      await api(`/api/initiatives/${dragId}`, { method: 'PATCH', body: { status: col.dataset.status } });
      if (col.dataset.status === 'Done') { toast(`Delivered: “${it.title}” is done. Value realised.`); confetti({ origin: { x: e.clientX, y: e.clientY } }); }
      else toast(`Moved to ${col.dataset.status}`);
      backlog(view, { isCurrent });
    }
    dragId = null;
  });
  kb.addEventListener('click', (e) => { const c = e.target.closest('.kcard'); if (c) editInitiative(items.find(i => i.id === +c.dataset.id), () => backlog(view, { isCurrent })); });
  kb.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const c = e.target.closest('.kcard'); if (c) c.click(); } });
  $('#newInit').addEventListener('click', () => editInitiative(null, () => backlog(view, { isCurrent })));
}

async function editInitiative(it, done) {
  const v = it || { title: '', problem: '', proposed_change: '', area: 'Approval', kpi: '', impact_eur: 0, effort: 'M', priority: 'Should', status: 'Idea', owner: '' };
  const opt = (arr, cur) => arr.map(x => `<option ${x === cur ? 'selected' : ''}>${esc(x)}</option>`).join('');
  const panel = modal.open(`
    <div class="modal-head"><h3 style="flex:1">${it ? 'Edit initiative' : 'New initiative'}</h3><button class="icon-btn" data-close aria-label="Close">${icon('x')}</button></div>
    <form id="iForm"><div class="modal-body">
      <label class="field">Title<input name="title" required minlength="3" maxlength="160" value="${esc(v.title)}"></label>
      <label class="field">Problem (AS-IS)<textarea name="problem" required minlength="3">${esc(v.problem)}</textarea></label>
      <label class="field">Proposed change (TO-BE)<textarea name="proposed_change" required minlength="3">${esc(v.proposed_change)}</textarea></label>
      <div class="grid g-3" style="gap:10px">
        <label class="field">Area<select name="area">${opt(['Approval', 'Compliance', 'Invoice', 'Payment', 'Supplier', 'Data'], v.area)}</select></label>
        <label class="field">Priority<select name="priority">${opt(['Must', 'Should', 'Could', "Won't"], v.priority)}</select></label>
        <label class="field">Status<select name="status">${opt(STATUSES, v.status)}</select></label>
        <label class="field">Effort<select name="effort">${opt(['S', 'M', 'L'], v.effort)}</select></label>
        <label class="field">Annual impact (€)<input name="impact_eur" type="number" min="0" step="100" value="${v.impact_eur}"></label>
        <label class="field">Owner<input name="owner" maxlength="120" value="${esc(v.owner || '')}"></label>
      </div>
      <label class="field">Success KPI<input name="kpi" maxlength="160" value="${esc(v.kpi || '')}"></label>
      ${it ? `<div><div class="faint" style="font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:.04em;margin:6px 0">${icon('history')} Audit trail</div><div id="hist" class="faint" style="font-size:12.5px">Loading…</div></div>` : ''}
    </div>
    <div class="modal-foot">${it ? `<button type="button" class="btn danger" id="iDel">${icon('trash')}Delete</button><span class="spacer"></span>` : ''}
      <button type="button" class="btn" data-close>Cancel</button><button type="submit" class="btn primary">${icon('check')}Save</button></div></form>`);
  if (it) {
    api(`/api/initiatives/${it.id}/history`).then(h => {
      const el = panel.querySelector('#hist'); if (!el) return;
      el.innerHTML = h.map(x => `<div style="padding:4px 0;border-bottom:1px solid var(--hair)"><span class="num">${fmt.dt(x.changed_at)}</span> · ${x.field === 'created'
        ? 'Created' : `<b>${esc(x.field)}</b>: ${esc(x.old_value ?? '∅')} → ${esc(x.new_value ?? '∅')}`}</div>`).join('');
    });
    panel.querySelector('#iDel').addEventListener('click', async () => {
      if (!confirm(`Delete “${it.title}”? This cannot be undone.`)) return;
      await api(`/api/initiatives/${it.id}`, { method: 'DELETE' });
      modal.close(); toast('Initiative deleted'); done();
    });
  }
  panel.querySelector('#iForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.target));
    body.impact_eur = +body.impact_eur || 0;
    try {
      if (it) await api(`/api/initiatives/${it.id}`, { method: 'PATCH', body });
      else await api('/api/initiatives', { method: 'POST', body });
      modal.close(); toast('Initiative saved'); done();
    } catch (err) { toast(err.message, true); }
  });
}
