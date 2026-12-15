import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(10000);
  await page.goto("http://127.0.0.1:8091/");
  await page.fill(
    "[name=password]",
    readFileSync(process.argv[2], "utf8").trim(),
  );
  await page.click("button.solid");
  await page.waitForSelector(".metrics");
  for (const width of [1440, 768, 320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  }
  const nav = (label) =>
    page.locator("nav button").filter({ hasText: label }).click();
  const d = page.locator("dialog");
  const field = (n, v) => d.locator("[name=" + n + "]").fill(v);
  const action = (label) => d.getByRole("button", { name: label }).click();
  const customer = "Тест " + Date.now();
  await nav("Заказы");
  await page.locator(".tabs").getByText("Заявки").click();
  await page.click(".heading .solid");
  await field("name", customer);
  await field("phone", "+7900" + String(Date.now()).slice(-7));
  await field("city", "Москва");
  await d.locator("[name=source]").selectOption("dm");
  await d.locator("[name=product]").selectOption("dogi.01");
  await action("Сохранить");
  const row = page.locator("button.lineRow").filter({ hasText: customer });
  await row.click();
  await action("Оформить заказ по заявке");
  await field("pickup", "Тест");
  await action("Создать заказ");
  await d.getByText("Черновик накладной · СДЭК").click();
  await d
    .locator(".dispatch")
    .getByText(/В СДЭК не передан/)
    .waitFor();
  await d.getByText("Черновик накладной · СДЭК").click();
  for (const step of [
    "Подтвердить заказ",
    "Провести тестовую оплату",
    "Начать сборку",
    "Заказ собран",
  ])
    await action(step);
  await d.getByLabel("Трек-номер для отправки").fill("demo-123");
  await action("Отметить отправленным");
  await action("Заказ получен");
  await d.getByText("Получен", { exact: true }).waitFor();
  await action("Закрыть");
  await nav("Клиенты");
  await page.locator(".groupTiles").getByText("Без покупок").click();
  await row.getByText(/Без покупок/).waitFor();
  await row.click();
  await action("Добавить");
  await field("pet", "Тест");
  await action("Сохранить");
  await d.getByText("Тест", { exact: true }).waitFor();
  await action("Закрыть");
  const click = (label) =>
    page.getByRole("button", { name: label, exact: true }).first().click();
  const save = async () => {
    await action("Сохранить");
    await d.waitFor({ state: "detached" });
  };
  await nav("Склад");
  await click("Позиция");
  const batchName = "Тубус " + Date.now();
  await field("name", batchName);
  await d.locator("[name=unit]").selectOption("шт");
  await field("category", "Тест");
  await save();
  await page.getByText(batchName, { exact: true }).click();
  await action("Приход");
  await field("qty", "12");
  await field("price", "125.15");
  await save();
  await page.getByText(batchName, { exact: true }).click();
  await d.getByText(/доступно 12/).waitFor();
  await action("Закрыть");
  const meat = "Мясо " + Date.now();
  const openMeat = () => page.getByText(meat, { exact: true }).click();
  await click("Позиция");
  await field("name", meat);
  await d.locator("[name=unit]").selectOption("кг");
  await field("category", "Сырьё");
  await field("minimum", "0.125");
  await save();
  await openMeat();
  await action("Приход");
  await d.getByLabel("Количество, кг").fill("1.251");
  await field("price", "1251");
  await save();
  await openMeat();
  await d.getByText(/доступно 1,251 кг/).waitFor();
  await d.getByRole("button", { name: /Партия №/ }).click();
  await field("qty", "0.001");
  await field("note", "Проверка");
  await save();
  await openMeat();
  await d.getByText(/доступно 1,25 кг/).waitFor();
  await action("Изменить");
  const unit = d.locator("[name=unit]");
  await unit.selectOption("г");
  assert.equal(await d.locator("[name=minimum]").inputValue(), "125");
  await unit.selectOption("кг");
  assert.equal(await d.locator("[name=minimum]").inputValue(), "0.125");
  await save();
  await click("Техкарты");
  await page.locator(".triptych button").first().click();
  await d.getByLabel(batchName, { exact: false }).fill("1");
  await d.getByText("12 шт.", { exact: true }).waitFor();
  await d.getByLabel(meat, { exact: false }).fill("0.125");
  await d.getByText("10 шт.", { exact: true }).waitFor();
  await action("Закрыть");
  await nav("Финансы");
  await click("Расход");
  await field("price", "42.15");
  await field("label", batchName);
  await save();
  await page.getByText(batchName, { exact: true }).first().waitFor();
  await nav("Контент");
  await click("Вчера");
  await click("Свои даты");
  await page.getByLabel("Начало периода").fill("2025-01-10");
  await page.getByLabel("Конец периода").fill("2025-01-09");
  await page.getByText(/Выберите от 1 до 366/).waitFor();
  await page.getByLabel("Конец периода").fill("2025-01-12");
  await page.locator(".contentPeriod").getByText(/МСК/).waitFor();
  await click("30 дней");
  await page.locator(".pulseTiles").getByText("Запуски автоматизаций").click();
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await click("Идея");
  await field("title", batchName);
  await field("description", "Две\nстроки");
  await save();
  await click("Производство");
  const card = page.locator(".tile").filter({ hasText: batchName });
  await card.getByRole("button", { name: "Сценарий", exact: true }).click();
  await card.getByRole("button", { name: "Съёмка", exact: true }).waitFor();
  await click("Календарь");
  await click("Месяц");
  await click("Медиатека");
  await click("Материал");
  await field("name", batchName);
  await field("category", "Тест");
  await field("url", "https://example.invalid/");
  await save();
  await page.getByRole("link", { name: new RegExp(batchName) }).waitFor();
  await nav("Клиенты");
  assert.equal(await page.getByText("Отзывы", { exact: true }).count(), 0);
  await nav("Настройки");
  await click("Отзыв");
  await d.locator("[name=pet_name]").fill(batchName);
  await d.locator("select").first().selectOption({ index: 1 });
  await field("body", "Отзыв\nТест");
  await save();
  await page.getByText(batchName, { exact: true }).waitFor();
  console.log(
    "CRM: mobile inventory, costing, expense, Kanban, library and review passed",
  );
  await nav("Настройки");
  await page.getByRole("button", { name: /ChatPlace · API/ }).click();
  assert.equal(
    await d.locator("[name=secret]").getAttribute("type"),
    "password",
  );
  assert.equal(await d.locator("[name=account]").count(), 0);
  await d.getByRole("button", { name: "Проверить и сохранить" }).waitFor();
  await action("Закрыть");
  await page.getByRole("button", { name: /ChatPlace · вебхук Direct/ }).click();
  assert.equal(await d.locator("[name=secret]").isEditable(), false);
  await action("Закрыть");
  const adminKey = crypto.randomUUID();
  await page.getByLabel("Пароль администратора").fill(adminKey);
  const saved = page.waitForResponse((res) => res.url().endsWith("?r=admin"));
  await click("Сохранить доступ");
  assert.equal((await saved).status(), 200);
  await page.getByRole("status").waitFor();
  await click("Выйти");
  await page.locator("[name=role]").selectOption("admin");
  await page.locator("[name=password]").fill(adminKey);
  await click("Войти");
  await page.getByRole("heading", { name: "Заказы", exact: true }).waitFor();
  assert.deepEqual(
    await page
      .locator("nav button")
      .evaluateAll((e) => e.map((x) => x.getAttribute("aria-label"))),
    ["Заказы", "Склад", "Контент"],
  );
  await nav("Контент");
  await click("Идея");
  assert.equal(await d.locator("[name=price]").count(), 0);
  await action("Закрыть");
  assert.deepEqual(errors, []);
  console.log("CRM mobile: lead → checkout → packing → delivery → pet passed");
} finally {
  await browser.close();
}
