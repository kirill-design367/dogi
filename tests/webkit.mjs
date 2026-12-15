import { webkit, devices } from "@playwright/test";
import assert from "node:assert/strict";

// Read-only live smoke test. The bag belongs to this transient browser context.
const browser = await webkit.launch();
try {
  const page = await browser.newPage({ ...devices["iPhone 13"] });
  await page.route("**/api/index.php?r=visit", (route) =>
    route.fulfill({ json: { ok: true } }),
  );
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(16000);
  const url = "https://dogibox.shop/";
  const response = await page.goto(url, { waitUntil: "domcontentloaded" });
  assert.equal(response.status(), 200);
  await page.locator(".target-1 .touch-view").tap();
  await page.waitForFunction(() => {
    const y = document.querySelector("#inside h2").getBoundingClientRect().top;
    return y > 0 && y < innerHeight * 0.45;
  });
  assert.equal(
    await page.locator("#inside [aria-pressed=true]").innerText(),
    "dogi.02",
  );
  assert.equal(page.url(), url);
  await page.locator("#inside .direct-buy").tap();
  await page.locator(".bag-line").filter({ hasText: "dogi.02" }).waitFor();
  await page.locator("dialog .circle").first().tap();
  await page.locator("dialog").waitFor({ state: "detached" });
  assert.deepEqual(errors, []);
  console.log(
    "::notice::Mobile WebKit (iPhone 13 profile): home, dogi.02, cart OK",
  );
} catch (e) {
  console.error(
    "::error::WebKit " + e.message.split("\n").slice(0, 4).join(" "),
  );
  throw e;
} finally {
  await browser.close();
}
