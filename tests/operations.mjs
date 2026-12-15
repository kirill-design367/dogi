import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
export async function operations({ owner, admin, customer, web }) {
  const save = (r, b, c = 200) => owner(r, { key: randomUUID(), ...b }, c);
  const state = () => owner("state");
  const today = new Date(Date.now() + 10800000).toISOString().slice(0, 10);
  for (const route of [
    "expense",
    "recipe",
    "connection",
    "review",
    "providerTest",
    "assistant",
  ])
    await admin(route, {}, 403);
  const post = await save("publication", {
    title: "Тест",
    stage: "idea",
    script: "Строка\nСтрока",
    date: today,
    views: 0,
    cents: 4321,
  });
  await save("importStats", { rows: [{ id: post.id, views: 18, likes: 3 }] });
  assert.equal(
    (await state()).posts.find((x) => x.id == post.id).stats.views,
    18,
  );
  const expense = {
    starts: today,
    cents: 50000,
    label: "Тест",
    monthly: true,
    category: "Аренда",
    key: randomUUID(),
  };
  const e = await save("expense", expense);
  assert.equal((await save("expense", expense)).id, e.id);
  await save("endExpense", { id: e.id });
  const base = "http://127.0.0.1:8090/api/index.php?r=";
  const reviews = () => fetch(base + "reviews").then((r) => r.json());
  const review = {
    customer,
    order: web.id,
    pet_name: "Рекс",
    body: "Тест",
    published: true,
  };
  await save("review", review, 422);
  await save(
    "review",
    {
      ...review,
      consent: true,
      upload: readFileSync("public/media/moment-0.webp").toString("base64"),
    },
    422,
  );
  const photo =
    "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/wAALCAAFAAUBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==";
  const pub = await save("review", { ...review, consent: true, upload: photo });
  assert.ok((await reviews()).some((v) => v.id == pub.id));
  const media = () => fetch(base + "reviewMedia&id=" + pub.id);
  assert.equal((await media()).status, 200);
  await save("review", {
    ...review,
    id: pub.id,
    revision: 1,
    published: false,
    consent: false,
  });
  assert.equal((await media()).status, 404);
  const hook = randomUUID();
  await save("connection", { service: "chatplace_api", secret: hook }, 422);
  await save(
    "connection",
    { service: "chatplace", secret: "cpk_" + hook },
    422,
  );
  await admin("connection", { service: "chatplace_api", secret: hook }, 403);
  await owner("providerTest", { service: "chatplace_api" }, 403);
  await save("connection", { service: "chatplace", secret: hook });
  const data = { event_id: randomUUID(), instagram: "dogi_test" };
  await owner("chatplace", data, 403);
  await owner(
    "chatplace",
    {
      event_id: randomUUID(),
      type: "stats",
      publication_id: post.id,
      starts: 17,
    },
    200,
    { "X-Dogi-Token": hook },
  );
  assert.equal(
    (await state()).posts.find((x) => x.id == post.id).stats.starts,
    17,
  );
  const n = (await state()).leads.length;
  for (let i = 0; i < 2; i++)
    await owner("chatplace", data, 200, { "X-Dogi-Token": hook });
  assert.equal((await state()).leads.length, n + 1);
  await save("connection", { service: "chatplace", disable: true });
  await save(
    "connection",
    { service: "bank", secret: randomUUID(), account: "production" },
    422,
  );
  const ingredient = {
    name: randomUUID(),
    category: "Тест",
    unit: "г",
    minimum: 90,
  };
  const id = Number((await save("material", ingredient)).id);
  const batch = { id, received: today, cents: 8000, qty: 80 };
  const big = await save("receipt", batch);
  await save("receipt", { ...batch, expires: today, cents: 2000, qty: 40 });
  await save("receipt", {
    ...batch,
    received: "2020-01-01",
    expires: "2020-01-02",
  });
  const initial = await state();
  const limited = await admin("state");
  assert(
    !limited.expenses &&
      limited.posts &&
      !limited.posts.some((p) => "cents" in p) &&
      !limited.reviews &&
      !limited.connections &&
      !limited.lots.some((x) => "cents" in x),
  );
  const adminPost = limited.posts.find((x) => x.id == post.id);
  await admin("publication", {
    ...adminPost,
    ...adminPost.stats,
    key: randomUUID(),
    stage: "shoot",
    cents: 9,
  });
  const updated = (await state()).posts.find((x) => x.id == post.id);
  assert.equal(updated.cents, 4321);
  assert.equal(updated.stage, "shoot");
  const skus = ["dogi.01", "dogi.02"];
  try {
    for (const sku of skus)
      await save("recipe", {
        sku,
        parts: { [id]: 70 },
        enabled: true,
        revision: initial.recipes[sku]?.revision || 0,
      });
    assert.equal((await state()).catalog[0].available, 1);
    const input = {
      customer,
      city: "Москва",
      source: "direct",
      pickup: "Тест",
      items: { "dogi.01": 1 },
      total: 3990,
    };
    await save(
      "order",
      { ...input, items: { "dogi.01": 1, "dogi.02": 1 }, total: 10980 },
      409,
    );
    const { id: order } = await save("order", input);
    await save("material", { ...ingredient, id, unit: "шт" }, 422);
    await save("material", { ...ingredient, id, unit: "кг" });
    const held = await state();
    assert.equal(held.materials.find((x) => x.id === id).unit, "кг");
    assert.equal(held.lots.find((x) => x.id == big.id).reserved, 30);
    assert.equal(held.recipes[skus[0]].parts[id], 70);
    assert.equal(held.catalog[1].available, 0);
    assert.equal(held.orders.find((x) => x.id === order).cost, 50);
    await save(
      "stock",
      { id: big.id, operation: "count", qty: 0, before: 80 },
      409,
    );
    await admin("fulfillment", { id: order, action: "cancelled", revision: 0 });
    assert.equal((await state()).catalog[1].available, 1);
    for (const consume of [false, true]) {
      const { id: oid } = await save("order", input);
      await admin("simulate", { id: oid });
      for (const [revision, action] of [
        "confirmed",
        "packing",
        "ready",
      ].entries())
        await admin("fulfillment", { id: oid, action, revision, consume });
      assert.equal((await state()).catalog[1].available, consume ? 0 : 1);
    }
    await save("stock", {
      id: big.id,
      operation: "count",
      qty: 44,
      before: 50,
    });
    await save("stock", { id: big.id, operation: "waste", qty: 2, before: 44 });
    assert.equal((await state()).lots.find((x) => x.id == big.id).quantity, 42);
  } finally {
    const end = await state();
    for (const sku of skus)
      await save("recipe", {
        sku,
        parts: initial.recipes[sku]?.parts || {},
        enabled: !!initial.recipes[sku]?.enabled,
        revision: end.recipes[sku]?.revision || 0,
      });
  }
  console.log(
    "Business: roles, reviews, consent, webhook, stats, FEFO, stock, cancellation, consumption, recurring expenses OK",
  );
}
