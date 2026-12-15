import { shiftDay } from "./funnel.js";
export const segments = {
  prospect: "Без покупок",
  first: "Первая покупка",
  repeat: "Две покупки",
  regular: "Постоянные · 3+",
};

export const groups = {
  activeLead: "Открытая заявка",
  secondDue: "Пора за вторым боксом",
  dueAgain: "Пора предложить повтор",
  risk: "Без покупок 60–89 дней",
  dormant: "Без покупок 90+ дней",
  missed: "Нет второй покупки за 60 дней",
  follow: "Связаться сегодня",
  pets: "С питомцами",
};

const moscowDay = (time) =>
  new Date(Date.parse(time.replace(" ", "T") + "Z") + 10800000)
    .toISOString()
    .slice(0, 10);
const gap = (start, end) => (Date.parse(end) - Date.parse(start)) / 86400000;

// Frequency, recency and lifetime spend come from the same paid order history.
// Recompute on each CRM snapshot so cancellations and manual reminders take effect.
export function segmentCustomers(clients, orders, today, leads = []) {
  const result = Object.fromEntries(
    clients.map((c) => [
      c.id,
      { ...c, sales: 0, spent: 0, segment: "prospect" },
    ]),
  );
  for (const lead of leads) {
    const c = result[lead.customer];
    if (
      c &&
      ["new", "working"].includes(lead.stage) &&
      (!c.activeLead || c.activeLead.date < lead.date)
    )
      c.activeLead = lead;
  }
  for (const o of orders) {
    const c = result[o.customer];
    if (!c || o.test || o.stage === "cancelled") continue;
    if (o.payment === "pending") c.pending = true;
    if (o.payment !== "paid") continue;
    c.sales++;
    c.spent += Number(o.total || 0);
    if (!c.lastSale || o.date > c.lastSale) c.lastSale = o.date;
    const date = moscowDay(o.date);
    if (
      !c.firstSale ||
      o.date < c.firstSale ||
      (o.date === c.firstSale && String(o.id) < String(c.firstId))
    ) {
      c.firstSource = o.source || "unknown";
      c.firstSale = o.date;
      c.firstId = o.id;
      c.secondDay = c.firstDay;
      c.firstDay = date;
    } else if (!c.secondDay || date < c.secondDay) c.secondDay = date;
  }
  for (const c of Object.values(result)) {
    if (c.sales) {
      c.segment = c.sales >= 3 ? "regular" : c.sales === 2 ? "repeat" : "first";
      c.lastDay = moscowDay(c.lastSale);
      c.idle = gap(c.lastDay, today);
      c.risk = c.idle >= 60 && c.idle < 90;
      c.dormant = c.idle >= 90;
      c.nextSale = c.reminder || shiftDay(c.lastDay, 30);
      c.dueAgain = c.nextSale <= today && !c.pending && !c.activeLead;
      c.secondDue = c.sales === 1 && c.dueAgain;
      c.mature = gap(c.firstDay, today) >= 60;
      c.returned60 =
        c.mature && !!c.secondDay && gap(c.firstDay, c.secondDay) <= 60;
      c.missed = c.mature && !c.returned60;
    }
    c.follow = !!(c.dueAgain || (c.reminder && c.reminder <= today));
    c.action = c.activeLead
      ? "Обработать заявку"
      : c.pending
        ? "Проверить оплату заказа"
        : c.reminder
          ? "Связаться по напоминанию"
          : !c.sales
            ? "Уточнить интерес и подобрать бокс"
            : !c.dueAgain
              ? "Запланирован повторный контакт"
              : c.dormant
                ? "Узнать причину перерыва"
                : c.risk
                  ? "Уточнить, подошёл ли прошлый бокс"
                  : c.secondDue
                    ? "Предложить второй бокс"
                    : "Предложить повторный заказ";
    c.contactDay = c.pending || c.activeLead ? null : c.reminder || c.nextSale;
  }
  return result;
}

export function inGroup(c, filter) {
  if (!filter) return true;
  if (filter === "pets") return c.pets.length > 0;
  if (Object.hasOwn(segments, filter)) return c.segment === filter;
  return Object.hasOwn(groups, filter) && Boolean(c[filter]);
}

export function retention(customers) {
  const mature = customers.filter((c) => c.mature);
  const returned = mature.filter((c) => c.returned60).length;
  return {
    total: mature.length,
    returned,
    rate: mature.length ? (100 * returned) / mature.length : null,
  };
}

export function retentionBySource(customers) {
  const groups = new Map();
  for (const c of customers) {
    if (!c.mature) continue;
    if (!groups.has(c.firstSource)) groups.set(c.firstSource, []);
    groups.get(c.firstSource).push(c);
  }
  return Array.from(groups, ([source, buyers]) => ({
    source,
    ...retention(buyers),
  })).sort((a, b) => b.total - a.total);
}

export function periodPurchases(sales, hasPrior) {
  const buyers = new Set(),
    returning = new Set();
  let repeatOrders = 0,
    repeatRevenue = 0;
  for (const o of [...sales].sort(
    (a, b) =>
      a.date.localeCompare(b.date) || String(a.id).localeCompare(String(b.id)),
  )) {
    if (hasPrior.has(o.customer) || buyers.has(o.customer)) {
      returning.add(o.customer);
      repeatOrders++;
      repeatRevenue += o.total;
    }
    buyers.add(o.customer);
  }
  return {
    newBuyers: [...buyers].filter((id) => !hasPrior.has(id)).length,
    returning: returning.size,
    repeatOrders,
    repeatRevenue,
  };
}
