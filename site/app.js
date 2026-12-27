import { Chart, sparkline, formatValue, formatDate, formatTime } from './chart.js';
import { exampleGraphs } from './examples.js';

// Saved in the same text format as the app's data.txt: a "<name> <style>" line, one
// "<milliseconds> <value>" line per value, and a blank line after each graph.
const KEY = 'charted.data';
const SELECTED = 'charted.selected';
const EXAMPLES = 'charted.examples';   // names of the example graphs, while they are here
// "Start at zero" is on for every graph unless turned off; this lists the graphs it is off for.
// It stays in this browser: the data.txt format has no place for it.
const NOT_ZERO = 'charted.notFromZero';
const STYLES = ['line', 'lineWithPoints', 'points', 'step'];

const $ = (id) => document.getElementById(id);

function parse(text) {
  const graphs = [];
  for (const block of text.replace(/\r\n/g, '\n').split('\n\n')) {
    const lines = block.split('\n').filter((l) => l.trim() !== '');
    if (!lines.length) continue;
    const head = lines[0], cut = head.lastIndexOf(' ');
    if (cut < 1) continue;
    const name = head.slice(0, cut), style = head.slice(cut + 1);
    const values = new Map();
    for (const line of lines.slice(1)) {
      const [t, v] = line.trim().split(/\s+/).map(Number);
      if (Number.isFinite(t) && Number.isFinite(v)) values.set(t, v);
    }
    graphs.push({ name, style: STYLES.includes(style) ? style : 'line', values });
  }
  return graphs;
}

function serialize(graphs) {
  return graphs.map((g) => {
    let s = `${g.name} ${g.style}\n`;
    for (const [t, v] of sorted(g)) s += `${t} ${v}\n`;
    return s + '\n';
  }).join('');
}

const sorted = (g) => [...g.values].sort((a, b) => a[0] - b[0]);
const pointsOf = (g) => sorted(g).map(([t, v]) => ({ t, v }));

const EXAMPLE_NAMES = exampleGraphs().map((g) => g.name);
let graphs = parse(localStorage.getItem(KEY) || '');
// A first visit starts with example graphs so there is something to look at.
if (localStorage.getItem(KEY) === null) addExamples();
// Forget example names no graph has any more. Only done here, where both keys were just read:
// another tab's copy of the graphs can be behind, and pruning against it wiped the record of
// examples it had just added.
setExamples(exampleNames().filter((n) => graphs.some((g) => g.name === n)));
setNotZero(notZero().filter((n) => graphs.some((g) => g.name === n)));
let current = graphs.find((g) => g.name === localStorage.getItem(SELECTED)) || graphs[0] || null;

// Adds the example graphs, leaving out any whose name one of your graphs already has. Returns
// the first one, to select.
function addExamples() {
  const examples = exampleGraphs().filter((g) => !graphs.some((h) => h.name === g.name));
  graphs.push(...examples);
  save();   // the graphs first, so another tab never has example names for graphs it lacks
  markExamples(examples.map((g) => g.name));
  return examples[0] || current || graphs[0] || null;
}

function setExamples(names) {
  if (JSON.stringify(names) === JSON.stringify(exampleNames())) return;
  if (names.length) localStorage.setItem(EXAMPLES, JSON.stringify(names));
  else localStorage.removeItem(EXAMPLES);
}

function markExamples(names) {
  setExamples([...new Set([...exampleNames(), ...names])]);
}

function exampleNames() {
  try {
    return JSON.parse(localStorage.getItem(EXAMPLES)) || [];
  } catch {
    return [];
  }
}

function notZero() {
  try {
    return JSON.parse(localStorage.getItem(NOT_ZERO)) || [];
  } catch {
    return [];
  }
}

function setNotZero(names) {
  if (JSON.stringify(names) === JSON.stringify(notZero())) return;
  if (names.length) localStorage.setItem(NOT_ZERO, JSON.stringify(names));
  else localStorage.removeItem(NOT_ZERO);
}

const fromZero = (g) => !notZero().includes(g.name);
function setFromZero(name, on) {
  setNotZero([...notZero().filter((n) => n !== name), ...(on ? [] : [name])]);
}

function save() {
  try {
    localStorage.setItem(KEY, serialize(graphs));
  } catch (err) {
    console.error('Could not save', err);
  }
}

function select(g) {
  current = g;
  if (g) localStorage.setItem(SELECTED, g.name);
  render();
}

// --- chart and table -------------------------------------------------------

const rows = $('rows');
const chart = new Chart($('chart'), {
  svg: $('plot'), tip: $('tip'), tipValue: $('tip-value'), tipWhen: $('tip-when'), empty: $('chart-empty'),
  onActive(i) {
    for (const tr of rows.querySelectorAll('tr.on')) tr.classList.remove('on');
    if (i >= 0) rows.querySelector(`tr[data-i="${i}"]`)?.classList.add('on');
  },
  onRange: () => renderRange(),
});

rows.addEventListener('pointerover', (e) => {
  const tr = e.target.closest('tr');
  if (tr) chart.setActive(Number(tr.dataset.i));
});
rows.addEventListener('pointerleave', () => chart.setActive(-1));

// --- figures ---------------------------------------------------------------

// Parts of a stats line, with a dot between them; text parts do not break inside, and a line
// breaks after a dot, not before it.
const joined = (parts) => parts.flatMap((part, i) => {
  let node = part;
  if (typeof part === 'string') {
    node = document.createElement('span');
    node.textContent = part;
  }
  return i ? ['\u00a0· ', node] : [node];
});

const decimals = (v) => Math.min(6, String(v).includes('e') ? 6 : (String(v).split('.')[1] || '').length);

// For two or more values: the change from the first to the last, as a difference and as a
// percentage of the first, then the sum, average, lowest and highest. The difference and the sum
// are rounded to the values' own decimals, the average to one more (none more from 1,000 up).
function summary(points) {
  const vs = points.map((p) => p.v);
  const dec = Math.max(...vs.map(decimals));
  const num = (digits, more) => new Intl.NumberFormat(undefined, { maximumFractionDigits: digits, ...more });
  const first = vs[0], diff = vs[vs.length - 1] - first;
  let change = num(dec, { signDisplay: 'exceptZero' }).format(diff);
  if (first !== 0) change += ` (${num(1, { style: 'percent', signDisplay: 'exceptZero' }).format(diff / Math.abs(first))})`;
  const sum = vs.reduce((a, b) => a + b, 0), avg = sum / vs.length;
  return [
    `change ${change}`,
    `sum ${num(dec).format(sum)}`,
    `avg ${num(Math.abs(avg) >= 1000 ? dec : Math.min(dec + 1, 2)).format(avg)}`,
    `min ${formatValue(Math.min(...vs))}`,
    `max ${formatValue(Math.max(...vs))}`,
  ];
}

const dayRange = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
const timeRange = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
function rangeLabel(a, b) {
  const f = new Date(a).toDateString() === new Date(b).toDateString() ? timeRange : dayRange;
  return f.formatRange ? f.formatRange(a, b) : `${f.format(a)} – ${f.format(b)}`;
}

// The line under the graph's figures: the same figures for the range selected on the graph, or
// how to select one. The table marks the values in the range.
const rangeLine = $('range');
const clearRange = document.createElement('button');
clearRange.type = 'button';
clearRange.className = 'linkish';
clearRange.textContent = 'Clear';
clearRange.addEventListener('click', () => { chart.anchor = null; chart.setRange(null); });

function renderRange() {
  const points = chart.points, r = chart.range;
  const inRange = (p) => !!r && p.t >= r.a && p.t <= r.b;
  for (const tr of rows.children) tr.classList.toggle('in', inRange(points[tr.dataset.i]));
  rangeLine.hidden = points.length < 2;
  rangeLine.classList.toggle('idle', !r);
  if (!r) {
    rangeLine.textContent = 'Drag across the graph to select a range.';
    return;
  }
  const picked = points.filter(inRange);
  const when = document.createElement('span');
  when.className = 'when';
  when.textContent = rangeLabel(r.a, r.b);
  const parts = [when, `${picked.length} ${picked.length === 1 ? 'value' : 'values'}`];
  if (picked.length > 1) parts.push(...summary(picked));
  rangeLine.replaceChildren(...joined(parts), ' ', clearRange);
}

// --- graph height ------------------------------------------------------------
// Dragging the handle under the graph sets its height, saved in this browser at once.
// Double-click resets it to fit the window again.

const HEIGHT = 'charted.height';
const MIN_H = 200, MAX_H = 2000;
const chartBox = $('chart'), grip = $('resize');
const chartHeight = () => chartBox.getBoundingClientRect().height;

// h null: back to the height that fits the window. keep: save it (or forget it, for null).
function setHeight(h, keep) {
  if (h !== null) h = Math.round(Math.min(MAX_H, Math.max(MIN_H, h)));
  if (h === null) chartBox.style.removeProperty('height');
  else chartBox.style.height = `${h}px`;
  if (keep) {
    if (h === null) localStorage.removeItem(HEIGHT);
    else localStorage.setItem(HEIGHT, String(h));
  }
  grip.setAttribute('aria-valuenow', String(Math.round(chartHeight())));
}

const savedHeight = Number(localStorage.getItem(HEIGHT));
if (savedHeight) setHeight(savedHeight, false);

grip.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  e.preventDefault();
  grip.setPointerCapture(e.pointerId);
  const y0 = e.clientY, h0 = chartHeight();
  const drag = new AbortController();
  grip.classList.add('dragging');
  document.body.classList.add('resizing');
  grip.addEventListener('pointermove', (ev) => setHeight(h0 + ev.clientY - y0, false), { signal: drag.signal });
  const end = () => {
    drag.abort();
    grip.classList.remove('dragging');
    document.body.classList.remove('resizing');
    setHeight(chartHeight(), true);
  };
  grip.addEventListener('pointerup', end, { signal: drag.signal });
  grip.addEventListener('pointercancel', end, { signal: drag.signal });
});
grip.addEventListener('dblclick', () => setHeight(null, true));
grip.addEventListener('focus', () => grip.setAttribute('aria-valuenow', String(Math.round(chartHeight()))));
grip.addEventListener('keydown', (e) => {
  const step = e.shiftKey ? 100 : 20;
  const to = { ArrowUp: chartHeight() - step, ArrowDown: chartHeight() + step, Home: MIN_H, End: MAX_H }[e.key];
  if (to === undefined) return;
  e.preventDefault();
  setHeight(to, true);
});
// another tab changed it
window.addEventListener('storage', (e) => {
  if (e.key === HEIGHT) setHeight(e.newValue ? Number(e.newValue) : null, false);
});

let shownName;
function renderGraph() {
  $('no-graphs').hidden = !!current;
  $('graph').hidden = !current;
  $('add-section').hidden = !current;
  $('style-section').hidden = !current;
  // a range belongs to the graph it was selected on
  if (current?.name !== shownName) {
    shownName = current?.name;
    chart.range = null;
  }
  if (!current) return;

  const points = pointsOf(current);
  $('title').textContent = current.name;
  const parts = [`${points.length} ${points.length === 1 ? 'value' : 'values'}`];
  if (points.length) parts.push(`latest ${formatValue(points[points.length - 1].v)}`);
  if (points.length > 1) parts.push(...summary(points));
  $('stats').replaceChildren(...joined(parts));

  const chartBox = $('chart');
  chartBox.setAttribute('role', 'img');
  chartBox.setAttribute('aria-label', points.length
    ? `${current.name}: ${parts[0]} from ${formatDate(points[0].t)} to ${formatDate(points[points.length - 1].t)}. The table below lists them. Shift and the arrow keys select a range.`
    : `${current.name}: no values yet`);
  const zero = fromZero(current);
  chart.update(points, current.style, zero);

  for (const input of document.querySelectorAll('input[name="style"]')) input.checked = input.value === current.style;
  // it only changes the graph when every value is above zero
  const zeroBox = $('zero');
  zeroBox.checked = zero;
  zeroBox.disabled = !points.length || Math.min(...points.map((p) => p.v)) <= 0;
  $('zero-label').title = zeroBox.disabled ? 'For graphs whose values are all above zero.' : '';

  // Newest first; data-i is the point's index in the chart.
  rows.replaceChildren(...points.map((p, i) => {
    const tr = document.createElement('tr');
    tr.dataset.i = i;
    const cells = [formatDate(p.t), formatTime(p.t), formatValue(p.v)];
    cells.forEach((text, k) => {
      const td = document.createElement('td');
      td.textContent = text;
      if (k === 2) td.className = 'num';
      tr.appendChild(td);
    });
    const td = document.createElement('td');
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'del';
    del.textContent = 'Delete';
    del.setAttribute('aria-label', `Delete ${cells[2]} on ${cells[0]} at ${cells[1]}`);
    del.addEventListener('click', () => {
      current.values.delete(p.t);
      save();
      render();
    });
    td.appendChild(del);
    tr.appendChild(td);
    return tr;
  }).reverse());
  renderRange();
}

// --- graph list -----------------------------------------------------------

function renderList() {
  const examples = exampleNames(), loose = notZero();
  const anyExamples = graphs.some((g) => examples.includes(g.name));
  $('remove-examples').hidden = !anyExamples;
  // offered only while it would add something
  $('try-example').hidden = anyExamples || EXAMPLE_NAMES.every((n) => graphs.some((g) => g.name === n));
  $('graphs').replaceChildren(...graphs.map((g) => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    if (g === current) b.setAttribute('aria-current', 'true');
    const points = pointsOf(g);
    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = g.name;
    const latest = document.createElement('span');
    latest.className = 'latest';
    latest.textContent = points.length ? formatValue(points[points.length - 1].v) : '';
    b.append(name, sparkline(points, g.style, !loose.includes(g.name)), latest);
    b.addEventListener('click', () => select(g));
    li.appendChild(b);
    return li;
  }));
}

function render() {
  $('export').disabled = !graphs.length;
  renderList();
  renderGraph();
  checkAdd();
  disarmDelete();
}

// --- new graph ------------------------------------------------------------

const newName = $('new-name');
function checkName() {
  const name = newName.value.trim();
  const taken = graphs.some((g) => g.name === name);
  $('create').disabled = !name || taken;
  $('name-note').hidden = !taken;
}
newName.addEventListener('input', checkName);
$('new-graph').addEventListener('submit', (e) => {
  e.preventDefault();
  checkName();
  if ($('create').disabled) return;
  // Same as the app: a new graph starts in a random style.
  const style = graphs.length
    ? STYLES[Math.floor(Math.random() * STYLES.length)]
    : STYLES[1 + Math.floor(Math.random() * 2)];
  const g = { name: newName.value.trim(), style, values: new Map() };
  graphs.push(g);
  save();
  setFromZero(g.name, true);
  newName.value = '';
  checkName();
  select(g);
  $('value').focus();
});

// --- add a value ----------------------------------------------------------

const when = $('when'), value = $('value');
let whenEdited = false;

const pad = (n) => String(n).padStart(2, '0');
function setNow() {
  const d = new Date();
  when.value = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  whenEdited = false;
  checkAdd();
}

function whenMs() {
  const m = /^(\d{4,6})-(\d\d)-(\d\d)T(\d\d):(\d\d)/.exec(when.value);
  return m ? new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5]).getTime() : NaN;
}

function checkAdd() {
  const t = whenMs();
  const ok = current && Number.isFinite(t) && value.value.trim() !== '' && Number.isFinite(Number(value.value));
  $('add-btn').disabled = !ok;
  $('overwrite').hidden = !(current && Number.isFinite(t) && current.values.has(t));
}

when.addEventListener('input', () => { whenEdited = true; checkAdd(); });
value.addEventListener('input', checkAdd);
$('now').addEventListener('click', setNow);
// Keep "now" current while the page sits open, unless a time was picked on purpose.
const refreshNow = () => { if (!whenEdited && document.visibilityState === 'visible') setNow(); };
document.addEventListener('visibilitychange', refreshNow);
window.addEventListener('focus', refreshNow);
setInterval(refreshNow, 30e3);

$('add').addEventListener('submit', (e) => {
  e.preventDefault();
  checkAdd();
  if ($('add-btn').disabled) return;
  current.values.set(whenMs(), Number(value.value));
  save();
  value.value = '';
  if (!whenEdited) setNow();
  render();
  value.focus();
});

// --- style ----------------------------------------------------------------

for (const input of document.querySelectorAll('input[name="style"]')) {
  input.addEventListener('change', () => {
    if (!current || !input.checked) return;
    current.style = input.value;
    save();
    render();
  });
}

$('zero').addEventListener('change', (e) => {
  if (!current) return;
  setFromZero(current.name, e.target.checked);
  render();
});

// --- delete graph: press twice ------------------------------------------

const delGraph = $('delete-graph');
let armTimer = 0;
function disarmDelete() {
  clearTimeout(armTimer);
  delGraph.classList.remove('armed');
  delGraph.textContent = 'Delete graph';
}
delGraph.addEventListener('click', () => {
  if (!current) return;
  if (!delGraph.classList.contains('armed')) {
    delGraph.classList.add('armed');
    delGraph.textContent = 'Press again to delete';
    armTimer = setTimeout(disarmDelete, 4000);
    return;
  }
  const i = graphs.indexOf(current);
  graphs.splice(i, 1);
  save();
  setExamples(exampleNames().filter((n) => n !== current.name));
  setFromZero(current.name, true);
  select(graphs[Math.min(i, graphs.length - 1)] || null);
  if (!current) newName.focus();
});

// --- examples -------------------------------------------------------------

$('remove-examples').addEventListener('click', () => {
  const examples = exampleNames();
  graphs = graphs.filter((g) => !examples.includes(g.name));
  localStorage.removeItem(EXAMPLES);
  setNotZero(notZero().filter((n) => !examples.includes(n)));
  save();
  select(graphs.includes(current) ? current : graphs[0] || null);
  if (!current) newName.focus();
});

for (const id of ['load-examples', 'try-example']) $(id).addEventListener('click', () => select(addExamples()));

// --- backup ---------------------------------------------------------------

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

$('export').addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([serialize(graphs)], { type: 'text/plain' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'data.txt';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

// Adds the graphs in a backup file. Graphs with a name already here get the file's values
// added to them.
function importText(fileName, text) {
  const incoming = parse(text);
  const note = $('file-note');
  if (!incoming.length) {
    note.textContent = `No graphs found in ${fileName}.`;
    return;
  }
  let added = 0, count = 0;
  for (const g of incoming) {
    const have = graphs.find((h) => h.name === g.name);
    if (have) for (const [t, v] of g.values) have.values.set(t, v);
    else { graphs.push(g); added++; }
    count += g.values.size;
  }
  save();
  note.textContent = `From ${fileName}: ${plural(added, 'new graph')}, ${plural(count, 'value')}.`;
  select(current || graphs[0]);
}

$('import').addEventListener('click', () => $('import-file').click());
$('import-file').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  importText(file.name, await file.text());
});

// Another tab changed the data.
window.addEventListener('storage', (e) => {
  if (e.key === EXAMPLES) renderList();
  if (e.key === NOT_ZERO) render();
  if (e.key !== KEY) return;
  const name = current?.name;
  graphs = parse(e.newValue || '');
  current = graphs.find((g) => g.name === name) || graphs[0] || null;
  render();
});

setNow();
render();
// Show the page once the fonts are in too, so its text does not change font right after; wait at
// most 400 ms for them.
Promise.race([document.fonts.ready, new Promise((done) => setTimeout(done, 400))]).then(() => {
  document.body.classList.remove('booting');
  if (!current) newName.focus();
});
