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

  // Weigh-ins most mornings, slowly going down.
  const weight = graph('Weight', 'line');
  for (let i = 150; i >= 0; i--) {
    if (r() < 0.2) continue;
    put(weight, at(i, 6.75, 8.25), roundTo(178.5 + 8.5 * (i / 150) ** 0.9 + 0.8 * Math.sin(i / 11) + noise(0.9), 0.1));
  }

  // Hours slept, noted each morning for the last month.
  const sleep = graph('Sleep', 'lineWithPoints');
  for (let i = 30; i >= 0; i--) {
    put(sleep, at(i, 7, 8.5), clamp(roundTo(7.2 + 0.6 * Math.sin(i / 3.3) + noise(1.6), 0.25), 4.5, 9.5));
  }

  // A 1 to 5 rating on some evenings.
  const mood = graph('Mood', 'points');
  for (let i = 75; i >= 0; i--) {
    if (r() < 0.5) continue;
    put(mood, at(i, 18, 22), clamp(Math.round(3.4 + 0.9 * Math.sin(i / 8) + noise(2)), 1, 5));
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
