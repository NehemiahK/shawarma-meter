import { fetchMeter, FULL_SCALE, clamp } from './meter.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const CX = 410;
const CY = 462;
const R_OUT = 318;
const R_IN = 252;
const REFRESH_MS = 60 * 60 * 1000; // once an hour

const ZONES = [
  { from: -FULL_SCALE, to: -25, fill: '#b63a24', label: 'NEHEMIAH', sub: 'another election' },
  { from: -25, to: -8, fill: '#8c3b26', label: '', sub: '' },
  { from: -8, to: 8, fill: '#c47e22', label: 'NEITHER', sub: 'not unity' },
  { from: 8, to: 25, fill: '#33795c', label: '', sub: '' },
  { from: 25, to: FULL_SCALE, fill: '#52b489', label: 'MATT', sub: 'unity government' },
];

const el = (id) => document.getElementById(id);

function angleFor(points) {
  // -FULL_SCALE -> 180deg (left), 0 -> 90deg (up), +FULL_SCALE -> 0deg (right)
  return 90 - (clamp(points, -FULL_SCALE, FULL_SCALE) / FULL_SCALE) * 90;
}

function polar(r, angDeg) {
  const a = (angDeg * Math.PI) / 180;
  return [CX + r * Math.cos(a), CY - r * Math.sin(a)];
}

function node(name, attrs, text) {
  const n = document.createElementNS(SVG_NS, name);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  if (text !== undefined) n.textContent = text;
  return n;
}

function sectorPath(fromPts, toPts) {
  const a1 = angleFor(fromPts);
  const a2 = angleFor(toPts);
  const [ox1, oy1] = polar(R_OUT, a1);
  const [ox2, oy2] = polar(R_OUT, a2);
  const [ix2, iy2] = polar(R_IN, a2);
  const [ix1, iy1] = polar(R_IN, a1);
  return [
    'M ' + ox1 + ' ' + oy1,
    'A ' + R_OUT + ' ' + R_OUT + ' 0 0 1 ' + ox2 + ' ' + oy2,
    'L ' + ix2 + ' ' + iy2,
    'A ' + R_IN + ' ' + R_IN + ' 0 0 0 ' + ix1 + ' ' + iy1,
    'Z',
  ].join(' ');
}

function drawDial() {
  const dial = el('dial');
  dial.textContent = '';

  dial.appendChild(node('path', {
    d: sectorPath(-FULL_SCALE, FULL_SCALE),
    fill: '#0e0a07',
    stroke: '#3b2d23',
    'stroke-width': 1.5,
  }));

  for (const z of ZONES) {
    dial.appendChild(node('path', { d: sectorPath(z.from, z.to), fill: z.fill, opacity: 0.88 }));
  }

  // hairlines between the five bands
  for (const p of [-25, -8, 8, 25]) {
    const a = angleFor(p);
    const [x1, y1] = polar(R_IN, a);
    const [x2, y2] = polar(R_OUT, a);
    dial.appendChild(node('line', { x1, y1, x2, y2, stroke: '#140f0c', 'stroke-width': 2, opacity: 0.7 }));
  }

  // ticks every 5 points, long every 25
  for (let p = -FULL_SCALE; p <= FULL_SCALE; p += 5) {
    const major = p % 25 === 0;
    const a = angleFor(p);
    const [x1, y1] = polar(R_OUT + 6, a);
    const [x2, y2] = polar(R_OUT + (major ? 22 : 13), a);
    dial.appendChild(node('line', {
      x1, y1, x2, y2,
      stroke: major ? '#f4e6d2' : '#6b5745',
      'stroke-width': major ? 3 : 1.8,
      'stroke-linecap': 'round',
    }));
    if (major) {
      const [tx, ty] = polar(R_OUT + 40, a);
      dial.appendChild(node('text', {
        x: tx,
        y: ty + 5,
        fill: '#a48d78',
        'font-size': 15,
        'font-family': 'ui-sans-serif, system-ui, sans-serif',
        'text-anchor': 'middle',
      }, p > 0 ? '+' + p : String(p)));
    }
  }

  // zone names, laid along the band
  for (const z of ZONES) {
    if (!z.label) continue;
    const mid = (z.from + z.to) / 2;
    const a = angleFor(mid);
    const [x, y] = polar((R_OUT + R_IN) / 2, a);
    const g = node('g', { transform: 'translate(' + x + ' ' + y + ') rotate(' + (90 - a) + ')' });
    g.appendChild(node('text', {
      x: 0,
      y: -4,
      fill: '#140f0c',
      'font-size': 19,
      'font-weight': 800,
      'font-family': 'ui-sans-serif, system-ui, sans-serif',
      'text-anchor': 'middle',
      opacity: 0.85,
    }, z.label));
    g.appendChild(node('text', {
      x: 0,
      y: 15,
      fill: '#140f0c',
      'font-size': 11.5,
      'font-family': 'ui-sans-serif, system-ui, sans-serif',
      'text-anchor': 'middle',
      opacity: 0.65,
    }, z.sub));
    dial.appendChild(g);
  }
}

const pct = (v) => (v * 100).toFixed(1) + '%';
const money = (v) => '$' + Math.round(v).toLocaleString();

function render(m, meta) {
  document.body.classList.remove('loading');

  el('needle').setAttribute(
    'transform',
    'translate(' + CX + ' ' + CY + ') rotate(' + (90 - angleFor(m.points)).toFixed(2) + ')',
  );

  const v = m.verdict;
  const name = el('verdict-name');
  name.textContent = v.name;
  name.className = 'verdict-name ' + v.side;
  el('verdict-note').textContent = v.note;
  el('reading').textContent =
    'needle ' + (m.points >= 0 ? '+' : '') + m.points.toFixed(1) +
    ' pts · unity ' + pct(m.unity) + ' − another election ' + pct(m.noGov);

  el('pct-n').textContent = pct(m.noGov);
  el('pct-m').textContent = pct(m.middle);
  el('pct-t').textContent = pct(m.unity);

  el('bar-n').style.width = m.noGov * 100 + '%';
  el('bar-m').style.width = m.middle * 100 + '%';
  el('bar-t').style.width = m.unity * 100 + '%';

  el('gauge').setAttribute(
    'aria-label',
    'Shawarma-meter reads ' + m.points.toFixed(1) + ' points: ' + v.name + '. ' + v.note +
      ' Unity government ' + pct(m.unity) + ', no government and another election ' + pct(m.noGov) +
      ', an ordinary government ' + pct(m.middle) + '.',
  );

  const rows = [
    ['Unity government <small>Netanyahu bloc and change bloc both back it — Matt</small>', pct(m.unity)],
    ['No government formed <small>26th Knesset approves nobody, or dissolves — Nehemiah</small>', pct(m.noGov)],
  ];
  for (const [k, p] of m.breakdown || []) {
    rows.push([k + ' <small>a government, but not a unity one</small>', pct(p)]);
  }
  if (m.crossCheck) {
    rows.push([
      'Cross-check: 2+ elections before a government <small>separate market, ' +
        money(m.crossCheck.volume) + ' volume</small>',
      pct(m.crossCheck.anotherElection),
    ]);
  }
  rows.push([
    'Market depth <small>volume / liquidity on the blocs market</small>',
    money(m.volume) + ' / ' + money(m.liquidity),
  ]);

  el('rows').innerHTML = rows
    .map(([label, val]) => '<div class="row"><div class="label">' + label + '</div><div class="val">' + val + '</div></div>')
    .join('');

  const when = new Date(m.fetchedAt);
  const mins = Math.max(0, Math.round((Date.now() - when.getTime()) / 60000));
  const ago = mins < 1 ? 'just now' : mins < 60 ? mins + ' min ago' : Math.round(mins / 60) + ' h ago';
  el('updated').textContent = meta.source + ' · ' + ago + ' (' + when.toLocaleString() + ')';
  el('dot').className = 'dot' + (mins > 150 || meta.source === 'cached snapshot' ? ' stale' : '');
}

function drawSpark(history) {
  const host = el('spark');
  const pts = history.filter((h) => Number.isFinite(h.points));
  if (pts.length < 2) return;

  const W = 820;
  const H = 70;
  const xs = (i) => ((i / (pts.length - 1)) * (W - 4) + 2).toFixed(1);
  const ys = (p) => (H / 2 - (clamp(p, -FULL_SCALE, FULL_SCALE) / FULL_SCALE) * (H / 2 - 6)).toFixed(1);

  const line = pts.map((h, i) => (i ? 'L' : 'M') + ' ' + xs(i) + ' ' + ys(h.points)).join(' ');
  const area = line + ' L ' + xs(pts.length - 1) + ' ' + H / 2 + ' L ' + xs(0) + ' ' + H / 2 + ' Z';
  const last = pts[pts.length - 1];
  const first = new Date(pts[0].at);

  host.innerHTML =
    '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" role="img" aria-label="Needle reading over ' +
    pts.length + ' hourly samples">' +
    '<line x1="0" y1="' + H / 2 + '" x2="' + W + '" y2="' + H / 2 + '" stroke="#3b2d23" stroke-width="1.5"/>' +
    '<path d="' + area + '" fill="#f0a33c" opacity="0.14"/>' +
    '<path d="' + line + '" fill="none" stroke="#f0a33c" stroke-width="2.5" stroke-linejoin="round"/>' +
    '<circle cx="' + xs(pts.length - 1) + '" cy="' + ys(last.points) + '" r="4" fill="#f4e6d2"/>' +
    '</svg>' +
    '<div class="spark-note">' + pts.length + ' hourly readings since ' + first.toLocaleString() +
    ' · centre line is dead even · scale ±' + FULL_SCALE + ' pts</div>';
}

async function loadHistory() {
  try {
    const r = await fetch('data/history.json?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) return;
    const h = await r.json();
    if (Array.isArray(h)) drawSpark(h);
  } catch {
    /* no history committed yet */
  }
}

async function loadSnapshot() {
  const r = await fetch('data/latest.json?t=' + Date.now(), { cache: 'no-store' });
  if (!r.ok) throw new Error('snapshot ' + r.status);
  return r.json();
}

async function tick() {
  try {
    render(await fetchMeter(), { source: 'live from Polymarket' });
  } catch (liveErr) {
    try {
      const snap = await loadSnapshot();
      render(snap.meter || snap, { source: 'cached snapshot' });
    } catch {
      document.body.classList.remove('loading');
      el('verdict-name').textContent = 'Spit is cold';
      el('verdict-name').className = 'verdict-name middle';
      el('verdict-note').textContent = 'Could not reach Polymarket or the cached snapshot.';
      el('updated').textContent = 'offline · ' + String((liveErr && liveErr.message) || liveErr);
      el('dot').className = 'dot dead';
    }
  }
}

drawDial();
tick();
loadHistory();
setInterval(tick, REFRESH_MS);
setInterval(loadHistory, REFRESH_MS);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) tick();
});
