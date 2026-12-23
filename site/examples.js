// Made-up graphs a first visit starts with, one in each style. They count back from today,
// so they always end near the present. The same seed gives the same shapes every time.

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const roundTo = (v, step) => Number((Math.round(v / step) * step).toFixed(2));
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export function exampleGraphs(now = Date.now()) {
  const r = rng(20261222);
  const noise = (size) => (r() + r() + r() - 1.5) * size;
  // daysAgo days before today at a random minute between two hours
  const at = (daysAgo, fromHour, toHour) => {
    const d = new Date(now);
    d.setDate(d.getDate() - daysAgo);
    const minutes = Math.floor(fromHour * 60 + r() * (toHour - fromHour) * 60);
    d.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
    return d.getTime();
  };
  const graph = (name, style) => ({ name, style, values: new Map() });
  const put = (g, t, v) => { if (t <= now) g.values.set(t, v); };

  // Weigh-ins slowly going down: once or twice a week at first, then most mornings, with three
  // weeks away in the middle.
  const weight = graph('Weight', 'line');
  const kg = (i) => roundTo(178.5 + 8.5 * (i / 150) ** 0.9 + 0.8 * Math.sin(i / 11) + noise(0.9), 0.1);
  for (let i = 150; i >= 100; i -= 3 + Math.floor(r() * 6)) put(weight, at(i, 6.75, 8.25), kg(i));
  for (let i = 99; i >= 0; i--) {
    if ((i <= 69 && i >= 48) || r() < 0.15) continue;
    put(weight, at(i, 6.75, 8.25), kg(i));
  }

  // Hours slept, noted each morning for the last month, except for a week away.
  const sleep = graph('Sleep', 'lineWithPoints');
  for (let i = 30; i >= 0; i--) {
    if ((i <= 18 && i >= 12) || r() < 0.1) continue;
    put(sleep, at(i, 7, 8.5), clamp(roundTo(7.2 + 0.6 * Math.sin(i / 3.3) + noise(1.6), 0.25), 4.5, 9.5));
  }

  // A 1 to 5 rating each evening in runs of a few days, with gaps of up to two weeks between.
  const mood = graph('Mood', 'points');
  for (let i = 75; i >= 0;) {
    for (let run = 3 + Math.floor(r() * 7); run > 0 && i >= 0; run--, i--) {
      put(mood, at(i, 18, 22), clamp(Math.round(3.4 + 0.9 * Math.sin(i / 8) + noise(2)), 1, 5));
    }
    i -= 2 + Math.floor(r() * 13);
  }

  // A balance that changes on paydays and the odd big expense.
  const savings = graph('Savings', 'step');
  let balance = 3200;
  for (let i = 365; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    if (d.getDate() === 1 || d.getDate() === 15) {
      balance += 520;
      put(savings, at(i, 9, 10), balance);
    } else if (r() < 0.02) {
      balance -= roundTo(200 + r() * 700, 5);
      put(savings, at(i, 12, 20), balance);
    }
  }

  return [weight, sleep, mood, savings];
}

// What "Import an example file" brings in: graphs not among the ones above, so importing adds
// new graphs. The same day gives the same values, so importing it twice merges into them.
export function exampleImport(now = Date.now()) {
  const r = rng(20261223);
  const noise = (size) => (r() + r() + r() - 1.5) * size;
  const at = (daysAgo, fromHour, toHour) => {
    const d = new Date(now);
    d.setDate(d.getDate() - daysAgo);
    const minutes = Math.floor(fromHour * 60 + r() * (toHour - fromHour) * 60);
    d.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
    return d.getTime();
  };
  const graph = (name, style) => ({ name, style, values: new Map() });
  const put = (g, t, v) => { if (t <= now) g.values.set(t, v); };

  // Steps each evening for two months, more on weekends, none for the nine days the phone was
  // broken.
  const steps = graph('Steps', 'line');
  for (let i = 60; i >= 0; i--) {
    if ((i <= 38 && i >= 30) || r() < 0.1) continue;
    const t = at(i, 21, 23), weekend = [0, 6].includes(new Date(t).getDay());
    put(steps, t, Math.max(900, Math.round(7200 + (weekend ? 2600 : 0) + noise(5200))));
  }

  // Cups of coffee on workdays only, so each weekend leaves a gap.
  const coffee = graph('Coffee', 'points');
  for (let i = 45; i >= 0; i--) {
    const t = at(i, 15, 18);
    if ([0, 6].includes(new Date(t).getDay())) continue;
    put(coffee, t, clamp(Math.round(2 + noise(2.6)), 0, 5));
  }

  // Books finished this year: some a week apart, some two months apart.
  const books = graph('Books read', 'step');
  let read = 0;
  for (let i = 330; i >= 0; i -= 5 + Math.floor(r() ** 1.5 * 60)) put(books, at(i, 20, 23), ++read);

  return [steps, coffee, books];
}
