import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
const base = process.env.DOGI_TEST_URL || "http://127.0.0.1:4173";
if (!["localhost", "127.0.0.1"].includes(new URL(base).hostname))
  throw Error("Local sandbox required");
await mkdir("test-results", { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ["--enable-unsafe-swiftshader"],
});
try {
  for (const width of [768, 1024, 1920, 1440, 320, 360, 430, 390]) {
    const mobile = width < 700,
      ctx = await browser.newContext({
        viewport: { width, height: mobile ? 844 : 900 },
        deviceScaleFactor: 1,
        isMobile: mobile,
        hasTouch: mobile,
        reducedMotion: width === 320 ? "reduce" : "no-preference",
      }),
      p = await ctx.newPage();
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    const session = await ctx.newCDPSession(p);
    if (width === 390) {
      await session.send("Emulation.setCPUThrottlingRate", { rate: 4 });
      await session.send("Network.enable");
      await session.send("Network.emulateNetworkConditions", {
        offline: false,
        latency: 100,
        downloadThroughput: 1400000 / 8,
        uploadThroughput: 750000 / 8,
      });
    }
    await p.addInitScript(() => {
      window.metrics = { cls: 0 };
      for (const type of [
        "largest-contentful-paint",
        "layout-shift",
        "event",
      ]) {
        if (!PerformanceObserver.supportedEntryTypes.includes(type)) continue;
        new PerformanceObserver((list) => {
          for (const e of list.getEntries()) {
            if (type === "largest-contentful-paint")
              window.metrics.lcp = e.startTime;
            if (type === "layout-shift" && !e.hadRecentInput)
              window.metrics.cls += e.value;
            if (type === "event" && e.interactionId)
              window.metrics.maxInteraction = Math.max(
                window.metrics.maxInteraction || 0,
                e.duration,
              );
          }
        }).observe({ type, buffered: true, durationThreshold: 16 });
      }
    });
    await p.goto(base + "/?utm_source=instagram");
    await p.evaluate(() => document.fonts.ready);
    await p.locator(".target-2").waitFor();
    assert.equal(await p.locator(".target").count(), 3);
    if (width === 1440)
      await p.locator(".posters.rendered").waitFor({ state: "attached" });
    const checkWidth = async () =>
      assert.ok(
        (await p.evaluate(() => document.documentElement.scrollWidth)) <= width,
      );
    await checkWidth();
    await p.screenshot({ path: "test-results/home-" + width + ".png" });
    const initialMetrics = await p.evaluate(() => ({ ...window.metrics }));
    if (width === 1440) {
      await p.waitForTimeout(1300);
      await p.locator(".target-1 .tube-hit").hover();
      await p.locator(".studio.tracking").waitFor();
    }
    await p.locator(".target-1 .product-label").click();
    await p.waitForFunction(
      () =>
        document.querySelector("#inside h2").getBoundingClientRect().top <
        innerHeight * 0.45,
    );
    assert.equal(new URL(p.url()).hash, "");
    assert.equal(
      await p.locator("#inside [aria-pressed=true]").innerText(),
      "dogi.02",
    );
    assert.equal(await p.locator("#inside li[aria-hidden=false]").count(), 8);
    if (width === 320) assert.equal(await p.locator("canvas").count(), 0);
    await p.locator("#inside .direct-buy").click();
    await p.getByRole("button", { name: "Увеличить dogi.02" }).click();
    await p.getByRole("button", { name: "Уменьшить dogi.02" }).click();
    await p.getByRole("button", { name: "Закрыть", exact: true }).click();
    await p.reload();
    await p.locator(".cart-button").click();
    assert.ok((await p.locator(".bag-line").innerText()).includes("dogi.02"));
    if (width === 390) {
      await p
        .getByRole("button", { name: "Оформить заказ", exact: true })
        .click();
      for (const [name, value] of Object.entries({
        name: "Тест",
        phone: "+70000000000",
        email: "test@example.invalid",
        pet: "Тест",
        city: "Тест",
      }))
        await p.locator('input[name="' + name + '"]').fill(value);
      await p.locator("select").selectOption("sandbox-center");
      await p.locator("input[type=checkbox]").check();
      await p.getByRole("button", { name: "Подтвердить заказ" }).click();
      await p
        .getByRole("button", { name: "Проверить успешную оплату" })
        .click();
      await p
        .getByRole("heading", { name: /Тестовая оплата подтверждена/ })
        .waitFor();
      await p.reload();
      await p.locator(".cart-button").click();
      await p
        .getByRole("heading", { name: /Тестовая оплата подтверждена/ })
        .waitFor();
    }
    await p.getByRole("button", { name: "Закрыть", exact: true }).click();
    await p.locator(".brand").click();
    await p.waitForFunction(() => window.scrollY < 2);
    await p.getByRole("link", { name: "Выбрать свой бокс" }).click();
    await p.waitForTimeout(1400);
    await p.locator("#compare .switcher").getByText("dogi.03").click();
    assert.match(
      await p.locator("#compare .weight-info").innerText(),
      /10 видов/,
    );
    assert.match(
      await p.locator("#inside .ingredient-roll").innerText(),
      /Бычий корень/,
    );
    await p.waitForTimeout(1400);
    const geometry = () =>
      p.locator("#inside").evaluate((section) => {
        const top = section.getBoundingClientRect().top;
        return [
          section.offsetHeight,
          ...["h2", ".switcher", ".inside-buy button"].map((selector) =>
            Math.round(
              section.querySelector(selector).getBoundingClientRect().top - top,
            ),
          ),
        ];
      });
    const initial = await geometry();
    for (const id of ["dogi.01", "dogi.02", "dogi.03"]) {
      await p.locator("#inside .switcher").getByText(id).click();
      assert.deepEqual(await geometry(), initial);
    }
    await p.locator("#inside .direct-buy").click();
    await p.locator(".bag-line").filter({ hasText: "dogi.03" }).waitFor();
    await p.keyboard.press("Escape");
    await p.locator("#reviews").scrollIntoViewIfNeeded();
    await p.locator(".story-card").first().waitFor({ state: "attached" });
    if (width === 320) await p.locator(".voices.still").waitFor();
    else {
      const pause = p.locator(".motion-toggle");
      await pause.click();
      assert.equal(
        await pause.getAttribute("aria-label"),
        "Продолжить движение",
      );
      await p.keyboard.press("Tab");
    }
    if (width === 320) await p.locator(".story-card").first().focus();
    await p.keyboard.press("Enter");
    await p.locator(".story-modal blockquote").waitFor();
    await p.keyboard.press("Escape");
    await p.locator("#questions button").first().click();
    assert.equal(
      await p.locator('#questions [aria-expanded="true"]').count(),
      1,
    );
    await checkWidth();
    assert.equal(new URL(p.url()).hash, "");
    assert.deepEqual(errors, []);
    console.log(width + "px: passed; cold load", initialMetrics);
    await ctx.close();
  }
} finally {
  await browser.close();
}
