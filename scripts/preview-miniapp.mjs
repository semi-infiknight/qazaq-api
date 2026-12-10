import fs from "fs";
import path from "path";
import sharp from "sharp";
import { chromium } from "playwright";

const webOrigin = process.env.WEB_ORIGIN || "http://127.0.0.1:5173";
const outDir = process.env.ARTIFACT_DIR || "/opt/cursor/artifacts";
fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  reducedMotion: "reduce",
  deviceScaleFactor: 1,
});
const log = [];
function note(line) {
  log.push(line);
  console.log(line);
}

async function settle(page) {
  await page.getByAltText("Qazaq Stack").waitFor({ timeout: 20000 });
  await page.locator(".api-card").first().waitFor({ timeout: 20000 });
  await page.waitForTimeout(600);
}

const web = await context.newPage();
await web.goto(`${webOrigin}/`, { waitUntil: "domcontentloaded" });
await settle(web);
const webState = await web.evaluate(() => ({
  fcMini: document.documentElement.classList.contains("fc-mini"),
  ready: window.__QAZAQ_MINI_READY__ || null,
  lightShell: Boolean(document.querySelector(".fc-mini-app")),
  cards: document.querySelectorAll(".api-card").length,
  verify: document.body.innerText.includes("Verify"),
}));
note(`web ${JSON.stringify(webState)}`);
if (webState.fcMini || webState.ready || webState.lightShell || webState.cards < 1 || webState.verify) {
  throw new Error(`plain web drifted: ${JSON.stringify(webState)}`);
}
const webPath = path.join(outDir, "web-home-mobile.png");
await web.screenshot({ path: webPath });

const host = await context.newPage();
await host.setContent(`<!doctype html>
<html>
<head><meta charset="utf-8" /></head>
<body style="margin:0;background:#000">
  <iframe id="frame" title="Qazaq mini app" style="width:390px;height:844px;border:0"></iframe>
  <script>
    const calls = [];
    window.__hostCalls = calls;
    const context = {
      user: { fid: 6841, username: "preview", displayName: "Amina" },
      client: {
        platformType: "mobile",
        clientFid: 9152,
        added: false,
        safeAreaInsets: { top: 0, bottom: 0, left: 0, right: 0 }
      },
      location: { type: "launcher" },
      features: { haptics: true }
    };
    const iframe = document.getElementById("frame");
    window.addEventListener("message", (ev) => {
      if (ev.source !== iframe.contentWindow || !ev.data || !ev.data.id) return;
      const data = ev.data;
      const name = (data.path || [])[(data.path || []).length - 1];
      const args = (data.argumentList || []).map((item) => (item && item.type === "RAW" ? item.value : item));
      if (data.type === "APPLY") calls.push({ method: name, args });
      let value = null;
      if (data.type === "GET" && (data.path || []).join(".") === "context") value = context;
      if (name === "getCapabilities") {
        value = [
          "actions.ready",
          "actions.openUrl",
          "actions.addMiniApp",
          "haptics.selectionChanged",
          "haptics.impactOccurred",
          "back",
        ];
      }
      if (name === "addFrame" || name === "addMiniApp") value = { result: {} };
      iframe.contentWindow.postMessage({ id: data.id, type: "RAW", value }, "*");
    });
    iframe.src = "${webOrigin}/";
  </script>
</body>
</html>`);

const frame = host.frameLocator("#frame");
await frame.getByAltText("Qazaq Stack").waitFor({ timeout: 20000 });
await frame.locator(".api-card").first().waitFor({ timeout: 20000 });
await host.waitForFunction(() => window.__hostCalls.some((call) => call.method === "ready"), null, { timeout: 15000 });
await host.waitForTimeout(600);
const miniState = await frame.locator("body").evaluate(() => ({
  ready: window.__QAZAQ_MINI_READY__ || null,
  fcMini: document.documentElement.classList.contains("fc-mini"),
  lightShell: Boolean(document.querySelector(".fc-mini-app")),
  cards: document.querySelectorAll(".api-card").length,
  verify: document.body.innerText.includes("Verify"),
  greeting: document.body.innerText.includes("Hi, Amina"),
  safeTop: getComputedStyle(document.documentElement).getPropertyValue("--fc-safe-top").trim(),
}));
note(`mini ${JSON.stringify(miniState)}`);
if (!miniState.ready?.ok) throw new Error(`ready() did not succeed: ${JSON.stringify(miniState)}`);
if (miniState.lightShell || miniState.verify || miniState.greeting) {
  throw new Error(`mini app drew its own UI: ${JSON.stringify(miniState)}`);
}
if (miniState.cards < 1) throw new Error("mini app did not render the catalogue");
if (miniState.safeTop !== "0px") throw new Error(`expected zero inset for the comparison, got ${miniState.safeTop}`);

const miniPath = path.join(outDir, "mini-phone.png");
await host.locator("#frame").screenshot({ path: miniPath });

const webPng = await sharp(webPath).resize(390, 844).ensureAlpha().raw().toBuffer();
const miniPng = await sharp(miniPath).resize(390, 844).ensureAlpha().raw().toBuffer();
let diff = 0;
const pixels = webPng.length / 4;
for (let i = 0; i < webPng.length; i += 4) {
  const delta = Math.abs(webPng[i] - miniPng[i]) + Math.abs(webPng[i + 1] - miniPng[i + 1]) + Math.abs(webPng[i + 2] - miniPng[i + 2]);
  if (delta > 18) diff += 1;
}
const ratio = diff / pixels;
note(`pixel diff ${(ratio * 100).toFixed(3)}% (${diff} px)`);
if (ratio > 0.02) throw new Error(`phone screenshots differ by ${(ratio * 100).toFixed(2)}%`);

const label = Buffer.from(`<?xml version="1.0" encoding="UTF-8"?>
<svg width="820" height="36" xmlns="http://www.w3.org/2000/svg">
  <rect width="820" height="36" fill="#111111"/>
  <text x="16" y="24" fill="#f2f2f2" font-family="DejaVu Sans, sans-serif" font-size="16">Plain web</text>
  <text x="430" y="24" fill="#f2f2f2" font-family="DejaVu Sans, sans-serif" font-size="16">Mini app mode</text>
</svg>`);
const left = await sharp(webPath).resize(390, 844).png().toBuffer();
const right = await sharp(miniPath).resize(390, 844).png().toBuffer();
await sharp({
  create: { width: 820, height: 900, channels: 3, background: "#111111" },
})
  .composite([
    { input: await sharp(label).png().toBuffer(), top: 0, left: 0 },
    { input: left, top: 44, left: 12 },
    { input: right, top: 44, left: 418 },
  ])
  .png()
  .toFile(path.join(outDir, "phone-side-by-side.png"));

await frame.locator("body").evaluate(() => localStorage.removeItem("qazaq-fc-add-prompted"));
await frame.locator("a.api-card").first().click();
await host.waitForFunction(
  () =>
    window.__hostCalls.some((call) => call.method === "selectionChanged") &&
    window.__hostCalls.some((call) => call.method === "addFrame"),
  null,
  { timeout: 8000 },
);
await frame.locator("body").evaluate(() => {
  const category = document.createElement("button");
  category.className = "service-browse-card";
  category.type = "button";
  category.style.cssText = "position:fixed;left:-999px;top:0";
  document.body.appendChild(category);
  category.click();
  const link = document.createElement("a");
  link.href = "https://example.com/qazaq-docs";
  link.target = "_blank";
  link.textContent = "hidden docs";
  link.style.cssText = "position:fixed;left:-999px;top:0";
  document.body.appendChild(link);
  link.click();
});
await host.waitForFunction(() => window.__hostCalls.some((call) => call.method === "openUrl"), null, { timeout: 5000 });
const calls = await host.evaluate(() => window.__hostCalls.map((call) => call.method));
const opened = await host.evaluate(() => window.__hostCalls.find((call) => call.method === "openUrl")?.args?.[0]);
const prompted = await frame.locator("body").evaluate(() => localStorage.getItem("qazaq-fc-add-prompted"));
note(`host calls ${JSON.stringify(calls)}`);
note(`openUrl ${opened}`);
note(`add prompted ${prompted}`);
if (!calls.includes("ready")) throw new Error("host did not observe ready");
if (!calls.includes("getCapabilities")) throw new Error("host did not observe getCapabilities");
if (!calls.includes("selectionChanged")) throw new Error("card open did not haptic");
if (calls.filter((method) => method === "addFrame").length !== 1) {
  throw new Error(`expected one addMiniApp prompt, saw ${calls.filter((method) => method === "addFrame").length}`);
}
if (prompted !== "1") throw new Error("add prompt was not remembered");
if (opened !== "https://example.com/qazaq-docs") throw new Error(`openUrl target ${opened}`);

await browser.close();
fs.writeFileSync(path.join(outDir, "miniapp-preview.log"), `${log.join("\n")}\n`);
console.log("screenshots written");
