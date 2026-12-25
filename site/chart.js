// Time chart drawn as SVG: value axis on the left, time along the bottom, a crosshair that
// snaps to the nearest point, and the arrow keys to step through points. Dragging across it, or
// Shift with the arrow keys, selects the values between two points; a click or Escape clears it.
// The value axis can start at zero, for graphs whose values are all above zero.

const NS = 'http://www.w3.org/2000/svg';
const MIN = 60e3, HOUR = 60 * MIN, DAY = 24 * HOUR;

function svgEl(name, attrs, parent) {
  const e = document.createElementNS(NS, name);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(e);
  return e;
}

export function formatValue(v) {
  return v.toLocaleString(undefined, { maximumFractionDigits: 20 });
}

const dateFmt = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
const timeFmt = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
export const formatDate = (t) => dateFmt.format(t);
export const formatTime = (t) => timeFmt.format(t);

// Value axis: steps of 1, 2 or 5 times a power of ten.
function niceStep(raw) {
  const p = 10 ** Math.floor(Math.log10(raw));
  const f = raw / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p;
}

function valueTicks(lo, hi, count, whole) {
  if (lo === hi) {
    const pad = Math.abs(lo) * 0.05 || 1;
    lo -= pad;
    hi += pad;
  }
  // whole numbers only get whole-number ticks
  const step = Math.max(niceStep((hi - lo) / Math.max(1, count)), whole ? 1 : 0);
  const first = Math.floor(lo / step), last = Math.ceil(hi / step);
  const decimals = Math.max(0, -Math.floor(Math.log10(step)));
  const compact = Math.max(Math.abs(first * step), Math.abs(last * step)) >= 10000;
  const fmt = new Intl.NumberFormat(undefined, compact
    ? { notation: 'compact', maximumFractionDigits: 1 }
    : { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  const ticks = [];
  for (let i = first; i <= last; i++) {
    const v = Number((i * step).toFixed(decimals));
    ticks.push({ v, label: fmt.format(v) });
  }
  return { lo: first * step, hi: last * step, ticks };
}

// Time axis: the smallest calendar step that keeps the labels apart.
const STEPS = [
  ['minute', 1], ['minute', 5], ['minute', 15], ['minute', 30],
  ['hour', 1], ['hour', 3], ['hour', 6], ['hour', 12],
  ['day', 1], ['day', 2], ['week', 1], ['month', 1], ['month', 3], ['month', 6],
  ['year', 1], ['year', 2], ['year', 5], ['year', 10], ['year', 25], ['year', 50],
  ['year', 100], ['year', 250], ['year', 500], ['year', 1000],
];
const UNIT = { minute: MIN, hour: HOUR, day: DAY, week: 7 * DAY, month: 30.44 * DAY, year: 365.24 * DAY };

function floorTo(t, unit, n) {
  const d = new Date(t);
  if (unit === 'minute') { d.setSeconds(0, 0); d.setMinutes(Math.floor(d.getMinutes() / n) * n); return d; }
  if (unit === 'hour') { d.setMinutes(0, 0, 0); d.setHours(Math.floor(d.getHours() / n) * n); return d; }
  d.setHours(0, 0, 0, 0);
  if (unit === 'week') d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  if (unit === 'month') { d.setDate(1); d.setMonth(Math.floor(d.getMonth() / n) * n); }
  if (unit === 'year') { d.setMonth(0, 1); d.setFullYear(Math.floor(d.getFullYear() / n) * n); }
  return d;
}

function addTo(d, unit, n) {
  const e = new Date(d);
  if (unit === 'minute') e.setMinutes(e.getMinutes() + n);
  else if (unit === 'hour') e.setHours(e.getHours() + n);
  else if (unit === 'day') e.setDate(e.getDate() + n);
  else if (unit === 'week') e.setDate(e.getDate() + 7 * n);
  else if (unit === 'month') e.setMonth(e.getMonth() + n);
  else e.setFullYear(e.getFullYear() + n);
  return e;
}

const fmt = (opts) => new Intl.DateTimeFormat(undefined, opts);
const fmtYear = fmt({ year: 'numeric' });
const fmtMonth = fmt({ month: 'short' });
const fmtMonthYear = fmt({ month: 'short', year: 'numeric' });
const fmtDay = fmt({ month: 'short', day: 'numeric' });
const fmtDayYear = fmt({ month: 'short', day: 'numeric', year: 'numeric' });
const fmtHour = fmt({ hour: 'numeric' });
const fmtDayHour = fmt({ month: 'short', day: 'numeric', hour: 'numeric' });
const fmtDayTime = fmt({ month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

// Each label shows what changed since the previous label: a year, a month, a day or a time.
// The first label, and the first one in a new year or day, carries that context too.
function timeLabel(t, prev) {
  const d = new Date(t), p = prev == null ? null : new Date(prev);
  const newYear = !p || p.getFullYear() !== d.getFullYear();
  const newDay = newYear || p.getMonth() !== d.getMonth() || p.getDate() !== d.getDate();
  const midnight = d.getHours() === 0 && d.getMinutes() === 0;
  if (midnight && d.getDate() === 1 && d.getMonth() === 0) return fmtYear.format(d);
  if (midnight && d.getDate() === 1) return (newYear ? fmtMonthYear : fmtMonth).format(d);
  if (midnight) return (newYear ? fmtDayYear : fmtDay).format(d);
  if (d.getMinutes() === 0) return (newDay ? fmtDayHour : fmtHour).format(d);
  return (newDay ? fmtDayTime : timeFmt).format(d);
}

function timeTicks(t0, t1, count) {
  const span = t1 - t0;
  const [unit, n] = STEPS.find(([u, k]) => span / (UNIT[u] * k) <= count) || STEPS[STEPS.length - 1];
  const ticks = [];
  for (let d = floorTo(t0, unit, n), i = 0; d.getTime() <= t1 && i < 400; d = addTo(d, unit, n), i++) {
    if (d.getTime() >= t0) ticks.push(d.getTime());
  }
  return ticks;
}

const measure = document.createElement('canvas').getContext('2d');

// The ranges both the chart and the list preview draw in: value axis rounded out to its ticks,
// from zero when zero is set and every value is above it; time padded 2% each side.
function frame(points, count, zero) {
  let lo = Infinity, hi = -Infinity;
  for (const p of points) { lo = Math.min(lo, p.v); hi = Math.max(hi, p.v); }
  if (zero && lo > 0) lo = 0;
  const vt = valueTicks(lo, hi, count, points.every((p) => Number.isInteger(p.v)));
  let t0 = points[0].t, t1 = points[points.length - 1].t;
  if (t0 === t1) { t0 -= 12 * HOUR; t1 += 12 * HOUR; }
  else { const pad = (t1 - t0) * 0.02; t0 -= pad; t1 += pad; }
  return { vt, t0, t1 };
}

export class Chart {
  constructor(box, { svg, tip, tipValue, tipWhen, empty, onActive, onRange }) {
    Object.assign(this, { box, svg, tip, tipValue, tipWhen, empty, onActive, onRange });
    this.points = [];
    this.type = 'line';
    this.zero = true;
    this.active = -1;
    this.range = null;   // { a, b }: the times of the first and last selected values
    new ResizeObserver(() => this.render()).observe(box);
    box.addEventListener('pointermove', (e) => { this.pointAt(e); this.dragMove(e); });
    box.addEventListener('pointerdown', (e) => this.dragStart(e));
    box.addEventListener('pointerup', () => this.dragEnd(false));
    box.addEventListener('pointercancel', () => this.dragEnd(true));
    box.addEventListener('pointerleave', () => { if (!this.viaKeys) this.setActive(-1); });
    box.addEventListener('blur', () => { this.viaKeys = false; this.setActive(-1); });
    box.addEventListener('focus', () => {
      if (!box.matches(':focus-visible') || !this.points.length) return;
      this.viaKeys = true;
      if (this.active < 0) this.setActive(this.points.length - 1);
    });
    box.addEventListener('keydown', (e) => this.key(e));
  }

  // points: [{t, v}] sorted by time. zero: start the value axis at zero if every value is above it.
  update(points, type, zero) {
    this.points = points;
    this.type = type;
    this.zero = zero;
    this.anchor = null;
    if (this.active >= points.length) this.active = -1;
    this.render();
  }

  render() {
    const { svg, points } = this;
    svg.replaceChildren();
    this.band = null;
    this.empty.hidden = points.length > 0;
    this.xs = [];
    if (!points.length) { this.setActive(-1); return; }

    const W = this.box.clientWidth, H = this.box.clientHeight;
    if (!W || !H) return;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const top = 20, bottom = 36, right = 24;
    const plotH = H - top - bottom;

    const { vt, t0, t1 } = frame(points, Math.max(2, Math.floor(plotH / 56)), this.zero);

    measure.font = '12px ' + getComputedStyle(document.body).getPropertyValue('--mono');
    const labelW = Math.max(...vt.ticks.map((t) => measure.measureText(t.label).width));
    const left = Math.ceil(labelW) + 26;
    const plotW = W - left - right;

    const x = (t) => left + ((t - t0) / (t1 - t0)) * plotW;
    const y = (v) => top + ((vt.hi - v) / (vt.hi - vt.lo)) * plotH;
    this.geom = { x, y, top, bottom: top + plotH, W };

    const grid = svgEl('g', {}, svg);
    for (const tick of vt.ticks) {
      const yy = Math.round(y(tick.v)) + 0.5;
      const cls = tick.v === 0 && vt.lo < 0 && vt.hi > 0 ? 'grid zero' : 'grid';
      if (tick.v !== vt.lo) svgEl('line', { class: cls, x1: left, x2: W - right, y1: yy, y2: yy }, grid);
      svgEl('text', { class: 'tick', x: left - 12, y: yy, 'text-anchor': 'end', 'dominant-baseline': 'middle' }, grid).textContent = tick.label;
    }
    const base = Math.round(top + plotH) + 0.5;
    svgEl('line', { class: 'axis', x1: left, x2: W - right, y1: base, y2: base }, grid);

    let lastEnd = -Infinity, prev = null;
    for (const t of timeTicks(t0, t1, Math.max(2, Math.floor(plotW / 80)))) {
      const label = timeLabel(t, prev);
      const w = measure.measureText(label).width;
      const xx = x(t);
      if (xx - w / 2 < Math.max(lastEnd + 16, 4) || xx + w / 2 > W - 4) continue;
      lastEnd = xx + w / 2;
      prev = t;
      svgEl('line', { class: 'axis', x1: Math.round(xx) + 0.5, x2: Math.round(xx) + 0.5, y1: base, y2: base + 5 }, grid);
      svgEl('text', { class: 'tick', x: xx, y: base + 20, 'text-anchor': 'middle' }, grid).textContent = label;
    }

    // the selected range, under the line
    this.band = svgEl('g', { class: 'band', visibility: 'hidden' }, svg);
    this.bandRect = svgEl('rect', { y: top, height: plotH }, this.band);
    this.bandEdges = [0, 1].map(() => svgEl('line', { y1: top, y2: top + plotH }, this.band));
    this.drawRange();

    this.xs = points.map((p) => x(p.t));
    const ys = points.map((p) => y(p.v));
    const line = this.type !== 'points';
    const dots = this.type === 'points' || this.type === 'lineWithPoints';
    if (line && points.length > 1) {
      let d = `M${this.xs[0]},${ys[0]}`;
      for (let i = 1; i < points.length; i++) {
        d += this.type === 'step' ? `H${this.xs[i]}V${ys[i]}` : `L${this.xs[i]},${ys[i]}`;
      }
      svgEl('path', { class: 'series', d }, svg);
    }
    if (dots || points.length === 1) {
      const g = svgEl('g', {}, svg);
      const r = this.type === 'points' ? 6 : 5;
      points.forEach((p, i) => svgEl('circle', { class: 'dot', cx: this.xs[i], cy: ys[i], r }, g));
    }

    this.cross = svgEl('line', { class: 'cross', y1: top, y2: top + plotH, visibility: 'hidden' }, svg);
    this.marker = svgEl('circle', { class: 'active', r: 7.5, visibility: 'hidden' }, svg);
    this.setActive(this.active, true);
  }

  nearest(px) {
    const xs = this.xs;
    let a = 0, b = xs.length - 1;
    while (b - a > 1) {
      const m = (a + b) >> 1;
      if (xs[m] < px) a = m; else b = m;
    }
    return Math.abs(xs[a] - px) <= Math.abs(xs[b] - px) ? a : b;
  }

  pointAt(e) {
    this.viaKeys = false;
    if (!this.xs.length) return;
    const r = this.box.getBoundingClientRect();
    this.setActive(this.nearest(e.clientX - r.left));
  }

  key(e) {
    if (e.key === 'Escape' && this.range) { e.preventDefault(); this.anchor = null; this.setRange(null); return; }
    const n = this.points.length;
    if (!n) return;
    const i = this.active < 0 ? n - 1 : this.active;
    const next = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: n - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    this.viaKeys = true;
    const to = Math.max(0, Math.min(n - 1, next));
    // Shift: select from the point where Shift was first used to this one
    if (e.shiftKey) {
      if (this.anchor == null) this.anchor = i;
      this.setActive(to);
      this.selectBetween(this.anchor, to);
    } else {
      this.anchor = null;
      this.setActive(to);
    }
  }

  // --- selecting a range -----------------------------------------------------

  dragStart(e) {
    this.pointAt(e);
    if (e.button !== 0 || this.points.length < 2) return;
    this.drag = { x: e.clientX, from: this.active, moved: false, before: this.range };
    // keep getting the moves when the pointer leaves the graph
    this.box.setPointerCapture(e.pointerId);
  }

  dragMove(e) {
    const d = this.drag;
    if (!d) return;
    if (!d.moved && Math.abs(e.clientX - d.x) < 5) return;
    d.moved = true;
    this.box.classList.add('selecting');
    this.selectBetween(d.from, this.active);
  }

  // A click without a drag clears the range; a drag the browser took over for scrolling puts
  // back the range from before it.
  dragEnd(cancelled) {
    const d = this.drag;
    this.drag = null;
    this.box.classList.remove('selecting');
    if (!d) return;
    if (cancelled) { if (d.moved) this.setRange(d.before); }
    else if (!d.moved) this.setRange(null);
  }

  selectBetween(i, j) {
    if (i === j) { this.setRange(null); return; }
    const [a, b] = i < j ? [i, j] : [j, i];
    this.setRange({ a: this.points[a].t, b: this.points[b].t });
  }

  setRange(range) {
    const old = this.range;
    this.range = range;
    this.drawRange();
    if (range?.a !== old?.a || range?.b !== old?.b) this.onRange?.(range);
  }

  drawRange() {
    if (!this.band) return;
    const r = this.range;
    this.band.setAttribute('visibility', r ? 'visible' : 'hidden');
    if (!r) return;
    const x0 = Math.round(this.geom.x(r.a)) + 0.5, x1 = Math.round(this.geom.x(r.b)) + 0.5;
    this.bandRect.setAttribute('x', x0);
    this.bandRect.setAttribute('width', Math.max(0, x1 - x0));
    this.bandEdges.forEach((line, k) => { line.setAttribute('x1', k ? x1 : x0); line.setAttribute('x2', k ? x1 : x0); });
  }

  setActive(i, force) {
    if (i === this.active && !force) return;
    this.active = i;
    const on = i >= 0 && i < this.points.length && this.cross;
    if (this.cross) {
      this.cross.setAttribute('visibility', on ? 'visible' : 'hidden');
      this.marker.setAttribute('visibility', on ? 'visible' : 'hidden');
    }
    this.tip.hidden = !on;
    if (on) {
      const p = this.points[i];
      const { x, y, top, W } = this.geom;
      const px = x(p.t), py = y(p.v);
      const cx = Math.round(px) + 0.5;
      this.cross.setAttribute('x1', cx);
      this.cross.setAttribute('x2', cx);
      this.marker.setAttribute('cx', px);
      this.marker.setAttribute('cy', py);
      this.tipValue.textContent = formatValue(p.v);
      this.tipWhen.textContent = `${formatDate(p.t)}, ${formatTime(p.t)}`;
      const tw = this.tip.offsetWidth, th = this.tip.offsetHeight;
      const tx = px + 14 + tw > W - 8 ? px - 14 - tw : px + 14;
      const ty = Math.max(top - 8, Math.min(py - th / 2, this.box.clientHeight - th - 8));
      this.tip.style.transform = `translate(${Math.round(tx)}px, ${Math.round(ty)}px)`;
    }
    this.onActive?.(on ? i : -1);
  }
}

// The list's small preview: the chart itself, shrunk. Same points, same value and time ranges,
// same style; only the axes and labels are left out.
const SW = 84, SH = 28;
export function sparkline(points, type, zero) {
  const svg = svgEl('svg', { viewBox: `0 0 ${SW} ${SH}`, 'aria-hidden': 'true' });
  if (!points.length) return svg;
  const { vt, t0, t1 } = frame(points, 8, zero);
  const pad = 1.5;
  const x = (t) => ((t - t0) / (t1 - t0)) * SW;
  const y = (v) => pad + ((vt.hi - v) / (vt.hi - vt.lo)) * (SH - 2 * pad);
  if (type !== 'points' && points.length > 1) {
    let d = `M${x(points[0].t)},${y(points[0].v)}`;
    for (const p of points.slice(1)) d += type === 'step' ? `H${x(p.t)}V${y(p.v)}` : `L${x(p.t)},${y(p.v)}`;
    svgEl('path', { d, class: 'line' }, svg);
  }
  if (type === 'points' || type === 'lineWithPoints' || points.length === 1) {
    // dots are zero-length strokes with round caps; one per half pixel is enough
    const seen = new Set();
    let d = '';
    for (const p of points) {
      const px = Math.round(x(p.t) * 2) / 2, py = Math.round(y(p.v) * 2) / 2;
      if (seen.has(px + ',' + py)) continue;
      seen.add(px + ',' + py);
      d += `M${px},${py}h0`;
    }
    svgEl('path', { d, class: 'dots' }, svg);
  }
  return svg;
}
