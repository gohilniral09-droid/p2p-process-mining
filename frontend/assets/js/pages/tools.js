// Tools: SQL Lab and BA deliverables viewer
import { api, fmt, esc, $, $$, icon, loading, toast, downloadCsv, applyIcons } from '../core.js';

// ====================================================================== SQL LAB
const lab = { sql: null, sel: null };

export async function sqlLab(view, { isCurrent }) {
  view.innerHTML = loading(500);
  const [lib, schema] = await Promise.all([api('/api/sql/library'), api('/api/sql/schema')]);
  if (!isCurrent()) return;
  lab.sel ??= lib[0].id;
  lab.sql ??= lib[0].sql;
  view.innerHTML = `
  <div class="sql-layout">
    <div class="stack">
      <div class="card flush"><div class="card-head"><div><h3>Analysis library</h3><p>The queries behind each insight</p></div></div>
        <div id="lib" style="margin-top:10px">${lib.map(q => `<div class="lib-item ${q.id === lab.sel ? 'sel' : ''}" data-id="${q.id}"><strong>${esc(q.title)}</strong><span>${esc(q.question)}</span></div>`).join('')}</div></div>
      <div class="card flush"><div class="card-head"><div><h3>Schema</h3><p>${schema.length} tables</p></div></div>
        <div style="margin-top:8px">${schema.map(t => `<details class="schema-t"><summary><span class="mono">${esc(t.table)}</span><span class="faint num">${fmt.int(t.rows)}</span></summary>
          <ul>${t.columns.map(c => `<li>${esc(c.name)} <span class="faint">${esc(c.type)}</span></li>`).join('')}</ul></details>`).join('')}</div></div>
    </div>
    <div class="stack">
      <div class="card">
        <div class="row" style="margin-bottom:10px"><div><h3 style="font-size:14.5px" id="qTitle"></h3><p class="muted" style="margin:2px 0 0;font-size:12.5px" id="qDesc"></p></div>
          <span class="spacer"></span><span class="faint" style="font-size:12px">Ctrl + Enter to run</span>
          <button class="btn primary" id="run">${icon('play')}Run query</button></div>
        <textarea class="editor" id="editor" spellcheck="false" aria-label="SQL editor">${esc(lab.sql)}</textarea>
        <p class="faint" style="font-size:12px;margin:8px 0 0">Read-only sandbox: SELECT / WITH only, 4 s time limit, 500 rows. Custom aggregates available: <span class="mono">MEDIAN(x)</span>, <span class="mono">P90(x)</span>.</p>
      </div>
      <div class="card flush"><div class="card-head"><div><h3>Result</h3><p id="meta">Run a query to see results</p></div><span class="spacer"></span><button class="btn" id="csv" disabled>${icon('download')}CSV</button></div>
        <div id="result" class="results" style="margin-top:12px"></div></div>
    </div>
  </div>`;
  applyIcons(view);
  const setInfo = () => { const q = lib.find(x => x.id === lab.sel); $('#qTitle').textContent = q ? q.title : 'Custom query'; $('#qDesc').textContent = q ? q.question : 'Your own SQL against the P2P database'; };
  setInfo();
  let last = null;
  const run = async () => {
    lab.sql = $('#editor').value;
    $('#result').innerHTML = loading(120); $('#meta').textContent = 'Running…';
    try {
      const r = await api('/api/sql/run', { method: 'POST', body: { sql: lab.sql } });
      last = r;
      $('#meta').textContent = `${fmt.int(r.row_count)} row${r.row_count === 1 ? '' : 's'}${r.truncated ? ' (truncated to 500)' : ''} · ${fmt.dec(r.ms, 1)} ms`;
      $('#result').innerHTML = `<table class="tbl"><thead><tr>${r.columns.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${r.rows.map(row =>
        `<tr>${row.map(v => `<td class="${typeof v === 'number' ? 'r' : ''}">${v == null ? '<span class="faint">NULL</span>' : esc(typeof v === 'number' && !Number.isInteger(v) ? fmt.dec(v, 2) : v)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
      $('#csv').disabled = false;
    } catch (e) {
      last = null; $('#csv').disabled = true;
      $('#meta').textContent = 'Error';
      $('#result').innerHTML = `<div style="padding:0 16px 16px"><div class="sql-error">${esc(e.message)}</div></div>`;
    }
  };
  $('#run').addEventListener('click', run);
  $('#editor').addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); run(); }
    if (e.key === 'Tab') { e.preventDefault(); const t = e.target, s = t.selectionStart; t.value = t.value.slice(0, s) + '  ' + t.value.slice(t.selectionEnd); t.selectionStart = t.selectionEnd = s + 2; }
  });
  $('#editor').addEventListener('input', () => { if (lab.sel) { lab.sel = null; $$('.lib-item').forEach(x => x.classList.remove('sel')); setInfo(); } });
  $('#lib').addEventListener('click', (e) => {
    const it = e.target.closest('.lib-item'); if (!it) return;
    const q = lib.find(x => x.id === it.dataset.id);
    lab.sel = q.id; lab.sql = q.sql; $('#editor').value = q.sql;
    $$('.lib-item').forEach(x => x.classList.toggle('sel', x === it)); setInfo(); run();
  });
  $('#csv').addEventListener('click', () => last && downloadCsv(`p2p_query_${lab.sel || 'custom'}.csv`, last.columns, last.rows));
  run();
}

// ====================================================================== DOCS
const DOCS = [
  { file: '01_Business_Requirements_Document.md', title: 'Business Requirements Document', desc: 'Scope, stakeholders, business & functional requirements', ic: 'doc' },
  { file: '02_Process_Analysis_AS-IS_TO-BE.md', title: 'Process analysis: AS-IS / TO-BE', desc: 'BPMN models, pain points, gap analysis', ic: 'flow' },
  { file: '03_User_Stories.md', title: 'User stories & acceptance criteria', desc: 'Product backlog in INVEST format with Gherkin AC', ic: 'kanban' },
  { file: '04_UAT_Test_Cases.md', title: 'UAT test plan & cases', desc: 'Test scenarios, expected results, sign-off', ic: 'check' },
  { file: '05_Findings_and_Recommendations.md', title: 'Findings & recommendations', desc: 'Management summary with business case', ic: 'target' },
  { file: '06_Data_Model_and_Method.md', title: 'Data model & method', desc: 'ERD, event-log design, KPI definitions, GDPR', ic: 'db' },
];
let docSel = DOCS[0].file;

export async function docs(view, { args, isCurrent }) {
  if (args?.[0]) docSel = decodeURIComponent(args[0]);
  view.innerHTML = `
    <div class="doc-list">${DOCS.map(d => `<div class="card doc-card ${d.file === docSel ? 'sel' : ''}" data-f="${d.file}" tabindex="0">
      <div class="ic">${icon(d.ic)}</div><div><strong>${esc(d.title)}</strong><span>${esc(d.desc)}</span></div></div>`).join('')}</div>
    <div class="card mt" style="padding:28px 34px"><div class="row" style="margin-bottom:6px"><span class="spacer"></span>
      <a class="btn" id="rawLink" target="_blank" rel="noopener">${icon('external')}Open raw Markdown</a></div><article class="md" id="doc">${loading(400)}</article></div>`;
  applyIcons(view);
  const load = async () => {
    $('#rawLink').href = `/project-docs/${docSel}`;
    const res = await fetch(`/project-docs/${encodeURIComponent(docSel)}`);
    if (!isCurrent()) return;
    $('#doc').innerHTML = res.ok ? markdown(await res.text(), '/project-docs/') : '<div class="empty">Document not found</div>';
  };
  view.querySelector('.doc-list').addEventListener('click', (e) => {
    const c = e.target.closest('.doc-card'); if (!c) return;
    docSel = c.dataset.f;
    $$('.doc-card').forEach(x => x.classList.toggle('sel', x === c));
    load();
  });
  view.querySelector('.doc-list').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.closest('.doc-card')?.click(); });
  await load();
}

/** Minimal, safe Markdown renderer (headings, lists, tables, code, quotes, images, links). */
export function markdown(src, base = '') {
  const inline = (s) => esc(s)
    .replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, a, u) => `<img alt="${a}" src="${/^https?:|^\//.test(u) ? u : base + u}" loading="lazy">`)
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, u) => `<a href="${/^(https?:|\/|#)/.test(u) ? u : base + u}" ${/^https?:/.test(u) ? 'target="_blank" rel="noopener"' : ''}>${t}</a>`)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
  const lines = src.replace(/\r/g, '').split('\n');
  let out = '', i = 0;
  while (i < lines.length) {
    const l = lines[i];
    if (/^```/.test(l)) {
      let code = ''; i++;
      while (i < lines.length && !/^```/.test(lines[i])) code += lines[i++] + '\n';
      out += `<pre><code>${esc(code)}</code></pre>`; i++; continue;
    }
    const h = l.match(/^(#{1,4})\s+(.*)/);
    if (h) { out += `<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`; i++; continue; }
    if (/^---+\s*$/.test(l)) { out += '<hr>'; i++; continue; }
    if (/^\|/.test(l) && i + 1 < lines.length && /^\|[\s:|-]+\|\s*$/.test(lines[i + 1])) {
      const cells = (r) => r.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
      out += `<div class="table-wrap"><table><thead><tr>${cells(l).map(c => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>`;
      i += 2;
      while (i < lines.length && /^\|/.test(lines[i])) out += `<tr>${cells(lines[i++]).map(c => `<td>${inline(c)}</td>`).join('')}</tr>`;
      out += '</tbody></table></div>'; continue;
    }
    if (/^>\s?/.test(l)) {
      let q = '';
      while (i < lines.length && /^>\s?/.test(lines[i])) q += lines[i++].replace(/^>\s?/, '') + ' ';
      out += `<blockquote>${inline(q.trim())}</blockquote>`; continue;
    }
    if (/^\s*([-*]|\d+\.)\s+/.test(l)) {
      const ordered = /^\s*\d+\./.test(l);
      out += ordered ? '<ol>' : '<ul>';
      while (i < lines.length && /^\s*([-*]|\d+\.)\s+/.test(lines[i])) {
        const nested = /^\s{2,}/.test(lines[i]);
        out += `<li${nested ? ' style="margin-left:18px;list-style:circle"' : ''}>${inline(lines[i].replace(/^\s*([-*]|\d+\.)\s+/, ''))}</li>`; i++;
      }
      out += ordered ? '</ol>' : '</ul>'; continue;
    }
    if (!l.trim()) { i++; continue; }
    let p = l; i++;
    while (i < lines.length && lines[i].trim() && !/^(#|```|\||>|\s*([-*]|\d+\.)\s|---)/.test(lines[i])) p += ' ' + lines[i++];
    out += `<p>${inline(p)}</p>`;
  }
  return out;
}
