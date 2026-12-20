// Core utilities: API client, formatting, icons, tooltip, toast, drawer, modal
export const state = { filters: { dept: '', cat: '', start: '', end: '' }, meta: null };

// ---------------------------------------------------------------- API
export function qs(extra = {}) {
  const p = new URLSearchParams();
  const f = { ...state.filters, ...extra };
  for (const [k, v] of Object.entries(f)) if (v !== '' && v != null) p.set(k, v);
  const s = p.toString();
  return s ? `?${s}` : '';
}

export async function api(path, opts = {}) {
  const res = await fetch(path, {
    ...opts,
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
    body: opts.body && typeof opts.body !== 'string' ? JSON.stringify(opts.body) : opts.body,
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    let msg = data?.detail;
    if (Array.isArray(msg)) msg = msg.map(d => `${d.loc?.slice(-1)[0]}: ${d.msg}`).join('; ');
    throw new Error(msg || `Request failed (${res.status})`);
  }
  return data;
}

// ---------------------------------------------------------------- formatting
const nf = (o) => new Intl.NumberFormat('en-GB', o);
export const fmt = {
  int: (v) => v == null ? '–' : nf({ maximumFractionDigits: 0 }).format(v),
  dec: (v, d = 1) => v == null ? '–' : nf({ minimumFractionDigits: d, maximumFractionDigits: d }).format(v),
  pct: (v, d = 1) => v == null ? '–' : `${nf({ minimumFractionDigits: d, maximumFractionDigits: d }).format(v)}%`,
  eur: (v) => v == null ? '–' : `€${nf({ maximumFractionDigits: 0 }).format(v)}`,
  eur2: (v) => v == null ? '–' : `€${nf({ minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v)}`,
  eurK: (v) => {
    if (v == null) return '–';
    const a = Math.abs(v);
    if (a >= 1e6) return `€${nf({ maximumFractionDigits: 2 }).format(v / 1e6)}M`;
    if (a >= 1e3) return `€${nf({ maximumFractionDigits: a >= 1e5 ? 0 : 1 }).format(v / 1e3)}k`;
    return `€${nf({ maximumFractionDigits: 0 }).format(v)}`;
  },
  days: (v, d = 1) => v == null ? '–' : `${fmt.dec(v, d)} d`,
  hours: (h) => {
    if (h == null) return '–';
    if (h < 1) return `${Math.round(h * 60)} min`;
    if (h < 48) return `${fmt.dec(h, 1)} h`;
    return `${fmt.dec(h / 24, 1)} d`;
  },
  date: (s) => s ? new Date(s.replace(' ', 'T')).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '–',
  dt: (s) => s ? new Date(s.replace(' ', 'T')).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '–',
  month: (m) => { const [y, mo] = m.split('-'); return new Date(+y, +mo - 1, 1).toLocaleDateString('en-GB', { month: 'short' }); },
  monthY: (m) => { const [y, mo] = m.split('-'); return new Date(+y, +mo - 1, 1).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }); },
};

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
export const SERIES = ['--s1', '--s2', '--s3', '--s4', '--s5', '--s6', '--s7', '--s8'];
export const seriesColor = (i) => css(SERIES[i % 8]);
export function seq(t) {   // sequential ramp, t in [0,1]
  const steps = ['--seq-1', '--seq-2', '--seq-3', '--seq-4', '--seq-5', '--seq-6', '--seq-7', '--seq-8'];
  return css(steps[Math.max(0, Math.min(7, Math.round(t * 7)))]);
}
export const seqInk = (t) => (Math.round(t * 7) >= 4 ? '#fff' : css('--ink'));

// ---------------------------------------------------------------- icons
const P = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  flow: '<rect x="3" y="3" width="6" height="5" rx="1.5"/><rect x="15" y="9.5" width="6" height="5" rx="1.5"/><rect x="3" y="16" width="6" height="5" rx="1.5"/><path d="M9 5.5h3a2 2 0 0 1 2 2V12h1M9 18.5h3a2 2 0 0 0 2-2V12"/>',
  branch: '<circle cx="6" cy="5" r="2"/><circle cx="6" cy="19" r="2"/><circle cx="18" cy="8" r="2"/><path d="M6 7v10M18 10c0 4-6 3-11.5 7"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
  euro: '<path d="M17 6.5A7 7 0 1 0 17 17.5M4 10h9M4 14h9"/>',
  truck: '<path d="M3 6h11v10H3zM14 10h4l3 3v3h-7"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  sliders: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
  kanban: '<rect x="3" y="4" width="5" height="16" rx="1.5"/><rect x="10" y="4" width="5" height="10" rx="1.5"/><rect x="17" y="4" width="4" height="13" rx="1.5"/>',
  db: '<ellipse cx="12" cy="5.5" rx="8" ry="3"/><path d="M4 5.5v13c0 1.7 3.6 3 8 3s8-1.3 8-3v-13M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
  doc: '<path d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5M9 13h7M9 17h7"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  alert: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.01"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.01"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  play: '<path d="M7 5l12 7-12 7z"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  save: '<path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/>',
  bolt: '<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>',
  target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".5"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
  external: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  table: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 4v16"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  command: '<path d="M9 6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3z"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8M9 17h6"/>',
};
const iconCache = {};
export function iconUrl(name) {
  if (!iconCache[name]) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="black" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${P[name] || ''}</svg>`;
    iconCache[name] = `url('data:image/svg+xml;utf8,${encodeURIComponent(svg)}')`;   // single quotes: safe inside style="…"
  }
  return iconCache[name];
}
export function applyIcons(root = document) {
  $$('i[data-icon]', root).forEach(el => el.style.setProperty('--ic', iconUrl(el.dataset.icon)));
}
export const icon = (n) => `<i data-icon="${n}" style="--ic:${iconUrl(n)}"></i>`;

// ---------------------------------------------------------------- tooltip
const tt = () => document.getElementById('tooltip');
export function showTip(html, ev) {
  const el = tt();
  el.innerHTML = html;
  el.classList.add('show');
  moveTip(ev);
}
export function moveTip(ev) {
  const el = tt();
  const pad = 14, w = el.offsetWidth, h = el.offsetHeight;
  let x = ev.clientX + pad, y = ev.clientY + pad;
  if (x + w > innerWidth - 8) x = ev.clientX - w - pad;
  if (y + h > innerHeight - 8) y = ev.clientY - h - pad;
  el.style.left = `${Math.max(8, x)}px`;
  el.style.top = `${Math.max(8, y)}px`;
}
export const hideTip = () => tt().classList.remove('show');
export function tipRows(title, rows) {
  return `<div class="tt-title">${esc(title)}</div>` + rows.map(([label, val, color]) =>
    `<div class="tt-row"><span>${color ? `<i class="sw" style="background:${color}"></i>` : ''}${esc(label)}</span><b>${esc(val)}</b></div>`).join('');
}
/** Attach tooltips to elements with data-tip (html in dataset). */
export function bindTips(root) {
  root.addEventListener('mousemove', (e) => {
    const t = e.target.closest('[data-tip]');
    if (!t || !root.contains(t)) return hideTip();
    showTip(t.dataset.tip, e);
  });
  root.addEventListener('mouseleave', hideTip);
}

// ---------------------------------------------------------------- toast
export function toast(msg, err = false) {
  const el = document.createElement('div');
  el.className = `toast${err ? ' err' : ''}`;
  el.setAttribute('role', err ? 'alert' : 'status');
  el.innerHTML = `<span class="toast-ic">${icon(err ? 'alert' : /unlocked|complete/i.test(msg) ? 'sparkle' : 'check')}</span><span>${esc(msg)}</span><i class="toast-bar"></i>`;
  document.getElementById('toasts').appendChild(el);
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 300); }, 3600);
}

// ---------------------------------------------------------------- drawer & modal
function overlay(id) {
  const root = document.getElementById(id);
  const panel = root.querySelector('section');
  const close = () => { root.classList.remove('open'); root.setAttribute('aria-hidden', 'true'); root.onclose?.(); };
  root.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) close(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && root.classList.contains('open')) close(); });
  return {
    open(html, onclose) {
      panel.innerHTML = html;
      applyIcons(panel);
      root.onclose = onclose;
      root.classList.add('open');
      root.setAttribute('aria-hidden', 'false');
      panel.scrollTop = 0;
      return panel;
    },
    close, panel,
  };
}
export let drawer, modal;
export function initOverlays() { drawer = overlay('drawer'); modal = overlay('modal'); }

// ---------------------------------------------------------------- misc
export function debounce(fn, ms = 200) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
export function downloadCsv(filename, columns, rows) {
  const q = (v) => { const s = v == null ? '' : String(v); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const text = '\ufeff' + [columns.map(q).join(';'), ...rows.map(r => r.map(q).join(';'))].join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export const loading = (h = 320) => `<div class="skeleton" style="height:${h}px"></div>`;

/** Simple sortable table renderer. cols: [{key,label,r?,fmt?,html?}] */
export function table(cols, data, { onRow, sortKey, sortDesc = true, rowAttr } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'table-wrap';
  let key = sortKey, desc = sortDesc;
  const render = () => {
    const sorted = key ? [...data].sort((a, b) => {
      const x = a[key], y = b[key];
      const r = typeof x === 'number' && typeof y === 'number' ? x - y : String(x ?? '').localeCompare(String(y ?? ''));
      return desc ? -r : r;
    }) : data;
    wrap.innerHTML = `<table class="tbl"><thead><tr>${cols.map(c =>
      `<th class="${c.r ? 'r' : ''} ${c.nosort ? '' : 'sortable'}" data-k="${c.key}">${esc(c.label)}${key === c.key ? `<span class="arrow">${desc ? '↓' : '↑'}</span>` : ''}</th>`).join('')}
      </tr></thead><tbody>${sorted.map((row, i) => `<tr class="${onRow ? 'clickable' : ''}" data-i="${data.indexOf(row)}" ${rowAttr ? rowAttr(row) : ''}>${cols.map(c =>
      `<td class="${c.r ? 'r' : ''}">${c.html ? c.html(row) : esc(c.fmt ? c.fmt(row[c.key], row) : row[c.key])}</td>`).join('')}</tr>`).join('')}
      ${sorted.length ? '' : `<tr><td colspan="${cols.length}" class="empty">No data for the current filter</td></tr>`}</tbody></table>`;
    applyIcons(wrap);
  };
  wrap.addEventListener('click', (e) => {
    const th = e.target.closest('th.sortable');
    if (th) { const k = th.dataset.k; desc = key === k ? !desc : true; key = k; render(); return; }
    const tr = e.target.closest('tr[data-i]');
    if (tr && onRow) onRow(data[+tr.dataset.i]);
  });
  render();
  return wrap;
}

export function inlineBar(value, max, label, color = 'var(--s1)') {
  const w = max ? Math.max(1.5, (100 * value) / max) : 0;
  return `<div class="inline-bar"><div class="track"><div class="fill" style="width:${w}%;background:${color}"></div></div><span class="v">${esc(label)}</span></div>`;
}

export function statusBadge(level, text) {
  const ic = { good: 'check', warn: 'alert', serious: 'alert', crit: 'alert', info: 'info' }[level];
  return `<span class="badge ${level}">${icon(ic)}${esc(text)}</span>`;
}
