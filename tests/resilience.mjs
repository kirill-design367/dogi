import { chromium, devices } from "@playwright/test";
import assert from "node:assert/strict";
const base = "http://127.0.0.1:4173/";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ["--enable-unsafe-swiftshader", "--disable-features=OverlayScrollbar"],
  ignoreDefaultArgs: ["--hide-scrollbars"],
});
try {
  for (const mode of ["desktop", "Android", "Instagram", "no-js"]) {
    const pixel = devices["Pixel 7"];
    const p = await browser.newPage(
      mode === "desktop"
        ? { viewport: { width: 1440, height: 900 } }
        : {
            ...pixel,
            userAgent:
              pixel.userAgent +
              (mode === "Instagram" ? " Instagram 360.0.0.0 Android" : ""),
            javaScriptEnabled: mode !== "no-js",
          },
    );
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.setDefaultTimeout(12000);
    if (mode === "no-js") {
      await p.goto(base);
      await p.locator(".boot a").waitFor();
      console.log(mode, "reload available");
      continue;
    }
    if (mode !== "desktop") {
      await p.addInitScript(() => {
        for (const key of ["localStorage", "sessionStorage"])
          Object.defineProperty(window, key, {
            get() {
              throw new DOMException("Disabled", "SecurityError");
            },
          });
      });
      await p.route("**/api/**", (r) => r.abort());
      if (mode === "Instagram")
        await p.route("**/assets/Model-*.js", (r) => r.abort());
      else
        await p.addInitScript(() => {
          window.WebGL2RenderingContext = undefined;
        });
    }
    await p.goto(base + "?utm_source=social#collection");
    await p.locator(".target-0").waitFor();
    if (mode === "desktop") {
      await p.locator(".posters.rendered").waitFor({ state: "attached" });
      await p.evaluate(() => {
        window.original = document.querySelector("canvas");
        window.sample = () => [
          document.querySelector(".studio").getBoundingClientRect().width,
          document.querySelector("header").getBoundingClientRect().width,
          document.querySelector(".brand").getBoundingClientRect().x,
          document.querySelector("canvas") === original,
          original.width,
          devicePixelRatio,
          scrollY,
        ];
        window.measurements = new Set();
        const measure = () => {
          measurements.add(JSON.stringify(sample()));
          if (original.isConnected) requestAnimationFrame(measure);
        };
        measure();
      });
      for (let i = 0; i < 5; i++) {
        await p.locator(".cart-button").click();
        await p.keyboard.press("Escape");
        await p.locator("dialog").waitFor({ state: "detached" });
      }
      const sizes = await p.evaluate(() => Array.from(measurements));
      console.log("cart", sizes);
      assert.equal(sizes.length, 1);
      await p.evaluate(() =>
        original
          .getContext("webgl2")
          .getExtension("WEBGL_lose_context")
          .loseContext(),
      );
      await p.locator(".webgl canvas").first().waitFor({ state: "detached" });
      await p.locator(".target-0").press("Enter");
    } else {
      await p.locator(".target-0 .touch-view").tap();
    }
    await p.locator(".posters:not(.rendered)").waitFor();
    await p.waitForFunction(
      () =>
        document.querySelector("#inside h2").getBoundingClientRect().top <
        innerHeight * 0.45,
    );
    await p.locator("#inside .direct-buy").click();
    await p.locator(".bag-line").filter({ hasText: "dogi.01" }).waitFor();
    await p.keyboard.press("Escape");
    if (mode !== "desktop") await p.locator(".menu-button").tap();
    await p
      .locator(
        (mode === "desktop" ? "header nav" : ".menu-links") +
          ' a[href="#questions"]',
      )
      .click();
    await p.waitForFunction(
      () =>
        document.querySelector("#questions").getBoundingClientRect().top <
        innerHeight * 0.6,
    );
    assert.equal(p.url(), base + "?utm_source=social");
    for (const link of await p.locator(".legal-links button").all()) {
      await link.click();
      await p.locator("dialog .dialog-content").waitFor();
      await p.keyboard.press("Escape");
    }
    await p.goto(base + "?source=direct#dogi.03");
    await p.waitForSelector("#inside [aria-pressed=true]");
    assert.equal(
      await p.locator("#inside [aria-pressed=true]").innerText(),
      "dogi.03",
    );
    assert.equal(p.url(), base + "?source=direct");
    await p.goBack();
    await p.locator(".target-2").waitFor();
    assert.equal(p.url(), base + "?utm_source=social");
    assert.deepEqual(errors, []);
    console.log(mode, "passed");
    await p.close();
  }
} finally {
  await browser.close();
}
