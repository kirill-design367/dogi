export const segments = {
  prospect: "Без покупок",
  first: "Первая покупка",
  repeat: "Повторные покупатели",
};

// The same Moscow business day as the sales dashboard.
export function segmentCustomers(clients, orders, today) {
  const result = Object.fromEntries(
    clients.map((c) => [c.id, { ...c, sales: 0, segment: "prospect" }]),
  );
  for (const order of orders) {
    const c = result[order.customer];
    if (
      !c ||
      order.test ||
      order.payment !== "paid" ||
      order.stage === "cancelled"
    )
      continue;
    c.segment = ++c.sales === 1 ? "first" : "repeat";
    if (!c.lastSale || order.date > c.lastSale) {
      c.lastSale = order.date;
      c.nextSale = new Date(
        Date.parse(order.date.replace(" ", "T") + "Z") +
          10800000 +
          30 * 86400000,
      )
        .toISOString()
        .slice(0, 10);
      c.dueAgain = (c.reminder || c.nextSale) <= today;
      if (c.reminder) c.nextSale = c.reminder;
    }
  }
  return result;
}
