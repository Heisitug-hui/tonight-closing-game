const assert = require("node:assert/strict");
const path = require("node:path");
const runtimePlaywright = path.resolve(path.dirname(process.execPath), "..", "node_modules", "playwright");
const { chromium } = require(runtimePlaywright);

const baseUrl = process.env.FOLD_BASE_URL || "http://127.0.0.1:4173";

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" });
  const errors = [];

  const desktop = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
  desktop.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  desktop.on("pageerror", (error) => errors.push(error.message));
  await desktop.goto(`${baseUrl}/index.html?level=41`, { waitUntil: "networkidle" });
  assert.equal(await desktop.locator("#chapterName").textContent(), "单边封摊");
  assert.match(await desktop.locator("#mechanicText").textContent(), /^禁用/);
  assert.equal(await desktop.locator("#levelSelect option").count(), 100);
  assert.equal(await desktop.locator(".edge-control:disabled").count(), 1);
  assert.equal(await desktop.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth), true);
  await desktop.screenshot({ path: path.join(__dirname, "..", "layout-chapters-desktop.png"), fullPage: true });

  await desktop.goto(`${baseUrl}/index.html?level=1`, { waitUntil: "networkidle" });
  await desktop.locator('[data-fold="left"]').click();
  await desktop.locator("#modal:not([hidden])").waitFor();
  assert.equal(await desktop.locator("#resultStars").textContent(), "★★★");
  await desktop.screenshot({ path: path.join(__dirname, "..", "layout-chapters-result.png"), fullPage: true });

  const mobile = await browser.newPage({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1 });
  mobile.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  mobile.on("pageerror", (error) => errors.push(error.message));
  await mobile.goto(`${baseUrl}/index.html?level=100`, { waitUntil: "networkidle" });
  const layout = await mobile.evaluate(() => {
    const selectors = [".topbar", ".chapter-bar", ".order-bar", ".cloth-frame", ".packed-area", ".tool-row"];
    const boxes = selectors.map((selector) => {
      const rect = document.querySelector(selector).getBoundingClientRect();
      return { selector, left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, width: rect.width, height: rect.height };
    });
    return {
      boxes,
      boardWidth: document.querySelector("#cloth").getBoundingClientRect().width,
      horizontalOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      overlaps: boxes.slice(1).filter((box, index) => box.top < boxes[index].bottom - 1).map((box) => box.selector)
    };
  });
  assert.equal(layout.horizontalOverflow, false);
  assert.deepEqual(layout.overlaps, []);
  assert.ok(layout.boardWidth >= 250, `mobile board is too small: ${layout.boardWidth}`);
  assert.equal(await mobile.locator("#chapterName").textContent(), "收摊大师");
  assert.equal(await mobile.locator("#undoCount").textContent(), "1");
  assert.equal(await mobile.locator("#hintCount").textContent(), "1");
  await mobile.screenshot({ path: path.join(__dirname, "..", "layout-chapters-mobile.png"), fullPage: true });

  assert.deepEqual(errors, []);
  await browser.close();
  console.log(`Browser checks passed: desktop chapter rules, three-star result, and 360x640 layout (${Math.round(layout.boardWidth)}px board).`);
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
