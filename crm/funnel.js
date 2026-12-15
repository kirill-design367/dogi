export function summarizeFunnel(rows) {
  return ["visits", "carts", "checkouts", "ordered", "paid"].map((key) =>
    rows.reduce((sum, r) => sum + Number(r[key]), 0),
  );
}
export function socialPeriod(history, dates, metric) {
  const byDate = new Map(history.map((r) => [r.day, r.metrics[metric]]));
  return dates.map((day) =>
    byDate.get(day)?.daily ? byDate.get(day).value : null,
  );
}

const oneDay = 86400000;
export const shiftDay = (d, n) =>
  new Date(Date.parse(d) + n * oneDay).toISOString().slice(0, 10);

export function reportDates(today, period, range) {
  const to =
    period === "custom"
      ? range[1]
      : period === "yesterday"
        ? shiftDay(today, -1)
        : today;
  const from =
    period === "custom"
      ? range[0]
      : period === "month"
        ? to.slice(0, 8) + "01"
        : shiftDay(to, 1 - (Number(period) || 1));
  const count = (Date.parse(to) - Date.parse(from)) / oneDay + 1;
  if (
    !Number.isInteger(count) ||
    count < 1 ||
    count > 366 ||
    to > today ||
    from < "2000-01-01"
  )
    return [];
  return Array.from({ length: count }, (_, i) => shiftDay(from, i));
}

// Keep snapshots, partial coverage, and non-additive unique reach distinct.
export function metricSummary(history, dates, key, remote) {
  const measured = socialPeriod(history, dates, key).filter((v) => v != null);
  const from = dates[0],
    to = dates.at(-1);
  const entries = history
    .filter((r) => r.day >= from && r.day <= to && r.metrics[key] != null)
    .sort((a, b) => b.day.localeCompare(a.day))
    .map((r) => r.metrics[key]);
  const exact = remote || entries.find((v) => v.from === from && v.to === to);
  if (exact)
    return {
      ...exact,
      kind: exact.rolling ? "snapshot" : "range",
      days: dates.length,
    };
  if (measured.length) {
    const average = key === "reach" && measured.length > 1;
    return {
      kind: average ? "average" : "sum",
      value:
        measured.reduce((a, b) => a + b, 0) / (average ? measured.length : 1),
      days: measured.length,
      at: entries.find((v) => v.daily)?.at,
    };
  }
  if (!entries.length) return null;
  return { ...entries[0], kind: "snapshot", days: 0 };
}
