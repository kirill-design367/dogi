// Inventory API quantities are always whole grams or pieces. kg is a display/input choice.
export function displayAmount(value, unit) {
  return unit === "кг" ? value / 1000 : Number(value);
}
export function baseAmount(value, unit) {
  const n = Number(value) * (unit === "кг" ? 1000 : 1);
  const whole = Math.round(n);
  if (!Number.isSafeInteger(whole) || Math.abs(n - whole) > 1e-6)
    throw new Error("Укажите целое число граммов или штук.");
  return whole;
}
export function quantity(value, unit) {
  return (
    displayAmount(value, unit).toLocaleString("ru-RU", {
      maximumFractionDigits: 3,
    }) + (unit ? " " + unit : "")
  );
}

// Cost is frozen by the server at reservation. All underlying cash entries are in kopecks.
export function occurrences(entries, start, end) {
  const rows = [];
  for (const entry of entries) {
    if (entry.starts > end) continue;
    const limit = entry.ends && entry.ends < end ? entry.ends : end;
    const [y, m, d] = entry.starts.split("-").map(Number);
    for (let i = 0; ; i++) {
      const last = new Date(Date.UTC(y, m + i, 0)).getUTCDate();
      const date = new Date(Date.UTC(y, m - 1 + i, Math.min(d, last)))
        .toISOString()
        .slice(0, 10);
      if (date > limit) break;
      if (date >= start) rows.push({ ...entry, date });
      if (!entry.monthly) break;
    }
  }
  return rows.sort((a, b) => b.date.localeCompare(a.date));
}
export function totals(data, sales, start, end) {
  const within = (x) => x.day >= start && x.day <= end;
  const sum = (rows) => rows.reduce((a, b) => a + Number(b.cents), 0) / 100;
  const entries = occurrences(data.expenses || [], start, end);
  const purchases = (data.purchases || []).filter(within);
  const loss = sum((data.losses || []).filter(within));
  const costs = sales.every((o) => o.cost != null)
    ? Math.round(sales.reduce((s, o) => s + o.cost, 0) * 100) / 100
    : null;
  const revenue = sales.reduce((s, o) => s + o.total, 0);
  const operating = sum(entries);
  return {
    revenue,
    costs,
    entries,
    loss,
    purchases,
    purchased: sum(purchases),
    operating,
    gross: costs == null ? null : revenue - costs,
    net: costs == null ? null : revenue - costs - operating - loss,
    flow: revenue - operating - sum(purchases),
  };
}
export function supplies(data, today) {
  return data.materials.map((m) => {
    const lots = data.lots.filter((l) => l.material === m.id);
    const sum = (fn) => lots.reduce((s, l) => s + fn(l), 0);
    const free = sum((l) =>
      l.expires && l.expires < today ? 0 : l.quantity - l.reserved,
    );
    return {
      ...m,
      lots,
      free,
      low: free <= m.minimum,
      onHand: sum((l) => l.quantity),
      reserved: sum((l) => l.reserved),
    };
  });
}
export function estimate(parts, materials, today) {
  let capacity = Infinity,
    cost = 0,
    limiter = "";
  for (const [id, n] of Object.entries(parts)) {
    const m = materials.find((x) => x.id === +id);
    const boxes = Math.floor(m.free / n);
    if (boxes < capacity) {
      capacity = boxes;
      limiter = m.name;
    }
    let needed = n;
    for (const lot of m.lots) {
      if (lot.expires && lot.expires < today) continue;
      const qty = Math.min(needed, lot.quantity - lot.reserved);
      cost += Math.round((lot.cents * qty) / lot.initial);
      needed -= qty;
      if (!needed) break;
    }
    if (needed) cost = NaN;
  }
  return {
    capacity: limiter ? capacity : null,
    limiter,
    cost: limiter && Number.isFinite(cost) ? cost / 100 : null,
  };
}
