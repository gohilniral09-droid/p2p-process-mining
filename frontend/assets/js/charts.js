// Dependency-free SVG/HTML chart components with hover tooltips.
// Marks: 2px lines, 4px rounded data ends, 2px surface gaps, recessive grid.
import { esc, css, showTip, moveTip, hideTip, tipRows, seq, seqInk } from './core.js';

const NS = 'http://www.w3.org/2000/svg';

function niceTicks(max, count = 4) {
  if (!max || max <= 0) return [0, 1];
  const raw = max / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw);
  const ticks = [];
  for (let v = 0; v <= max + step * 0.001; v += step) ticks.push(+v.toFixed(10));
  if (ticks[ticks.length - 1] < max) ticks.push(ticks[ticks.length - 1] + step);
  return ticks;
}

function legendHtml(series, kind = 'box') {
  return `<div class="legend">${series.map(s => `<span><b class="${kind === 'line' ? 'line' : ''}" style="background:${s.color}"></b>${esc(s.label)}</span>`).join('')}</div>`;
}

/** Line chart with crosshair tooltip. */
export function lineChart(el, { data, x, xFmt = (v) => v, series, yFmt = (v) => v, height = 240, legend = true, endLabels = true }) {
  const W = Math.max(280, el.clientWidth);
  const showEnd = endLabels && series.length <= 4;
  const m = { l: 46, r: showEnd ? 96 : 14, t: 10, b: 26 };
  const iw = W - m.l - m.r, ih = height - m.t - m.b;
  const max = Math.max(...data.flatMap(d => series.map(s => d[s.key] ?? 0)));
  const ticks = niceTicks(max);
  const ymax = ticks[ticks.length - 1];
  const xs = (i) => m.l + (data.length === 1 ? iw / 2 : (i * iw) / (data.length - 1));
  const ys = (v) => m.t + ih - (v / ymax) * ih;
  let svg = `<svg width="${W}" height="${height}" role="img" aria-label="${esc(series.map(s => s.label).join(', '))} over time">`;
  svg += `<g class="grid">${ticks.map(t => `<line x1="${m.l}" x2="${m.l + iw}" y1="${ys(t)}" y2="${ys(t)}"/>`).join('')}</g>`;
  svg += ticks.map(t => `<text x="${m.l - 8}" y="${ys(t) + 4}" text-anchor="end">${esc(yFmt(t))}</text>`).join('');
  const every = Math.ceil(data.length / Math.max(2, Math.floor(iw / 56)));
  svg += data.map((d, i) => i % every === 0 ? `<text x="${xs(i)}" y="${height - 6}" text-anchor="middle">${esc(xFmt(d[x]))}</text>` : '').join('');
  svg += `<line x1="${m.l}" x2="${m.l + iw}" y1="${m.t + ih}" y2="${m.t + ih}" stroke="${css('--axis')}"/>`;
  const ends = [];
  series.forEach((s) => {
    const pts = data.map((d, i) => d[s.key] == null ? null : [xs(i), ys(d[s.key])]).filter(Boolean);
    svg += `<path d="M${pts.map(p => p.join(',')).join('L')}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
    if (showEnd && pts.length) ends.push({ y: pts[pts.length - 1][1], s, v: data[data.length - 1][s.key] });
  });
  // end labels with collision avoidance
  ends.sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 14) ends[i].y = ends[i - 1].y + 14;
  svg += ends.map(e => `<text x="${m.l + iw + 8}" y="${e.y + 4}" style="fill:${css('--ink')};font-weight:550">${esc(e.s.label)}</text>`).join('');
  svg += `<g class="xh" style="display:none"><line y1="${m.t}" y2="${m.t + ih}" stroke="${css('--ink-3')}" stroke-dasharray="3 3"/>${series.map(s => `<circle r="4.5" fill="${s.color}" stroke="${css('--surface')}" stroke-width="2"/>`).join('')}</g>`;
  svg += `<rect class="hit" x="${m.l}" y="${m.t}" width="${iw}" height="${ih}" fill="transparent"/></svg>`;
  el.innerHTML = (legend && series.length > 1 && !showEnd ? legendHtml(series, 'line') : '') + svg;
  const root = el.querySelector('svg'), xh = root.querySelector('.xh'), hit = root.querySelector('.hit');
  hit.addEventListener('mousemove', (e) => {
    const r = root.getBoundingClientRect();
    const px = e.clientX - r.left;
    const i = Math.max(0, Math.min(data.length - 1, Math.round(((px - m.l) / iw) * (data.length - 1))));
    const d = data[i];
    xh.style.display = '';
    xh.querySelector('line').setAttribute('x1', xs(i)); xh.querySelector('line').setAttribute('x2', xs(i));
    [...xh.querySelectorAll('circle')].forEach((c, k) => {
      const v = d[series[k].key];
      c.style.display = v == null ? 'none' : '';
      c.setAttribute('cx', xs(i)); c.setAttribute('cy', ys(v ?? 0));
    });
    showTip(tipRows(xFmt(d[x], true), series.map(s => [s.label, yFmt(d[s.key]), s.color])), e);
  });
  hit.addEventListener('mouseleave', () => { xh.style.display = 'none'; hideTip(); });
}

/** Stacked column chart. */
export function columnChart(el, { data, x, xFmt = (v) => v, series, yFmt = (v) => v, height = 240, total = true }) {
  const W = Math.max(280, el.clientWidth);
  const m = { l: 52, r: 8, t: 10, b: 26 };
  const iw = W - m.l - m.r, ih = height - m.t - m.b;
  const totals = data.map(d => series.reduce((a, s) => a + (d[s.key] || 0), 0));
  const ticks = niceTicks(Math.max(...totals));
  const ymax = ticks[ticks.length - 1];
  const band = iw / data.length, bw = Math.min(42, band * 0.62);
  const ys = (v) => m.t + ih - (v / ymax) * ih;
  let svg = `<svg width="${W}" height="${height}" role="img">`;
  svg += `<g class="grid">${ticks.map(t => `<line x1="${m.l}" x2="${m.l + iw}" y1="${ys(t)}" y2="${ys(t)}"/>`).join('')}</g>`;
  svg += ticks.map(t => `<text x="${m.l - 8}" y="${ys(t) + 4}" text-anchor="end">${esc(yFmt(t))}</text>`).join('');
  data.forEach((d, i) => {
    const cx = m.l + band * i + band / 2;
    let acc = 0;
    const segs = series.map(s => ({ s, v: d[s.key] || 0 })).filter(z => z.v > 0);
    svg += `<g class="col" data-i="${i}">`;
    segs.forEach((z, k) => {
      const y0 = ys(acc), y1 = ys(acc + z.v);
      acc += z.v;
      const top = k === segs.length - 1;
      const h = Math.max(1, y0 - y1 - (top ? 0 : 2));
      const x0 = cx - bw / 2, r = top ? Math.min(4, h) : 0;
      svg += `<path d="M${x0},${y1 + h} V${y1 + r} Q${x0},${y1} ${x0 + r},${y1} H${x0 + bw - r} Q${x0 + bw},${y1} ${x0 + bw},${y1 + r} V${y1 + h} Z" fill="${z.s.color}"/>`;
    });
    svg += `<rect x="${m.l + band * i}" y="${m.t}" width="${band}" height="${ih}" fill="transparent"/></g>`;
    svg += `<text x="${cx}" y="${height - 6}" text-anchor="middle">${esc(xFmt(d[x]))}</text>`;
  });
  svg += `<line x1="${m.l}" x2="${m.l + iw}" y1="${m.t + ih}" y2="${m.t + ih}" stroke="${css('--axis')}"/></svg>`;
  el.innerHTML = (series.length > 1 ? legendHtml(series) : '') + svg;
  el.querySelectorAll('g.col').forEach(g => {
    const d = data[+g.dataset.i];
    g.addEventListener('mousemove', (e) => {
      const rows = series.map(s => [s.label, yFmt(d[s.key] || 0), s.color]);
      if (total && series.length > 1) rows.push(['Total', yFmt(totals[+g.dataset.i])]);
      showTip(tipRows(xFmt(d[x], true), rows), e);
      g.style.opacity = .85;
    });
    g.addEventListener('mouseleave', () => { hideTip(); g.style.opacity = 1; });
  });
}

/** Horizontal bars (HTML). segments: [{key,label,color}] for stacked, else value/color. */
export function hbars(el, { data, label, value, segments, fmt = (v) => v, color = css('--s1'), max, valueText, tip }) {
  const segs = segments || [{ key: value, label: '', color }];
  const totals = data.map(d => segs.reduce((a, s) => a + (d[s.key] || 0), 0));
  const mx = max ?? Math.max(...totals, 0);
  el.innerHTML = (segments && segments.length > 1 ? legendHtml(segments) : '') + `<div class="hbars">${data.map((d, i) => {
    const t = tip ? tip(d) : tipRows(d[label], segs.map(s => [s.label || 'Value', fmt(d[s.key] || 0), s.color]));
    return `<div class="hbar" data-tip="${esc(t)}"><div class="lab" title="${esc(d[label])}">${esc(d[label])}</div>
      <div class="track">${segs.map(s => (d[s.key] || 0) > 0 ? `<div class="seg" style="width:${(100 * (d[s.key] || 0)) / (mx || 1)}%;background:${s.color}"></div>` : '').join('')}</div>
      <div class="val">${esc(valueText ? valueText(d) : fmt(totals[i]))}</div></div>`;
  }).join('')}</div>`;
  if (!el._tips) {
    el._tips = true;
    el.addEventListener('mousemove', (e) => { const t = e.target.closest('[data-tip]'); t ? showTip(t.dataset.tip, e) : hideTip(); });
    el.addEventListener('mouseleave', hideTip);
  }
}

/** Heatmap grid (sequential, one hue). */
export function heatmap(el, { rows, cols, colLabel = (c) => c, cell, fmt = (v) => v, legendText = '' }) {
  const vals = rows.flatMap(r => cols.map(c => cell(r, c)?.v)).filter(v => v != null);
  const mn = Math.min(...vals), mx = Math.max(...vals);
  el.innerHTML = `<div class="heat" style="grid-template-columns:auto repeat(${cols.length}, minmax(64px, 1fr))">
    <div></div>${cols.map(c => `<div class="h">${esc(colLabel(c))}</div>`).join('')}
    ${rows.map(r => `<div class="rl">${esc(r)}</div>${cols.map(c => {
      const z = cell(r, c);
      if (!z || z.v == null) return `<div class="cell empty">–</div>`;
      const t = mx === mn ? 0.5 : (z.v - mn) / (mx - mn);
      return `<div class="cell" style="background:${seq(0.08 + t * 0.92)};color:${seqInk(0.08 + t * 0.92)}" data-tip="${esc(z.tip || '')}">${esc(fmt(z.v))}</div>`;
    }).join('')}`).join('')}</div>
    <div class="heat-scale"><span>${esc(fmt(mn))}</span><span class="ramp">${[0.08, .22, .36, .5, .64, .78, .92, 1].map(t => `<b style="background:${seq(t)}"></b>`).join('')}</span><span>${esc(fmt(mx))}</span><span style="margin-left:8px">${esc(legendText)}</span></div>`;
  el.addEventListener('mousemove', (e) => { const t = e.target.closest('[data-tip]'); t && t.dataset.tip ? showTip(t.dataset.tip, e) : hideTip(); });
  el.addEventListener('mouseleave', hideTip);
}

/** Tiny sparkline (SVG string). */
export function sparkline(values, color = css('--s1'), w = 120, h = 30) {
  const v = values.filter(x => x != null);
  if (v.length < 2) return '';
  const mn = Math.min(...v), mx = Math.max(...v), rng = mx - mn || 1;
  const pts = v.map((x, i) => [(i * (w - 4)) / (v.length - 1) + 2, h - 3 - ((x - mn) / rng) * (h - 6)]);
  const last = pts[pts.length - 1];
  return `<svg width="100%" height="${h}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">
    <path d="M${pts.map(p => p.join(',')).join('L')}" fill="none" stroke="${color}" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>
    <circle cx="${last[0]}" cy="${last[1]}" r="2.5" fill="${color}"/></svg>`;
}

/** Single 100% stacked bar (parts of a whole), direct-labelled. */
export function partBar(el, { parts, fmt = (v) => v }) {
  const total = parts.reduce((a, p) => a + p.value, 0) || 1;
  el.innerHTML = `${legendHtml(parts)}<div style="display:flex;gap:2px;height:22px">${parts.map((p, i) =>
    `<div data-tip="${esc(tipRows(p.label, [['Value', fmt(p.value)], ['Share', `${((100 * p.value) / total).toFixed(1)}%`]]))}"
      style="flex:${p.value} 0 0;background:${p.color};border-radius:${i === 0 ? '4px 0 0 4px' : ''}${i === parts.length - 1 ? '0 4px 4px 0' : ''}"></div>`).join('')}</div>
    <div style="display:flex;gap:2px;margin-top:6px;font-size:12px">${parts.map(p => `<div style="flex:${p.value} 0 0;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"><b class="num">${esc(fmt(p.value))}</b></div>`).join('')}</div>`;
  el.addEventListener('mousemove', (e) => { const t = e.target.closest('[data-tip]'); t ? showTip(t.dataset.tip, e) : hideTip(); });
  el.addEventListener('mouseleave', hideTip);
}

export { moveTip };
