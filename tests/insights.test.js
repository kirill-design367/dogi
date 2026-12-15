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
