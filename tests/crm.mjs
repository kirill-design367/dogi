// Integration tests on the dedicated local or CI sandbox only.
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
const origin = "http://127.0.0.1:8091";
const path = process.argv[2];
const newPass = () => randomBytes(21).toString("hex");
const account = () => {
  let session = "",
    csrf = "";
  return async (r, body, code = 200, custom = {}) => {
    const res = await fetch(origin + "/index.php?r=" + r, {
      method: body ? "POST" : "GET",
      headers: {
        "Content-Type": "application/json",
        Origin: origin,
        "X-Crm-Csrf": csrf,
        Cookie: session,
        ...custom,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.headers.get("set-cookie"))
      session = res.headers.get("set-cookie").split(";")[0];
    const data = await res.json();
    assert.equal(res.status, code, r + ": " + (data.error || res.status));
    if (data.me) csrf = data.me.csrf;
    return data;
  };
};
const owner = account(),
  admin = account();
await owner("state", null, 401);
let password = readFileSync(path, "utf8").trim();
await owner("login", { role: "owner", password });
if ((await owner("state")).me.change) {
  await owner("client", {}, 403);
  const next = newPass();
  await owner("password", { current: password, password: next });
  writeFileSync(path, next, { mode: 0o600 });
  password = next;
  await owner("state", null, 401);
  await owner("login", { role: "owner", password });
}
const initial = await owner("state");
assert.ok(initial.me.finance);
await owner("client", {}, 403, { "X-Crm-Csrf": "wrong" });
await owner("client", {}, 403, { Origin: "https://example.invalid" });
const temp = newPass(),
  adminSecret = newPass();
await owner("admin", { password: temp, enabled: false, finance: true });
await admin("login", { role: "admin", password: temp });
assert.equal((await admin("state")).me.change, false);
await admin("password", { current: temp, password: adminSecret }, 403);
await owner("admin", { password: adminSecret });
await admin("state", null, 401);
await admin("login", { role: "admin", password: temp }, 401);
await admin("login", { role: "admin", password: adminSecret });
const limited = await admin("state");
assert(
  !limited.me.finance && !limited.admin && !limited.audit && !limited.visits,
);
await admin("admin", { enabled: true, finance: true }, 403);
const client = {
  name: "Проверка",
  email: randomUUID() + "@example.invalid",
  phone: "+70001231234",
  city: "Москва",
};
const { id: customer } = await admin("client", client);
await admin("client", client, 409);
await admin("pet", { customer, pet: "Шарик", birthday: "2023-02-17" });
await admin("pet", { customer, pet: "Луна" });
const leadForm = {
  customer,
  key: randomUUID(),
  product: "dogi.02",
  source: "dm",
  stage: "new",
};
const { id: lead } = await admin("lead", leadForm);
assert.equal((await admin("lead", leadForm)).id, lead);
await admin("lead", { ...leadForm, id: lead, stage: "working" });
const payload = {
  lead,
  customer,
  key: randomUUID(),
  items: { "dogi.02": 1 },
  total: 6990,
  discount: 500,
  city: "Москва",
  pickup: "Тест",
};
const { id } = await admin("order", payload);
assert.equal((await admin("order", payload)).id, id);
await admin("order", { ...payload, key: randomUUID() }, 409);
const find = async () => (await admin("state")).orders.find((x) => x.id === id);
const o = await find();
assert.equal(o.total, 6490);
assert.equal(o.source, "dm");
assert.equal(o.payment, "pending");
await admin("fulfillment", { id, action: "confirmed", revision: 0 });
await admin("fulfillment", { id, action: "packing", revision: 1 }, 409);
await admin("simulate", { id });
await admin("fulfillment", { id, action: "packing", revision: 1 });
await admin("fulfillment", { id, action: "cancelled", revision: 2 });
await admin("fulfillment", { id, action: "cancelled", revision: 3 }, 409);
assert.equal((await find()).stage, "cancelled");
const stock = () => owner("state").then((s) => s.catalog[1].available);
assert.equal(await stock(), initial.catalog[1].available);
const shop = async (r, b, h = {}) => {
  const res = await fetch("http://127.0.0.1:8090/api/index.php?r=" + r, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...h },
    body: JSON.stringify(b),
  });
  assert.ok(res.ok);
  return res.json();
};
const visit = randomUUID().replaceAll("-", "");
const utm = {
  utm_source: "instagram",
  utm_medium: "bio",
  utm_campaign: randomUUID(),
};
for (const step of ["visit", "cart", "checkout", "cart", "visit"])
  await shop("visit", { ...utm, visit, step });
const web = await shop(
  "orders",
  {
    items: payload.items,
    expectedTotal: 6990,
    customer: { ...client, pet: "Луна", pickup: "sandbox-center" },
    utm,
    visit,
    consent: true,
  },
  { "Idempotency-Key": randomUUID() },
);
const after = await owner("state");
const live = after.orders.find((x) => x.id === web.id);
assert.equal(live.customer, customer);
assert.equal(live.source, "bio");
const row = after.journeys.find((j) => j.campaign === utm.utm_campaign);
assert.deepEqual(
  ["visits", "carts", "checkouts", "ordered", "paid"].map((k) =>
    Number(row[k]),
  ),
  [1, 1, 1, 1, 0],
);
assert.equal(live.utm.utm_campaign, utm.utm_campaign);
assert.equal((await admin("state")).journeys, undefined);
assert.equal(after.clients.find((c) => c.id === customer).pets.length, 2);
assert.ok(after.visits.some((x) => x.source === "bio"));
await admin("fulfillment", { id: web.id, action: "cancelled", revision: 0 });
assert.equal(await stock(), initial.catalog[1].available);
const { operations } = await import("./operations.mjs");
await operations({ owner, admin, customer, web });
await owner("admin", { password: newPass() });
await admin("state", null, 401);
await owner("logout", {});
await owner("state", null, 401);
console.log(
  "CRM: sessions, roles, CSRF, CRM/shop checkout, leads, identity, pets, UTM, stock and cancellation passed.",
);
