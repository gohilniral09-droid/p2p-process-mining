// Motion & delight layer: entrance animations, count-ups, chart drawing, flowing process map,
// spotlight cards, ripples, confetti, command palette, exploration progress and the welcome intro.
// Everything here is progressive enhancement: pages work the same without it, and
// prefers-reduced-motion (or ?shot=1 for screenshots) switches the motion off.
import { $, $$, esc, icon, applyIcons, toast } from './core.js';

const params = new URLSearchParams(location.search);
export const SHOT = params.has('shot');
const RM = () => SHOT || matchMedia('(prefers-reduced-motion: reduce)').matches;
if (SHOT) document.documentElement.classList.add('no-fx');

// ------------------------------------------------------------------ count-up numbers
const NUM_SEL = '.kpi .value, .hero-figure, .hero-chip strong, .big-result .value, .stat-num, .intro-stat b';
const lastVal = new Map();               // remembers the previous value so updates tween from there

function firstNumberNode(el) {
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => n.parentElement.closest('small') ? NodeFilter.FILTER_REJECT
      : /\d/.test(n.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP });
  return w.nextNode();
}

export function countUp(el, dur = 1100) {
  const node = firstNumberNode(el);
  if (!node) return;
  const m = node.nodeValue.match(/^(.*?)(-?\d[\d,]*(?:\.\d+)?)(.*)$/s);
  if (!m) return;
  const [, pre, raw, post] = m;
  const target = parseFloat(raw.replace(/,/g, ''));
  const dec = (raw.split('.')[1] || '').length;
  const grouping = raw.includes(',') || target >= 10000;
  const key = (el.closest('.card, .hero-chip, .big-result > div, .intro-stat')?.querySelector('.label, span')?.textContent || '') + el.className;
  const from = lastVal.has(key) ? lastVal.get(key) : 0;
  lastVal.set(key, target);
  if (RM() || from === target) return;
  const f = (v) => pre + v.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: grouping }) + post;
  const t0 = performance.now();
  const ease = (t) => 1 - Math.pow(1 - t, 4);
  const tick = (now) => {
    const t = Math.min(1, (now - t0) / dur);
    node.nodeValue = f(from + (target - from) * ease(t));
    if (t < 1 && node.isConnected) requestAnimationFrame(tick); else node.nodeValue = pre + raw + post;
  };
  requestAnimationFrame(tick);
}

// ------------------------------------------------------------------ enhance freshly rendered DOM
const ENTER_SEL = '.card, .hero, .kcol, .callout';
let batch = new Set();
let scheduled = false;

function flush() {
  scheduled = false;
  const roots = [...batch]; batch = new Set();
  let i = 0;
  for (const root of roots) {
    if (!root.isConnected) continue;
    // staggered entrance
    const cards = root.matches?.(ENTER_SEL) ? [root] : [];
    cards.push(...root.querySelectorAll?.(ENTER_SEL) || []);
    for (const c of cards) {
      if (c.dataset.fxIn) continue;
      c.dataset.fxIn = '1';
      c.style.setProperty('--i', Math.min(i++, 14));
      c.classList.add('fx-in');
    }
    // numbers
    const nums = root.matches?.(NUM_SEL) ? [root] : [...(root.querySelectorAll?.(NUM_SEL) || [])];
    nums.forEach(n => countUp(n));
    // charts: lines draw themselves, bars grow, cells pop
    root.querySelectorAll?.('.chart svg > path[fill="none"], .pm-edge path.vis').forEach(p => {
      p.setAttribute('pathLength', '1');
      p.classList.add('fx-draw');
    });
    root.querySelectorAll?.('.pm-canvas svg').forEach(flowify);
    root.querySelectorAll?.('.chart svg').forEach(svg => svg.querySelectorAll('g.col').forEach((g, k) => g.style.setProperty('--d', k * 35)));
    root.querySelectorAll?.('.heat').forEach(h => h.querySelectorAll('.cell').forEach((c, k) => c.style.setProperty('--hd', Math.min(k * 18, 700))));
  }
}

function flowify(svg) {
  if (svg.dataset.flow || RM()) return;
  svg.dataset.flow = '1';
  svg.querySelectorAll('.pm-edge path.vis').forEach((p, k) => {
    const w = parseFloat(p.getAttribute('stroke-width')) || 2;
    const f = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    f.setAttribute('d', p.getAttribute('d'));
    f.setAttribute('class', 'flow');
    f.setAttribute('stroke-width', Math.max(1.4, Math.min(3.2, w * 0.42)));
    f.style.animationDuration = `${(1.6 + (k % 5) * 0.25).toFixed(2)}s`;
    f.style.animationDelay = `${(0.9 + (k % 7) * 0.05).toFixed(2)}s`;
    p.after(f);
  });
}

export function watch(view) {
  new MutationObserver((muts) => {
    for (const m of muts) for (const n of m.addedNodes) if (n.nodeType === 1) batch.add(n);
    if (!scheduled) { scheduled = true; requestAnimationFrame(flush); }
  }).observe(view, { childList: true, subtree: true });
}

// ------------------------------------------------------------------ spotlight + ripple
function initPointerFx() {
  document.addEventListener('pointermove', (e) => {
    const c = e.target.closest?.('.card, .hero, .intro-card');
    if (!c) return;
    const r = c.getBoundingClientRect();
    c.style.setProperty('--mx', `${e.clientX - r.left}px`);
    c.style.setProperty('--my', `${e.clientY - r.top}px`);
  }, { passive: true });
  document.addEventListener('pointerdown', (e) => {
    const b = e.target.closest?.('.btn, .chip, .seg-ctl button, .icon-btn, .cmdk-trigger');
    if (!b || RM()) return;
    const r = b.getBoundingClientRect(), s = Math.max(r.width, r.height) * 2;
    const rip = document.createElement('span');
    rip.className = 'ripple';
    rip.style.cssText = `width:${s}px;height:${s}px;left:${e.clientX - r.left - s / 2}px;top:${e.clientY - r.top - s / 2}px`;
    b.appendChild(rip);
    setTimeout(() => rip.remove(), 600);
  });
}

// ------------------------------------------------------------------ scroll progress
function initScrollBar() {
  const bar = document.createElement('div');
  bar.className = 'scroll-progress';
  document.body.appendChild(bar);
  const upd = () => {
    const h = document.documentElement.scrollHeight - innerHeight;
    bar.style.transform = `scaleX(${h > 0 ? Math.min(1, scrollY / h) : 0})`;
  };
  addEventListener('scroll', upd, { passive: true });
  addEventListener('hashchange', () => setTimeout(upd, 50));
}

// ------------------------------------------------------------------ confetti
export function confetti({ count = 150, origin } = {}) {
  if (RM()) return;
  const cv = document.createElement('canvas');
  cv.className = 'confetti';
  const dpr = devicePixelRatio || 1;
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
  document.body.appendChild(cv);
  const ctx = cv.getContext('2d'); ctx.scale(dpr, dpr);
  const cols = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#6a4ce2', '#9dc8f7'];
  const ox = origin?.x ?? innerWidth / 2, oy = origin?.y ?? innerHeight * 0.35;
  const ps = Array.from({ length: count }, () => {
    const a = Math.random() * Math.PI * 2, v = 4 + Math.random() * 9;
    return { x: ox, y: oy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 6, r: Math.random() * Math.PI, vr: (Math.random() - .5) * .3,
      w: 6 + Math.random() * 6, h: 3 + Math.random() * 4, c: cols[(Math.random() * cols.length) | 0] };
  });
  const t0 = performance.now();
  const step = (now) => {
    const t = (now - t0) / 1000;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    ctx.globalAlpha = Math.max(0, 1 - Math.max(0, t - 1.6) / 0.8);
    for (const p of ps) {
      p.vy += 0.32; p.vx *= 0.985; p.vy *= 0.985; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r * 2))); ctx.restore();
    }
    if (t < 2.4) requestAnimationFrame(step); else cv.remove();
  };
  requestAnimationFrame(step);
}

// ------------------------------------------------------------------ exploration progress
const VISIT_KEY = 'p2p-visited';
let pageOrder = [];
const visited = new Set(JSON.parse(localStorage.getItem(VISIT_KEY) || '[]'));

function renderProgress() {
  const box = $('#explore');
  if (!box) return;
  const n = pageOrder.filter(p => visited.has(p)).length, total = pageOrder.length;
  const pct = total ? n / total : 0;
  const done = n === total;
  box.innerHTML = `
    <div class="explore-top"><span>${done ? 'Analyst tour complete' : 'Your exploration'}</span><b>${n}/${total}</b></div>
    <div class="explore-bar"><i style="width:${(pct * 100).toFixed(1)}%"></i></div>
    <small>${done ? 'You have seen every angle of the process.' : `${total - n} view${total - n === 1 ? '' : 's'} left to complete the tour`}</small>`;
  box.classList.toggle('done', done);
  $$('#nav a').forEach(a => a.classList.toggle('seen', visited.has(a.dataset.page)));
}

export function markVisited(page, titles) {
  if (visited.has(page)) return renderProgress();
  visited.add(page);
  localStorage.setItem(VISIT_KEY, JSON.stringify([...visited]));
  renderProgress();
  if (SHOT || visited.size === 1) return;
  const n = pageOrder.filter(p => visited.has(p)).length;
  if (n === pageOrder.length) {
    setTimeout(() => { confetti({ count: 220 }); toast('Tour complete: you explored all 12 views of the process. Impressive.'); }, 500);
  } else {
    toast(`New view unlocked: ${titles[page]} · ${n} of ${pageOrder.length} explored`);
  }
}

export function initProgress(order) {
  pageOrder = order;
  renderProgress();
}

export function resetProgress() {
  visited.clear(); localStorage.removeItem(VISIT_KEY); renderProgress();
}

// ------------------------------------------------------------------ command palette
let cmdItems = () => [];
export function initPalette(getItems) {
  cmdItems = getItems;
  const el = document.createElement('div');
  el.className = 'cmdk'; el.id = 'cmdk'; el.setAttribute('aria-hidden', 'true');
  el.innerHTML = `<div class="cmdk-backdrop" data-close></div>
    <div class="cmdk-panel" role="dialog" aria-modal="true" aria-label="Command palette">
      <div class="cmdk-search">${icon('search')}<input id="cmdkInput" placeholder="Jump to a view, a case (e.g. C-001011) or an action…" autocomplete="off" spellcheck="false" aria-label="Search commands"><kbd>Esc</kbd></div>
      <div class="cmdk-list" id="cmdkList" role="listbox"></div>
      <div class="cmdk-foot"><span><kbd>↑</kbd><kbd>↓</kbd> navigate</span><span><kbd>↵</kbd> open</span><span><kbd>Ctrl</kbd><kbd>K</kbd> anywhere</span></div>
    </div>`;
  document.body.appendChild(el);
  applyIcons(el);
  const input = $('#cmdkInput'), list = $('#cmdkList');
  let sel = 0, shown = [];
  const draw = () => {
    const q = input.value.trim().toLowerCase();
    const items = cmdItems(q);
    shown = q ? items.filter(it => it.always || (it.title + ' ' + (it.sub || '') + ' ' + (it.group || '')).toLowerCase().includes(q)) : items.filter(it => !it.always);
    sel = Math.min(sel, Math.max(0, shown.length - 1));
    let lastGroup = '';
    list.innerHTML = shown.length ? shown.map((it, i) => {
      const head = it.group !== lastGroup ? `<div class="cmdk-group">${esc(it.group)}</div>` : '';
      lastGroup = it.group;
      return `${head}<button class="cmdk-item${i === sel ? ' sel' : ''}" data-i="${i}" role="option" aria-selected="${i === sel}">
        <span class="cmdk-ic">${icon(it.icon || 'arrow')}</span><span class="cmdk-t"><b>${esc(it.title)}</b>${it.sub ? `<small>${esc(it.sub)}</small>` : ''}</span>${it.hint ? `<kbd>${esc(it.hint)}</kbd>` : ''}</button>`;
    }).join('') : `<div class="cmdk-empty">No matches. Try “map”, “dark” or a case ID like C-001011.</div>`;
    applyIcons(list);
    list.querySelector('.sel')?.scrollIntoView({ block: 'nearest' });
  };
  const open = () => { el.classList.add('open'); el.setAttribute('aria-hidden', 'false'); input.value = ''; sel = 0; draw(); input.focus(); setTimeout(() => input.focus(), 60); };
  const close = () => { el.classList.remove('open'); el.setAttribute('aria-hidden', 'true'); };
  const run = (i) => { const it = shown[i]; if (!it) return; close(); it.run(); };
  input.addEventListener('input', () => { sel = 0; draw(); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); sel = (sel + 1) % Math.max(1, shown.length); draw(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); sel = (sel - 1 + shown.length) % Math.max(1, shown.length); draw(); }
    else if (e.key === 'Enter') { e.preventDefault(); run(sel); }
    else if (e.key === 'Escape') close();
  });
  list.addEventListener('click', (e) => { const b = e.target.closest('.cmdk-item'); if (b) run(+b.dataset.i); });
  list.addEventListener('mousemove', (e) => { const b = e.target.closest('.cmdk-item'); if (b && +b.dataset.i !== sel) { sel = +b.dataset.i; $$('.cmdk-item', list).forEach(x => x.classList.toggle('sel', +x.dataset.i === sel)); } });
  el.addEventListener('click', (e) => { if (e.target.matches('[data-close]')) close(); });
  addEventListener('keydown', (e) => {
    const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName);
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); el.classList.contains('open') ? close() : open(); }
    else if (e.key === '/' && !typing) { e.preventDefault(); open(); }
    else if (e.key === 'Escape' && el.classList.contains('open')) close();
  });
  return { open, close };
}

// ------------------------------------------------------------------ welcome intro
const INTRO_KEY = 'p2p-intro-seen';
export function intro({ cases, events, atStake, force = false }) {
  if (SHOT || (!force && localStorage.getItem(INTRO_KEY))) return;
  const el = document.createElement('div');
  el.className = 'intro';
  el.innerHTML = `
    <div class="intro-aurora"><i></i><i></i><i></i></div>
    <div class="intro-card" role="dialog" aria-modal="true" aria-labelledby="introTitle">
      <div class="intro-logo"><svg viewBox="0 0 32 32" width="44" height="44"><rect width="32" height="32" rx="9" fill="#257de0"/><circle cx="13" cy="13" r="6" fill="none" stroke="#fff" stroke-width="3"/><path d="M18 18l7 7" stroke="#fff" stroke-width="3" stroke-linecap="round"/></svg></div>
      <div class="intro-eyebrow">P2P Lens · a process-mining case study</div>
      <h1 id="introTitle"><span>Every purchase leaves a trail.</span><span class="grad">Let’s follow the money.</span></h1>
      <p>A full year of procurement at a fictional German manufacturer, rebuilt from its system records.
         See where orders get stuck, where cash leaks out, and what fixing it is worth.</p>
      <div class="intro-stats">
        <div class="intro-stat"><b>${cases}</b><span>purchases traced</span></div>
        <div class="intro-stat"><b>${events}</b><span>events analysed</span></div>
        <div class="intro-stat"><b>${atStake}</b><span>a year at stake</span></div>
      </div>
      <div class="intro-actions">
        <button class="btn primary big" data-go="#/overview">Start exploring ${icon('arrow')}</button>
        <button class="btn big ghost-light" data-go="#/process">Jump to the process map</button>
      </div>
      <div class="intro-hint">Tip: press <kbd>Ctrl</kbd> <kbd>K</kbd> anytime to jump anywhere · synthetic data, real methods</div>
    </div>`;
  document.body.appendChild(el);
  applyIcons(el);
  requestAnimationFrame(() => el.classList.add('show'));
  el.querySelectorAll('.intro-stat b').forEach(b => countUp(b, 1600));
  const close = (to) => {
    localStorage.setItem(INTRO_KEY, '1');
    el.classList.remove('show'); el.classList.add('hide');
    if (to && location.hash !== to) location.hash = to;
    setTimeout(() => el.remove(), 550);
  };
  el.addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (b) close(b.dataset.go); });
  addEventListener('keydown', function esc(e) { if (e.key === 'Escape') { close(); removeEventListener('keydown', esc); } });
  setTimeout(() => el.querySelector('.btn.primary')?.focus(), 400);
}

// ------------------------------------------------------------------ boot
export function initFx() {
  initPointerFx();
  initScrollBar();
}
