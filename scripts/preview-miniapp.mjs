import fs from "fs";
import path from "path";
import { chromium } from "playwright";

const webOrigin = process.env.WEB_ORIGIN || "http://127.0.0.1:5173";
const outDir = process.env.ARTIFACT_DIR || "/opt/cursor/artifacts";
fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
const log = [];
function note(line) {
  log.push(line);
  console.log(line);
}

const web = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await web.goto(`${webOrigin}/`, { waitUntil: "domcontentloaded" });
await web.getByAltText("Qazaq Stack").waitFor({ timeout: 20000 });
await web.locator(".api-card").first().waitFor({ timeout: 20000 });
const webState = await web.evaluate(() => ({
  fcMini: document.documentElement.classList.contains("fc-mini"),
  pending: document.documentElement.classList.contains("fc-mini-pending"),
  ready: window.__QAZAQ_MINI_READY__ || null,
  shell: Boolean(document.querySelector(".fc-mini-app")),
  cards: document.querySelectorAll(".api-card").length,
}));
note(`web ${JSON.stringify(webState)}`);
if (webState.fcMini || webState.pending || webState.ready || webState.shell || webState.cards < 1) {
  throw new Error(`plain web mode drifted: ${JSON.stringify(webState)}`);
}
await web.screenshot({ path: path.join(outDir, "web-home.png") });

const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } });
await mobile.goto(`${webOrigin}/`, { waitUntil: "domcontentloaded" });
await mobile.getByAltText("Qazaq Stack").waitFor({ timeout: 20000 });
await mobile.locator(".api-card").first().waitFor({ timeout: 20000 });
const mobileState = await mobile.evaluate(() => ({
  fcMini: document.documentElement.classList.contains("fc-mini"),
  ready: window.__QAZAQ_MINI_READY__ || null,
}));
note(`mobile web ${JSON.stringify(mobileState)}`);
if (mobileState.fcMini || mobileState.ready) throw new Error("mobile web entered mini mode");
await mobile.screenshot({ path: path.join(outDir, "web-home-mobile.png") });

const host = await browser.newPage({ viewport: { width: 520, height: 980 } });
await host.setContent(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Mini app host</title>
  <style>
    body { margin: 0; background: #e7e7ec; font-family: system-ui, sans-serif; color: #1c1c1e; }
    header { padding: 14px 16px 8px; font-weight: 700; }
    #status { margin: 0 16px 12px; padding: 10px 12px; border-radius: 12px; background: #fff; }
    #stage { width: 424px; height: 695px; margin: 0 auto; border-radius: 28px; overflow: hidden; background: #fff; box-shadow: 0 12px 40px rgba(0,0,0,.12); }
    iframe { width: 424px; height: 695px; border: 0; }
  </style>
</head>
<body>
  <header>Local Farcaster host</header>
  <p id="status">Waiting for sdk.actions.ready()</p>
  <div id="stage"></div>
  <script>
    const calls = [];
    window.__hostCalls = calls;
    const context = {
      user: { fid: 6841, username: "preview", displayName: "Amina", pfpUrl: "${webOrigin}/miniapp/splash.png" },
      client: { platformType: "web", clientFid: 9152, added: false, safeAreaInsets: { top: 12, bottom: 18, left: 0, right: 0 } },
      location: { type: "launcher" },
      features: { haptics: true }
    };
    const iframe = document.createElement("iframe");
    iframe.title = "Qazaq mini app";
    document.getElementById("stage").appendChild(iframe);
    window.addEventListener("message", (ev) => {
      if (ev.source !== iframe.contentWindow || !ev.data || !ev.data.id) return;
      const data = ev.data;
      const name = (data.path || [])[(data.path || []).length - 1];
      const args = (data.argumentList || []).map((item) => item && item.type === "RAW" ? item.value : item);
      if (data.type === "APPLY") calls.push({ method: name, args });
      if (name === "ready") document.getElementById("status").textContent = "Host received sdk.actions.ready()";
      let value = null;
      if (data.type === "GET" && (data.path || []).join(".") === "context") value = context;
      if (name === "addFrame" || name === "addMiniApp") value = { result: {} };
      if (name === "composeCast") value = { cast: null };
      if (name === "signIn") value = { error: { type: "rejected_by_user" } };
      iframe.contentWindow.postMessage({ id: data.id, type: "RAW", value }, "*");
    });
    iframe.src = "${webOrigin}/";
  </script>
</body>
</html>`);

const frame = host.frameLocator("iframe");
await frame.getByRole("heading", { name: "Qazaq" }).waitFor({ timeout: 20000 });
await host.waitForFunction(() => document.getElementById("status").textContent.includes("ready()"), null, { timeout: 15000 });
const readyState = await frame.locator("body").evaluate(() => window.__QAZAQ_MINI_READY__ || null);
note(`mini ready ${JSON.stringify(readyState)}`);
if (!readyState?.ok) throw new Error(`ready() did not succeed: ${JSON.stringify(readyState)}`);
await frame.getByRole("button", { name: "All" }).click();
await frame.getByLabel("Search Kazakhstan APIs").fill("kaspi");
await frame.getByRole("button", { name: "Search" }).click();
await frame.getByRole("link", { name: /Kaspi/i }).first().waitFor({ timeout: 15000 });
await host.screenshot({ path: path.join(outDir, "mini-app.png") });
await frame.getByRole("link", { name: /Kaspi/i }).first().click();
await frame.getByRole("button", { name: "Share" }).click();
await host.waitForFunction(() => window.__hostCalls.some((call) => call.method === "composeCast"), null, {
  timeout: 10000,
});
await frame.getByRole("button", { name: "Docs" }).click();
await frame.getByRole("button", { name: /@preview/ }).click();
await host.waitForFunction(
  () => window.__hostCalls.some((call) => call.method === "openUrl") && window.__hostCalls.some((call) => call.method === "viewProfile"),
  null,
  { timeout: 10000 },
);
const calls = await host.evaluate(() => window.__hostCalls);
note(`host calls ${JSON.stringify(calls.map((call) => call.method))}`);
const methods = calls.map((call) => call.method);
if (!methods.includes("ready")) throw new Error("host did not observe ready");
if (!methods.includes("composeCast")) throw new Error("share did not call composeCast");
if (!methods.includes("selectionChanged")) throw new Error("category chip did not call haptics");
const share = calls.find((call) => call.method === "composeCast");
const embedUrl = share?.args?.[0]?.embeds?.[0] || "";
note(`composeCast embed ${embedUrl}`);
if (!embedUrl.includes("/apis/")) throw new Error(`share embed did not deep link: ${embedUrl}`);
const opened = calls.find((call) => call.method === "openUrl");
const profile = calls.find((call) => call.method === "viewProfile");
note(`openUrl ${opened?.args?.[0]}`);
note(`viewProfile ${JSON.stringify(profile?.args?.[0])}`);
if (!String(opened?.args?.[0] || "").startsWith("https://")) throw new Error("Docs did not call openUrl with https");
if (profile?.args?.[0]?.fid !== 6841) throw new Error("avatar did not call viewProfile");
await host.screenshot({ path: path.join(outDir, "mini-app-detail.png") });

await browser.close();
fs.writeFileSync(path.join(outDir, "miniapp-preview.log"), `${log.join("\n")}\n`);
console.log("screenshots written");
