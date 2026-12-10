import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import catalog from "../database/catalog.json" with { type: "json" };

const base = process.env.DOGI_TEST_URL || "http://127.0.0.1:8090";
if (!["127.0.0.1", "localhost"].includes(new URL(base).hostname))
  throw Error("Tests require a local sandbox");
async function request(route, body, headers = {}) {
  const r = await fetch(base + "/api/index.php?r=" + route, {
    method: body ? "POST" : "GET",
    body: body ? JSON.stringify(body) : undefined,
    headers: { "Content-Type": "application/json", ...headers },
  });
  return { code: r.status, data: await r.json() };
}
const payload = () => ({
  customer: {
    name: "Тест",
    phone: "+70000000000",
    email: "test@example.invalid",
    city: "Тест",
    pet: "Тест",
    pickup: "sandbox-center",
  },
  items: { "dogi.01": 1 },
  expectedTotal: 3990,
  consent: true,
  utm: { utm_source: "qa" },
});
test("Каталог API соответствует трём боксам, составу и ценам", async () => {
  const { data, code } = await request("products");
  assert.equal(code, 200);
  assert.deepEqual(
    data.map(({ available, ...p }) => p),
    catalog,
  );
  assert.deepEqual(
    data.map((p) => p.treats.length),
    [5, 8, 10],
  );
});
test("Оформление, повторный запрос, авторизация статуса и возврат резерва", async () => {
  const key = randomUUID(),
    headers = { "Idempotency-Key": key },
    input = payload();
  const before = (await request("products")).data[0].available;
  const results = await Promise.all([
    request("orders", input, headers),
    request("orders", input, headers),
  ]);
  const a = results[0].data;
  for (const r of results) {
    assert.equal(r.code, 201);
    assert.equal(r.data.id, a.id);
  }
  const auth = { Authorization: "Bearer " + a.token };
  assert.equal(
    (
      await request(
        "orders",
        { ...input, customer: { ...input.customer, pet: "Другой" } },
        headers,
      )
    ).code,
    409,
  );
  assert.equal((await request("products")).data[0].available, before - 1);
  assert.equal((await request("status&id=" + a.id)).code, 404);
  assert.equal(
    (await request("status&id=" + a.id, null, auth)).data.status,
    "pending",
  );
  const cancelled = { id: a.id, result: "test_declined" };
  for (let i = 0; i < 2; i++)
    assert.equal(
      (await request("simulate", cancelled, auth)).data.status,
      "test_declined",
    );
  assert.equal((await request("products")).data[0].available, before);
  assert.equal(
    (await request("simulate", { ...cancelled, result: "test_paid" }, auth))
      .code,
    409,
  );
});
test("Сервер проверяет сумму, количество и контакты", async () => {
  for (const [patch, code] of [
    [{ expectedTotal: 1 }, 409],
    [{ items: { "dogi.02": -1 } }, 422],
    [{ items: { other: 1 } }, 422],
    [{ customer: {} }, 422],
    [{ consent: false }, 422],
  ]) {
    assert.equal(
      (
        await request(
          "orders",
          { ...payload(), ...patch },
          { "Idempotency-Key": randomUUID() },
        )
      ).code,
      code,
    );
  }
});
test("У webhook обязательна действительная подпись", async () => {
  assert.equal(
    (await request("webhook/sandbox", { result: "test_paid" })).code,
    403,
  );
});
