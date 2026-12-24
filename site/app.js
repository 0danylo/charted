import { Chart, sparkline, formatValue, formatDate, formatTime } from './chart.js';
import { exampleGraphs } from './examples.js';

// Saved in the same text format as the app's data.txt: a "<name> <style>" line, one
// "<milliseconds> <value>" line per value, and a blank line after each graph.
const KEY = 'charted.data';
const SELECTED = 'charted.selected';
const EXAMPLES = 'charted.examples';   // names of the example graphs, while they are here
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

let graphs = parse(localStorage.getItem(KEY) || '');
// A first visit starts with example graphs so there is something to look at.
if (localStorage.getItem(KEY) === null) addExamples();
let current = graphs.find((g) => g.name === localStorage.getItem(SELECTED)) || graphs[0] || null;

function addExamples() {
  const examples = exampleGraphs();
  graphs.push(...examples);
  markExamples(examples.map((g) => g.name));
  save();
}

function markExamples(names) {
  localStorage.setItem(EXAMPLES, JSON.stringify([...new Set([...exampleNames(), ...names])]));
}

function exampleNames() {
  try {
    return JSON.parse(localStorage.getItem(EXAMPLES)) || [];
  } catch {
    return [];
  }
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
});

rows.addEventListener('pointerover', (e) => {
  const tr = e.target.closest('tr');
  if (tr) chart.setActive(Number(tr.dataset.i));
});
rows.addEventListener('pointerleave', () => chart.setActive(-1));

function renderGraph() {
  $('no-graphs').hidden = !!current;
  $('graph').hidden = !current;
  $('add-section').hidden = !current;
  $('style-section').hidden = !current;
  if (!current) return;

  const points = pointsOf(current);
  $('title').textContent = current.name;
  const parts = [`${points.length} ${points.length === 1 ? 'value' : 'values'}`];
  if (points.length) parts.push(`latest ${formatValue(points[points.length - 1].v)}`);
  if (points.length > 1) {
    const vs = points.map((p) => p.v);
    parts.push(`low ${formatValue(Math.min(...vs))}`, `high ${formatValue(Math.max(...vs))}`);
  }
  $('stats').replaceChildren(...parts.flatMap((text, i) => {
    const span = document.createElement('span');
    span.textContent = text;
    return i ? [' · ', span] : [span];
  }));

  const chartBox = $('chart');
  chartBox.setAttribute('role', 'img');
  chartBox.setAttribute('aria-label', points.length
    ? `${current.name}: ${parts[0]} from ${formatDate(points[0].t)} to ${formatDate(points[points.length - 1].t)}. The table below lists them.`
    : `${current.name}: no values yet`);
  chart.update(points, current.style);

  for (const input of document.querySelectorAll('input[name="style"]')) input.checked = input.value === current.style;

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
}

// --- graph list -----------------------------------------------------------

function renderList() {
  const examples = exampleNames();
  const anyExamples = graphs.some((g) => examples.includes(g.name));
  if (examples.length && !anyExamples) localStorage.removeItem(EXAMPLES);
  $('examples-note').hidden = !anyExamples;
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
    b.append(name, sparkline(points, g.style), latest);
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
  select(graphs[Math.min(i, graphs.length - 1)] || null);
  if (!current) newName.focus();
});

// --- examples -------------------------------------------------------------

$('remove-examples').addEventListener('click', () => {
  const examples = exampleNames();
  graphs = graphs.filter((g) => !examples.includes(g.name));
  localStorage.removeItem(EXAMPLES);
  save();
  select(graphs.includes(current) ? current : graphs[0] || null);
  if (!current) newName.focus();
});

$('load-examples').addEventListener('click', () => {
  addExamples();
  select(graphs[0]);
});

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
// added to them. The example file goes through the same steps, except that it never adds to a
// graph of yours, and the graphs it brings in count as examples, so Remove examples clears them.
function importText(fileName, text, example = false) {
  let incoming = parse(text);
  if (example) {
    const ex = exampleNames();
    incoming = incoming.filter((g) => ex.includes(g.name) || !graphs.some((h) => h.name === g.name));
  }
  const note = $('file-note');
  if (!incoming.length) {
    note.textContent = `No graphs found in ${fileName}.`;
    return;
  }
  let added = 0, count = 0, first = null;
  const names = [];
  for (const g of incoming) {
    let have = graphs.find((h) => h.name === g.name);
    if (have) for (const [t, v] of g.values) have.values.set(t, v);
    else { graphs.push(g); added++; have = g; names.push(g.name); }
    first ||= have;
    count += g.values.size;
  }
  if (example) markExamples(names);
  save();
  note.textContent = `From ${fileName}: ${plural(added, 'new graph')}, ${plural(count, 'value')}.`;
  select(example ? first : current || graphs[0]);
}

$('import').addEventListener('click', () => $('import-file').click());
$('import-file').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  importText(file.name, await file.text());
});

// The example is written out in the backup format first, so it tests the same reading code.
$('import-example').addEventListener('click', () => importText('example.txt', serialize(exampleGraphs()), true));

// Another tab changed the data.
window.addEventListener('storage', (e) => {
  if (e.key === EXAMPLES) renderList();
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
