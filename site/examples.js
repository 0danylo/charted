// Made-up graphs: a first visit starts with them, and "Try an example" brings them back. They
// count back from today, so they always end near the present.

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

  // How well you slept, out of 10, noted each morning for the last month, except for a week away.
  const sleep = graph('Sleep quality', 'lineWithPoints');
  for (let i = 30; i >= 0; i--) {
    if ((i <= 18 && i >= 12) || r() < 0.1) continue;
    put(sleep, at(i, 7, 8.5), clamp(roundTo(7.2 + 0.6 * Math.sin(i / 3.3) + noise(1.6), 0.25), 4.5, 9.5));
  }

  // A balance that changes on paydays and the odd big expense.
  const savings = graph('Savings acct', 'step');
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

  // Steps each evening for two months, more on weekends, none for the nine days the phone was
  // broken.
  const steps = graph('Steps', 'line');
  for (let i = 60; i >= 0; i--) {
    if ((i <= 38 && i >= 30) || r() < 0.1) continue;
    const t = at(i, 21, 23), weekend = [0, 6].includes(new Date(t).getDay());
    put(steps, t, Math.max(900, Math.round(7200 + (weekend ? 2600 : 0) + noise(5200))));
  }

  return [steps, sleep, savings];
}
