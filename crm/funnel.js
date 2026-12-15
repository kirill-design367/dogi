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
