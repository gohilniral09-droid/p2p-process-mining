// App shell: router, global filters, theme
import { state, api, $, $$, applyIcons, initOverlays, debounce, fmt, esc, toast, hideTip } from './core.js';
import * as analyse from './pages/analyse.js';
import * as cases from './pages/cases.js';
import * as improve from './pages/improve.js';
import * as tools from './pages/tools.js';

const PAGES = {
  overview: { title: 'Executive overview', sub: 'Procure-to-Pay health, FY 2025: where value leaks and why', filters: true, render: analyse.overview },
  process: { title: 'Process map', sub: 'Discovered from the event log: every activity, every path, every wait', filters: true, render: analyse.processMap },
  variants: { title: 'Process variants', sub: 'How many ways does one purchase actually run?', filters: true, render: analyse.variants },
  bottlenecks: { title: 'Bottlenecks', sub: 'Where cases wait, and who they wait for', filters: true, render: analyse.bottlenecks },
  compliance: { title: 'Compliance & invoice quality', sub: 'Maverick buying, 3-way-match exceptions and duplicate payments', filters: true, render: analyse.compliance },
  payments: { title: 'Payments & cash', sub: 'Payment punctuality, early-payment discounts (Skonto) and invoice channels', filters: true, render: analyse.payments },
  suppliers: { title: 'Suppliers', sub: 'Spend, delivery reliability and invoice quality per supplier', filters: true, render: analyse.suppliers },
  cases: { title: 'Case explorer', sub: 'Drill into individual purchases: full timeline, documents and analyst notes', filters: true, render: cases.page },
  simulator: { title: 'What-if simulator', sub: 'TO-BE business case: model the improvement levers on real 2025 data', filters: false, render: improve.simulator },
  backlog: { title: 'Improvement backlog', sub: 'Prioritised initiatives with owner, KPI, impact and a full audit trail', filters: false, render: improve.backlog },
  sql: { title: 'SQL Lab', sub: 'The SQL behind every insight: run read-only queries against the P2P database', filters: false, render: tools.sqlLab },
  docs: { title: 'BA deliverables', sub: 'BRD, BPMN AS-IS / TO-BE, user stories, UAT and the findings report', filters: false, render: tools.docs },
};

let current = null;
let renderSeq = 0;

async function route() {
  const [name, ...rest] = (location.hash.replace(/^#\/?/, '') || 'overview').split('/');
  const page = PAGES[name] || PAGES.overview;
  const key = PAGES[name] ? name : 'overview';
  current = key;
  hideTip();
  $$('#nav a').forEach(a => a.classList.toggle('active', a.dataset.page === key));
  $('#pageTitle').textContent = page.title;
  $('#pageSub').textContent = page.sub;
  $('#filters').classList.toggle('hidden', !page.filters);
  document.title = `${page.title} · P2P Lens`;
  $('#sidebar').classList.remove('open');
  await renderCurrent(rest);
}

async function renderCurrent(args = []) {
  const view = $('#view');
  const my = ++renderSeq;
  view.classList.remove('fade-in'); void view.offsetWidth; view.classList.add('fade-in');
  try {
    await PAGES[current].render(view, { args, isCurrent: () => my === renderSeq });
    applyIcons(view);
  } catch (e) {
    console.error(e);
    if (my === renderSeq) view.innerHTML = `<div class="card"><div class="empty">Could not load this page: ${esc(e.message)}</div></div>`;
  }
}

function initFilters(meta) {
  const dept = $('#fDept'), cat = $('#fCat'), s = $('#fStart'), e = $('#fEnd');
  dept.insertAdjacentHTML('beforeend', meta.departments.map(d => `<option value="${d.id}">${esc(d.name)}</option>`).join(''));
  cat.insertAdjacentHTML('beforeend', meta.categories.map(c => `<option>${esc(c)}</option>`).join(''));
  const opts = meta.months.map(m => `<option value="${m}">${fmt.monthY(m)}</option>`).join('');
  s.innerHTML = opts; e.innerHTML = opts;
  s.value = meta.months[0]; e.value = meta.months[meta.months.length - 1];
  const apply = () => {
    state.filters = {
      dept: dept.value, cat: cat.value,
      start: s.value === meta.months[0] ? '' : s.value,
      end: e.value === meta.months[meta.months.length - 1] ? '' : e.value,
    };
    if (s.value > e.value) { toast('“From” month must be before “To” month', true); return; }
    if (PAGES[current]?.filters) renderCurrent();
  };
  [dept, cat, s, e].forEach(x => x.addEventListener('change', apply));
  $('#fReset').addEventListener('click', () => {
    dept.value = ''; cat.value = ''; s.value = meta.months[0]; e.value = meta.months[meta.months.length - 1]; apply();
  });
}

function initTheme() {
  const btn = $('#themeBtn');
  const sync = () => {
    const dark = document.documentElement.dataset.theme === 'dark';
    btn.innerHTML = `<i data-icon="${dark ? 'sun' : 'moon'}"></i>`;
    applyIcons(btn);
  };
  if (!document.documentElement.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches) document.documentElement.dataset.theme = 'dark';
  btn.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    localStorage.setItem('p2p-theme', next);
    sync();
    renderCurrent();             // charts read colours from CSS variables
  });
  sync();
}

async function boot() {
  initOverlays();
  applyIcons();
  initTheme();
  $('#menuBtn').addEventListener('click', () => $('#sidebar').classList.toggle('open'));
  try {
    state.meta = await api('/api/meta');
    $('#company').innerHTML = `${esc(state.meta.company)}<small>${esc(state.meta.company_note)}</small>`;
    initFilters(state.meta);
  } catch (e) {
    $('#view').innerHTML = `<div class="card"><div class="empty">API not reachable: ${esc(e.message)}</div></div>`;
    return;
  }
  addEventListener('hashchange', route);
  let lastW = innerWidth;
  addEventListener('resize', debounce(() => { if (Math.abs(innerWidth - lastW) > 40) { lastW = innerWidth; renderCurrent(); } }, 250));
  route();
}

boot();
