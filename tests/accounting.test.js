import test from "node:test";
import assert from "node:assert/strict";
import {
  occurrences,
  totals,
  estimate,
  quantity,
  displayAmount,
  baseAmount,
} from "../crm/accounting.js";
test("Месячное повторение сохраняет исходный день после февраля и останавливается", () => {
  const entry = { starts: "2024-01-31", monthly: true, ends: "2024-03-31" };
  assert.deepEqual(
    occurrences([entry], "2024-01-01", "2024-04-30").map((e) => e.date),
    ["2024-03-31", "2024-02-29", "2024-01-31"],
  );
});
test("Приход влияет на деньги один раз, прибыль использует снимок себестоимости", () => {
  const day = "2026-12-14";
  const data = {
    purchases: [{ day, cents: 50000 }],
    expenses: [{ starts: day, cents: 10000 }],
    losses: [{ day, cents: 3000 }],
  };
  const rows = [{ total: 1200, cost: 350 }];
  const t = totals(data, rows, day, day);
  assert.equal(t.flow, 600);
  assert.equal(t.gross, 850);
  assert.equal(t.net, 720);
  assert.equal(totals(data, [{ total: 1200 }], day, day).net, null);
  assert.equal(
    estimate(
      { 1: 50 },
      [
        {
          id: 1,
          name: "Продукт",
          free: 120,
          lots: [{ quantity: 120, reserved: 0, cents: 9000, initial: 120 }],
        },
      ],
      day,
    ).cost,
    37.5,
  );
});

test("Вес хранится в граммах, точность — один грамм", () => {
  for (const grams of [0, 1, 70, 1001, 1249, 99999999]) {
    assert.equal(baseAmount(displayAmount(grams, "кг"), "кг"), grams);
  }
  assert.equal(quantity(1, "кг"), "0,001 кг");
  assert.equal(quantity(-1249, "кг"), "-1,249 кг");
  assert.equal(quantity(10, "шт"), "10 шт");
  assert.throws(() => baseAmount("0.0001", "кг"));
  assert.throws(() => baseAmount("0.5", "г"));
});
