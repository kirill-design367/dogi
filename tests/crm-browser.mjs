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
  await row.click();
  await action("Добавить");
  await field("pet", "Тест");
  await action("Сохранить");
  await d.getByText("Тест", { exact: true }).waitFor();
  await action("Закрыть");
  await nav("Настройки");
  assert.deepEqual(errors, []);
  console.log("CRM mobile: lead → checkout → packing → delivery → pet passed");
} finally {
  await browser.close();
}
