// Case explorer: filterable list + drawer with timeline, documents and persistent analyst notes
import { api, qs, fmt, esc, $, icon, loading, statusBadge, drawer, toast, debounce, applyIcons } from '../core.js';

const FLAGS = [['', 'All cases'], ['happy', 'Happy path'], ['maverick', 'Maverick (no PO)'], ['rework', 'Rework'],
  ['blocked', 'Invoice blocked'], ['late', 'Paid late'], ['discount_lost', 'Discount lost'], ['duplicate', 'Paid twice']];
const st = { q: '', flag: '', sort: 'started', desc: true, page: 1, size: 25 };

const flagBadges = (c) => [
  c.happy_path ? '<span class="badge good">Happy path</span>' : '',
  c.maverick ? '<span class="badge crit">No PO</span>' : '',
  c.rework ? '<span class="badge serious">Rework</span>' : '',
  c.invoice_blocked && !c.maverick ? '<span class="badge warn">Blocked</span>' : '',
  c.paid_late ? '<span class="badge serious">Late</span>' : '',
  c.discount_lost_eur > 0 ? '<span class="badge warn">Skonto lost</span>' : '',
  c.duplicate_paid_eur > 0 ? '<span class="badge crit">Paid twice</span>' : '',
].join('');

export async function page(view, { args, isCurrent }) {
  if (args?.[0]) {
    const a = decodeURIComponent(args[0]);
    if (/^C-\d{6}$/.test(a)) { setTimeout(() => openCase(a), 50); st.q = ''; }
    else st.q = a;
    st.page = 1;
  }
  view.innerHTML = `
  <div class="card flush">
    <div class="card-head" style="flex-wrap:wrap;gap:10px">
      <div class="chips" id="cFlags">${FLAGS.map(([k, l]) => `<button class="chip ${st.flag === k ? 'on' : ''}" data-f="${k}">${l}</button>`).join('')}</div>
      <span class="spacer"></span>
      <div class="search">${icon('search')}<input id="cQ" placeholder="Case ID, supplier or category…" value="${esc(st.q)}"></div>
    </div>
    <div id="cTable" style="margin-top:12px">${loading(400)}</div>
  </div>`;
  const load = async () => {
    const d = await api('/api/cases' + qs({ q: st.q, flag: st.flag, sort: st.sort, desc: st.desc, page: st.page, size: st.size }));
    if (!isCurrent()) return;
    renderTable(d);
  };
  $('#cFlags').addEventListener('click', (e) => {
    const b = e.target.closest('.chip'); if (!b) return;
    st.flag = b.dataset.f; st.page = 1;
    view.querySelectorAll('#cFlags .chip').forEach(x => x.classList.toggle('on', x === b));
    load();
  });
  $('#cQ').addEventListener('input', debounce((e) => { st.q = e.target.value.trim(); st.page = 1; load(); }, 250));
  $('#cTable').addEventListener('click', (e) => {
    const th = e.target.closest('th[data-s]');
    if (th) { st.desc = st.sort === th.dataset.s ? !st.desc : true; st.sort = th.dataset.s; load(); return; }
    const pg = e.target.closest('[data-page]');
    if (pg) { st.page = +pg.dataset.page; load(); return; }
    const tr = e.target.closest('tr[data-id]');
    if (tr) openCase(tr.dataset.id, load);
  });
  await load();
}

function renderTable(d) {
  const pages = Math.max(1, Math.ceil(d.total / d.size));
  const th = (k, l, r) => `<th class="sortable ${r ? 'r' : ''}" data-s="${k}">${l}${st.sort === k ? `<span class="arrow">${st.desc ? '↓' : '↑'}</span>` : ''}</th>`;
  $('#cTable').innerHTML = `<div class="table-wrap"><table class="tbl"><thead><tr>
      ${th('id', 'Case')}<th>Department</th><th>Category</th><th>Supplier</th>${th('amount', 'Amount', 1)}${th('started', 'Started')}${th('cycle', 'Cycle', 1)}<th>Flags</th><th class="r">Notes</th>
    </tr></thead><tbody>${d.items.map(c => `<tr class="clickable" data-id="${c.id}">
      <td class="mono">${c.id}</td><td>${esc(c.department)}</td><td>${esc(c.category)}</td>
      <td style="max-width:240px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(c.supplier)}</td>
      <td class="r nw">${fmt.eur2(c.amount_eur)}</td><td class="nw">${fmt.date(c.started_at)}</td><td class="r nw">${fmt.days(c.cycle_days)}</td>
      <td><div class="flags">${flagBadges(c)}</div></td><td class="r">${c.notes ? `<span class="badge info">${c.notes}</span>` : ''}</td></tr>`).join('')}
      ${d.items.length ? '' : '<tr><td colspan="9" class="empty">No cases match these filters</td></tr>'}</tbody></table></div>
    <div class="pager"><span>${fmt.int(d.total)} cases</span><span class="spacer"></span>
      <button class="btn" data-page="${d.page - 1}" ${d.page <= 1 ? 'disabled' : ''}>Previous</button>
      <span class="num">Page ${d.page} of ${pages}</span>
      <button class="btn" data-page="${d.page + 1}" ${d.page >= pages ? 'disabled' : ''}>Next</button></div>`;
}

const evClass = (a) => /Reject|Block|Rework|Duplicate/.test(a) ? 'bad' : /Pay Invoice/.test(a) ? 'ok' : /Resolve/.test(a) ? 'warn' : '';

export async function openCase(id, onChange) {
  const panel = drawer.open(`<div class="drawer-body">${loading(600)}</div>`, onChange);
  let d;
  try { d = await api(`/api/cases/${encodeURIComponent(id)}`); } catch (e) { panel.innerHTML = `<div class="drawer-body"><div class="empty">${esc(e.message)}</div></div>`; return; }
  const c = d.case, docs = d.documents;
  const po = docs.purchase_order, pr = docs.requisition;
  const inv = docs.invoices, pays = docs.payments;
  panel.innerHTML = `
  <div class="drawer-head">
    <div style="flex:1;min-width:0">
      <div class="faint mono">${c.id} · ${esc(c.department)} (${esc(c.cost_center)})</div>
      <h2 style="font-size:18px;margin:2px 0 6px">${esc(c.category)} · ${fmt.eur2(c.amount_eur)}</h2>
      <div class="flags">${flagBadges(c)}</div>
    </div>
    <button class="icon-btn" data-close aria-label="Close">${icon('x')}</button>
  </div>
  <div class="drawer-body">
    <div class="grid g-3">
      <div class="card kpi"><div class="label">Cycle time</div><div class="value num">${fmt.dec(c.cycle_days)}<small>days</small></div></div>
      <div class="card kpi"><div class="label">Events</div><div class="value num">${d.events.length}</div></div>
      <div class="card kpi"><div class="label">Supplier</div><div style="font-weight:600;margin-top:6px;font-size:13px">${esc(c.supplier)}</div>
        <div class="faint" style="font-size:12px">${c.contracted ? 'Contracted' : 'No contract'} · ${c.payment_terms_days} d terms${c.discount_pct ? ` · ${c.discount_pct}%/${c.discount_days} d Skonto` : ''}</div></div>
    </div>
    <div class="card"><div class="card-head"><div><h3>Event timeline</h3><p>Reconstructed from the event log; the badges show the wait since the previous step</p></div></div>
      <div class="timeline">${d.events.map(e => `
        ${e.hours_since_prev != null ? `<div class="tl-gap ${e.hours_since_prev > 96 ? 'long' : ''}" style="margin-left:-2px">+ ${fmt.hours(e.hours_since_prev)}</div>` : ''}
        <div class="tl-item ${evClass(e.activity)}"><div class="t">${esc(e.activity)}</div><div class="m">${fmt.dt(e.ts)} · ${esc(e.resource)}</div></div>`).join('')}
      </div></div>
    <div class="card"><div class="card-head"><div><h3>Documents</h3></div></div>
      <dl class="kv">
        ${pr ? `<dt>Requisition</dt><dd><span class="mono">${pr.id}</span> · ${esc(pr.requester)} · ${fmt.dt(pr.created_at)}</dd>` : `<dt>Requisition</dt><dd><span class="badge crit">None: purchase made without a requisition</span></dd>`}
        ${docs.approvals.map(a => `<dt>Approval L${a.level}</dt><dd>${esc(a.approver)} · ${a.decision === 'Rejected' ? '<span class="badge crit">Rejected</span>' : 'Approved'} after ${fmt.days(a.wait_days, 2)}</dd>`).join('')}
        ${po ? `<dt>Purchase order</dt><dd><span class="mono">${po.id}</span> · ${esc(po.buyer)} · ${fmt.dt(po.created_at)}${po.catalog_item ? ' · <span class="badge info">Catalog</span>' : ''}${po.retroactive ? ' · <span class="badge crit">Retroactive</span>' : ''}</dd>` : ''}
        ${docs.goods_receipt ? `<dt>Goods receipt</dt><dd>${fmt.dt(docs.goods_receipt.received_at)} · ${docs.goods_receipt.on_time ? 'On time' : '<span class="badge serious">Late delivery</span>'}</dd>` : ''}
        ${inv.map(i => `<dt>Invoice${i.is_duplicate ? ' (duplicate)' : ''}</dt><dd><span class="mono">${i.id}</span> · supplier no. <span class="mono">${esc(i.supplier_invoice_no)}</span> · ${esc(i.channel)} · ${fmt.eur2(i.amount_eur)}
            · ${i.match_status === 'Matched' ? 'Matched' : `<span class="badge warn">${esc(i.match_status)}</span>`}${i.is_duplicate ? (i.duplicate_caught ? ' · <span class="badge good">Caught</span>' : ' · <span class="badge crit">Paid twice</span>') : ''}
            <div class="faint" style="font-size:12px">Due ${fmt.date(i.due_date)}${i.discount_deadline ? ` · discount deadline ${fmt.date(i.discount_deadline)} (${fmt.eur2(i.discount_available_eur)})` : ''}</div></dd>`).join('')}
        ${pays.map(p => `<dt>Payment</dt><dd>${fmt.dt(p.paid_at)} · ${fmt.eur2(p.amount_eur)}${p.discount_taken_eur ? ` · <span class="badge good">Skonto ${fmt.eur2(p.discount_taken_eur)}</span>` : ''}${p.days_late ? ` · <span class="badge serious">${p.days_late} d late</span>` : ''}</dd>`).join('')}
      </dl></div>
    <div class="card"><div class="card-head"><div><h3>Analyst notes</h3><p>Saved to the database for root-cause evidence in workshops</p></div></div>
      <form id="noteForm" class="stack" style="gap:8px">
        <div class="row"><select id="noteTag"><option>Evidence</option><option>Root cause</option><option>Follow-up</option><option>Question</option></select>
          <span class="spacer"></span><button class="btn primary" type="submit">${icon('plus')}Add note</button></div>
        <textarea id="noteText" placeholder="e.g. Invoice arrived 6 days before the PO existed. Ask Facilities how this supplier is ordered." maxlength="2000"></textarea>
      </form>
      <div id="notes" class="stack mt" style="gap:8px"></div></div>
  </div>`;
  applyIcons(panel);
  const renderNotes = (notes) => {
    panel.querySelector('#notes').innerHTML = notes.length ? notes.map(n => `<div class="note"><div style="flex:1">
      <div class="row"><span class="badge ${n.tag === 'Root cause' ? 'crit' : n.tag === 'Follow-up' ? 'warn' : n.tag === 'Question' ? 'info' : ''}">${esc(n.tag)}</span><span class="faint" style="font-size:12px">${fmt.dt(n.created_at)}</span></div>
      <p>${esc(n.note)}</p></div><button class="icon-btn" data-del="${n.id}" aria-label="Delete note" style="width:30px;height:30px">${icon('trash')}</button></div>`).join('')
      : '<div class="faint" style="font-size:13px">No notes yet.</div>';
  };
  let notes = d.notes;
  renderNotes(notes);
  panel.querySelector('#noteForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = panel.querySelector('#noteText').value.trim();
    if (!text) return;
    try {
      const n = await api(`/api/cases/${c.id}/notes`, { method: 'POST', body: { tag: panel.querySelector('#noteTag').value, note: text } });
      notes = [n, ...notes]; renderNotes(notes);
      panel.querySelector('#noteText').value = '';
      toast('Note saved');
    } catch (err) { toast(err.message, true); }
  });
  panel.querySelector('#notes').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-del]'); if (!b) return;
    await api(`/api/notes/${b.dataset.del}`, { method: 'DELETE' });
    notes = notes.filter(n => n.id !== +b.dataset.del); renderNotes(notes);
    toast('Note deleted');
  });
}
