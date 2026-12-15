import assert from "node:assert/strict";
import test from "node:test";
import { summarizeFunnel, socialPeriod } from "../crm/funnel.js";
import { segmentCustomers } from "../crm/customers.js";

test("Реальные продажи, напоминания и сегменты", () => {
  const first = {
    customer: 1,
    payment: "paid",
    date: "2026-11-01 21:01:00",
    stage: "done",
  };
  const orders = [
    first,
    { ...first, customer: 2 },
    { ...first, customer: 1, date: "2026-10-01 09:00:00" },
    { ...first, customer: 3, test: true },
    { ...first, customer: 3, stage: "cancelled" },
  ];
  const c = segmentCustomers(
    [{ id: 1 }, { id: 2, reminder: "2027-01-01" }, { id: 3 }],
    orders,
    "2026-12-02",
  );
  assert.equal(c[1].segment, "repeat");
  assert.equal(c[1].nextSale, "2026-12-02");
  assert.equal(c[1].dueAgain, true);
  assert.equal(c[2].segment, "first");
  assert.equal(c[2].dueAgain, false);
  assert.equal(c[3].segment, "prospect");
});
test("Общий счётчик и пропуск не попадают в дневной ряд как нули", () => {
  const dates = ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"];
  const history = [0, 100, 30].map((v, i) => ({
    day: dates[i],
    metrics: { views: { daily: i !== 1, value: v } },
  }));
  assert.deepEqual(socialPeriod(history, dates, "views"), [0, null, 30, null]);
  assert.deepEqual(
    summarizeFunnel([
      { visits: 10, carts: "5", checkouts: "3", ordered: "2", paid: "1" },
    ]),
    [10, 5, 3, 2, 1],
  );
});

import { reportDates, metricSummary } from "../crm/funnel.js";
import {
  inGroup,
  retention,
  retentionBySource,
  periodPurchases,
} from "../crm/customers.js";
test("Границы периодов, неизвестный интервал ChatPlace и неполные данные", () => {
  assert.deepEqual(reportDates("2024-03-01", "yesterday"), ["2024-02-29"]);
  assert.equal(reportDates("2026-01-03", "7")[0], "2025-12-28");
  assert.equal(reportDates("2026-12-14", "month").length, 14);
  assert.deepEqual(
    reportDates("2026-01-03", "custom", ["2026-01-03", "2026-01-01"]),
    [],
  );
  assert.deepEqual(reportDates("2026-01-03", "custom", ["", "2026-01-03"]), []);
  const dates = reportDates("2026-01-03", "custom", [
    "2026-01-01",
    "2026-01-03",
  ]);
  const history = dates.map((day, i) => ({
    day,
    metrics: {
      views: { daily: false, value: 138000 + i, at: day + " 00:00:00" },
      reach: { daily: i > 0, value: 10 * i },
      starts: { daily: i !== 1, value: i },
    },
  }));
  const views = metricSummary(history, dates, "views");
  assert.equal(views.kind, "snapshot");
  assert.equal(views.value, 138002);
  assert.equal(metricSummary(history, dates, "reach").value, 15);
  assert.equal(metricSummary(history, dates, "starts").days, 2);
  assert.equal(metricSummary(history, dates, "starts").value, 2);
  assert.equal(metricSummary(history, ["2025-01-02"], "views"), null);
  assert.equal(
    metricSummary(history, dates, "views", {
      from: dates[0],
      to: dates[2],
      value: 100,
    }).value,
    100,
  );
});
test("Сегмент, вторая покупка, отток и выручка с повторов", () => {
  const order = (customer, date, total = 50) => ({
    customer,
    date: date + " 11:00:00",
    payment: "paid",
    stage: "done",
    total,
  });
  const paid = [
    order(1, "2026-04-01", 300),
    order(1, "2026-01-01", 100),
    order(1, "2026-01-30", 200),
    order(2, "2026-01-31"),
    order(3, "2026-01-01"),
    order(4, "2026-03-01"),
    order(5, "2026-01-01"),
  ];
  paid[0].source = "dm";
  paid[1].source = "bio";
  const all = segmentCustomers(
    [1, 2, 3, 4, 5, 6].map((id) => ({ id })),
    paid,
    "2026-04-01",
    [{ customer: 5, stage: "new" }],
  );
  assert.equal(all[1].segment, "regular");
  assert.equal(all[1].spent, 600);
  assert.equal(all[1].idle, 0);
  assert(inGroup(all[2], "risk"));
  assert(inGroup(all[3], "dormant"));
  assert(inGroup(all[4], "secondDue"));
  assert(!inGroup(all[5], "secondDue"));
  assert(inGroup(all[5], "activeLead"));
  assert(inGroup(all[6], "prospect"));
  assert.deepEqual(retention(Object.values(all)), {
    total: 4,
    returned: 1,
    rate: 25,
  });
  assert.deepEqual(retentionBySource(Object.values(all)), [
    { source: "unknown", total: 3, returned: 0, rate: 0 },
    { source: "bio", total: 1, returned: 1, rate: 100 },
  ]);
  assert.deepEqual(periodPurchases(paid, new Set([4])), {
    newBuyers: 4,
    returning: 2,
    repeatOrders: 3,
    repeatRevenue: 550,
  });
});
