// App shell: router, global filters, theme
import { state, api, $, $$, applyIcons, initOverlays, debounce, fmt, esc, toast, hideTip } from './core.js';
import * as analyse from './pages/analyse.js';
import * as cases from './pages/cases.js';
import * as improve from './pages/improve.js';
import * as tools from './pages/tools.js';
import { initFx, watch, initPalette, initProgress, markVisited, resetProgress, intro, SHOT } from './fx.js';

const PAGES = {
  overview: { title: 'Executive overview', icon: 'grid', sub: 'FY 2025 at a glance: how healthy is Procure-to-Pay, and where does value leak?', filters: true, render: analyse.overview,
    teaser: 'Start with the big picture: €299k a year at stake.' },
  process: { title: 'Process map', icon: 'flow', sub: 'Discovered from the event log, not drawn by hand: every step, every path, every wait', filters: true, render: analyse.processMap,
    teaser: 'Watch 3,400 purchases flow through 15 steps, and spot the detours.' },
  variants: { title: 'Process variants', icon: 'branch', sub: 'One process on paper. How many ways does a purchase really run?', filters: true, render: analyse.variants,
    teaser: 'Compare the designed path with the ones people actually take.' },
  bottlenecks: { title: 'Bottlenecks', icon: 'clock', sub: 'Where purchases sit and wait, and who they are waiting for', filters: true, render: analyse.bottlenecks,
    teaser: 'Find the approval queues that add days, not control.' },
  compliance: { title: 'Compliance & invoice quality', icon: 'shield', sub: 'Buying without a PO, blocked invoices and money paid twice', filters: true, render: analyse.compliance,
    teaser: 'Uncover maverick buying and duplicate payments.' },
  payments: { title: 'Payments & cash', icon: 'euro', sub: 'Paid on time? Discounts captured? Which invoice channels cost the most?', filters: true, render: analyse.payments,
    teaser: 'See how much Skonto slipped through the cracks.' },
  suppliers: { title: 'Suppliers', icon: 'truck', sub: 'Who delivers on time, who invoices cleanly, and where the spend goes', filters: true, render: analyse.suppliers,
    teaser: 'Rank suppliers by reliability and invoice quality.' },
  cases: { title: 'Case explorer', icon: 'search', sub: 'Open any purchase and replay its full story: timeline, documents and analyst notes', filters: true, render: cases.page,
    teaser: 'Replay a single purchase from request to payment.' },
  simulator: { title: 'What-if simulator', icon: 'sliders', sub: 'Pull the TO-BE levers and watch the business case update on real 2025 data', filters: false, render: improve.simulator,
    teaser: 'Move the sliders and build the business case yourself.' },
  backlog: { title: 'Improvement backlog', icon: 'kanban', sub: 'From insight to action: prioritised initiatives with owner, KPI, impact and audit trail', filters: false, render: improve.backlog,
    teaser: 'Turn findings into a prioritised delivery plan.' },
  sql: { title: 'SQL Lab', icon: 'db', sub: 'No black boxes: run the exact read-only SQL behind every insight', filters: false, render: tools.sqlLab,
    teaser: 'Check the numbers yourself with live SQL.' },
  docs: { title: 'BA deliverables', icon: 'doc', sub: 'The paperwork behind the project: BRD, BPMN, user stories, UAT and findings', filters: false, render: tools.docs,
    teaser: 'Read the BRD, BPMN models, user stories and UAT.' },
};
const ORDER = Object.keys(PAGES);
const TITLES = Object.fromEntries(ORDER.map(k => [k, PAGES[k].title]));

let current = null;
let renderSeq = 0;

async function route() {
  const [name, ...rest] = (location.hash.replace(/^#\/?/, '') || 'overview').split('/');
  const page = PAGES[name] || PAGES.overview;
  const key = PAGES[name] ? name : 'overview';
  current = key;
  hideTip();
  $$('#nav a').forEach(a => a.classList.toggle('active', a.dataset.page === key));
  const head = $('.page-head');
  head.classList.remove('swap'); void head.offsetWidth; head.classList.add('swap');
  $('#pageTitle').textContent = page.title;
  $('#pageSub').textContent = page.sub;
  renderStory(key);
  markVisited(key, TITLES);
  if (!rest.length) scrollTo({ top: 0, behavior: 'instant' in document.documentElement.style ? 'instant' : 'auto' });
  $('#filters').classList.toggle('hidden', !page.filters);
  document.title = `${page.title} · P2P Lens`;
  $('#sidebar').classList.remove('open');
  await renderCurrent(rest);
}

async function renderCurrent(args = [], attempt = 0) {
  const view = $('#view');
  const my = ++renderSeq;
  view.classList.remove('fade-in'); void view.offsetWidth; view.classList.add('fade-in');
  try {
    await PAGES[current].render(view, { args, isCurrent: () => my === renderSeq });
    applyIcons(view);
  } catch (e) {
    console.error(e);
    if (my !== renderSeq) return;
    // the free hosting tier sleeps when idle: retry quietly once before showing an error
    if (attempt < 2) { setTimeout(() => { if (my === renderSeq) renderCurrent(args, attempt + 1); }, 1500 * (attempt + 1)); return; }
    view.innerHTML = `<div class="card error-card"><div class="error-ic">${'<i data-icon="alert"></i>'}</div>
      <h3>The server is waking up</h3>
      <p>This demo runs on a free server that naps when nobody is around. It usually needs about 30 seconds to wake up.</p>
      <button class="btn primary" id="retryBtn"><i data-icon="history"></i>Try again</button>
      <p class="faint" style="font-size:12px;margin-top:10px">Technical detail: ${esc(e.message)}</p></div>`;
    applyIcons(view);
    $('#retryBtn').addEventListener('click', () => renderCurrent(args));
  }
}

function renderStory(key) {
  const i = ORDER.indexOf(key);
  const prev = ORDER[i - 1], next = ORDER[i + 1] || ORDER[0];
  const nextLabel = ORDER[i + 1] ? 'Next up' : 'Back to the start';
  $('#story').innerHTML = `
    ${prev ? `<a class="story-card prev" href="#/${prev}"><small>Previous</small><b><i data-icon="${PAGES[prev].icon}"></i>${PAGES[prev].title}</b></a>` : '<span></span>'}
    <a class="story-card next" href="#/${next}"><small>${nextLabel} · ${i + 1} of ${ORDER.length}</small>
      <b><i data-icon="${PAGES[next].icon}"></i>${PAGES[next].title}<i data-icon="arrow" class="go"></i></b><span>${PAGES[next].teaser}</span></a>`;
  applyIcons($('#story'));
}

function paletteItems(q) {
  const items = ORDER.map((k, i) => ({ group: 'Views', title: PAGES[k].title, sub: PAGES[k].teaser, icon: PAGES[k].icon, hint: String(i + 1 <= 9 ? i + 1 : ''), run: () => { location.hash = '#/' + k; } }));
  const caseId = q.match(/^c-?(\d{1,6})$/i);
  if (caseId) items.unshift({ group: 'Case', always: true, title: `Open case C-${caseId[1].padStart(6, '0')}`, sub: 'Full timeline, documents and notes', icon: 'search', run: () => { location.hash = `#/cases/C-${caseId[1].padStart(6, '0')}`; } });
  const dark = document.documentElement.dataset.theme === 'dark';
  items.push(
    { group: 'Actions', title: dark ? 'Switch to light mode' : 'Switch to dark mode', sub: 'Theme', icon: dark ? 'sun' : 'moon', run: () => $('#themeBtn').click() },
    { group: 'Actions', title: 'Reset all filters', sub: 'Department, category and period', icon: 'history', run: () => $('#fReset').click() },
    { group: 'Actions', title: 'Download the event log (CSV)', sub: 'For Celonis, Disco, ProM or PM4Py', icon: 'download', run: () => { location.href = '/api/event-log.csv'; } },
    { group: 'Actions', title: 'Replay the welcome intro', sub: 'The 10-second story', icon: 'play', run: () => showIntro(true) },
    { group: 'Actions', title: 'Restart the exploration tour', sub: 'Reset your progress', icon: 'trophy', run: () => { resetProgress(); markVisited(current, TITLES); } },
    { group: 'Links', title: 'API documentation', sub: 'Interactive OpenAPI docs', icon: 'external', run: () => open('/docs', '_blank') },
    { group: 'Links', title: 'Source code on GitHub', sub: 'gohilniral09-droid/p2p-process-mining', icon: 'external', run: () => open('https://github.com/gohilniral09-droid/p2p-process-mining', '_blank') },
  );
  return items;
}

let overviewCache = null;
async function showIntro(force = false) {
  try {
    overviewCache ??= await api('/api/overview');
    const k = overviewCache.kpis;
    intro({ cases: fmt.int(k.cases), events: fmt.int(state.meta.counts?.events ?? 0), atStake: fmt.eurK(overviewCache.opportunity.total), force });
  } catch { /* intro is optional */ }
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
  initFx();
  watch($('#view'));
  initProgress(ORDER);
  const palette = initPalette(paletteItems);
  $('#cmdkBtn').addEventListener('click', palette.open);
  addEventListener('keydown', (e) => {          // 1-9: jump to a view (when not typing)
    if (e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) || document.querySelector('.cmdk.open, .modal.open, .drawer.open, .intro')) return;
    const n = +e.key; if (n >= 1 && n <= 9) location.hash = '#/' + ORDER[n - 1];
  });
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
  showIntro();
}

boot();
