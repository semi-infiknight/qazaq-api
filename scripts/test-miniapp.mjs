import assert from "node:assert/strict";
import fs from "fs";
import os from "os";
import path from "path";
import sharp from "sharp";
import { domainManifestSchema, safeParseMiniAppEmbed } from "@farcaster/miniapp-core";
import {
  ACCOUNT_ASSOCIATION_PLACEHOLDER,
  accountAssociationIsPlaceholder,
  buildEmbed,
  buildManifest,
  clipButtonTitle,
  shareDescriptor,
} from "../server/lib/farcasterPublic.js";
import { renderEmbedPng, renderIconPng, renderSplashPng } from "../server/lib/miniappEmbedImage.js";
import { lookupFid } from "../server/lib/neynar.js";
import { receiveWebhook } from "../server/lib/miniappWebhook.js";
import { applyWebhookEvent, readNotificationStore } from "../server/lib/miniappNotifications.js";

const saved = {
  key: process.env.NEYNAR_API_KEY,
  file: process.env.MINIAPP_NOTIFICATIONS_FILE,
  origin: process.env.PUBLIC_APP_ORIGIN,
};
process.env.PUBLIC_APP_ORIGIN = "https://kz.up.railway.app";
delete process.env.NEYNAR_API_KEY;

let failed = 0;
function check(name, fn) {
  return Promise.resolve()
    .then(fn)
    .then(() => console.log(`OK    ${name}`))
    .catch((err) => {
      failed += 1;
      console.log(`FAIL  ${name}`);
      console.log(`      ${err.message}`);
    });
}

await check("manifest matches the spec schema", () => {
  const manifest = buildManifest();
  const parsed = domainManifestSchema.safeParse(manifest);
  assert.equal(parsed.success, true, JSON.stringify(parsed.error?.issues?.slice(0, 4)));
  assert.equal(accountAssociationIsPlaceholder(manifest.accountAssociation), true);
  assert.equal(manifest.accountAssociation.header, ACCOUNT_ASSOCIATION_PLACEHOLDER);
  assert.equal(JSON.stringify(manifest.miniapp), JSON.stringify(manifest.frame));
  assert.equal(manifest.miniapp.canonicalDomain, "kz.up.railway.app");
  assert.equal(manifest.miniapp.webhookUrl, "https://kz.up.railway.app/api/miniapp/webhook");
  assert.equal(manifest.miniapp.homeUrl.startsWith("https://"), true);
  assert.equal(manifest.miniapp.homeUrl.includes("localhost"), false);
});

await check("home and api embeds differ and parse", () => {
  const home = buildEmbed({ page: shareDescriptor("/") });
  const apis = [{ id: "kz-kaspi-shop-categories", slug: "kz-kaspi-shop-categories", title: "Kaspi Shop ~ product categories (KZ)", provider: "Kaspi.kz" }];
  const detail = buildEmbed({ page: shareDescriptor("/apis/kz-kaspi-shop-categories", apis) });
  for (const embed of [home, detail]) {
    const parsed = safeParseMiniAppEmbed(embed);
    assert.equal(parsed.success, true, JSON.stringify(parsed.error?.issues));
    assert.equal(embed.button.action.type, "launch_frame");
    assert.equal(embed.button.action.url.startsWith("https://kz.up.railway.app"), true);
  }
  assert.notEqual(home.imageUrl, detail.imageUrl);
  assert.equal(detail.button.action.url, "https://kz.up.railway.app/apis/kz-kaspi-shop-categories");
  assert.ok(detail.button.title.length <= 32);
  assert.equal(clipButtonTitle("x".repeat(40)).length <= 32, true);
});

await check("unsafe share paths stay on the home url", () => {
  const embed = buildEmbed({ page: shareDescriptor("https://evil.example/phish") });
  assert.equal(embed.button.action.url, "https://kz.up.railway.app/");
});

await check("icon, splash, and embed png sizes", async () => {
  const icon = await sharp(await renderIconPng()).metadata();
  const splash = await sharp(await renderSplashPng()).metadata();
  const embed = await sharp(await renderEmbedPng({ title: "Kaspi categories", kicker: "Kaspi.kz" })).metadata();
  assert.equal(icon.width, 1024);
  assert.equal(icon.height, 1024);
  assert.equal(icon.hasAlpha, false);
  assert.equal(splash.width, 200);
  assert.equal(splash.height, 200);
  assert.equal(embed.width, 1200);
  assert.equal(embed.height, 800);
});

await check("webhook without NEYNAR_API_KEY does not store tokens", async () => {
  delete process.env.NEYNAR_API_KEY;
  const result = await receiveWebhook({ header: "x", payload: "y", signature: "z" });
  assert.equal(result.status, 503);
  assert.equal(JSON.stringify(result.body).includes("token"), false);
});

await check("verified webhook stores a token and welcomes once", async () => {
  const file = path.join(os.tmpdir(), `qazaq-miniapp-${process.pid}.json`);
  process.env.MINIAPP_NOTIFICATIONS_FILE = file;
  fs.rmSync(file, { force: true });
  const sends = [];
  const fetchImpl = async (url, options) => {
    sends.push({ url, body: JSON.parse(options.body) });
    return {
      ok: true,
      json: async () => ({ result: { successfulTokens: ["tok-test"], invalidTokens: [], rateLimitedTokens: [] } }),
    };
  };
  await applyWebhookEvent(
    {
      fid: 6841,
      appFid: 9152,
      event: {
        event: "miniapp_added",
        notificationDetails: { url: "https://api.farcaster.xyz/v1/frame-notifications", token: "tok-test" },
      },
    },
    { fetchImpl },
  );
  const store = readNotificationStore();
  const row = store.subscribers["6841:9152"];
  assert.equal(row.token, "tok-test");
  assert.equal(row.welcomed, true);
  assert.equal(sends.length, 1);
  assert.equal(sends[0].body.notificationId, "welcome-v1");
  assert.equal(sends[0].body.targetUrl, "https://kz.up.railway.app/");
  await applyWebhookEvent(
    {
      fid: 6841,
      appFid: 9152,
      event: {
        event: "miniapp_added",
        notificationDetails: { url: "https://api.farcaster.xyz/v1/frame-notifications", token: "tok-test" },
      },
    },
    { fetchImpl },
  );
  assert.equal(sends.length, 1);
  await applyWebhookEvent(
    { fid: 6841, appFid: 9152, event: { event: "notifications_disabled" } },
    { fetchImpl },
  );
  const after = readNotificationStore().subscribers["6841:9152"];
  assert.equal(after.enabled, false);
  assert.equal(after.token, undefined);
  fs.rmSync(file, { force: true });
});

await check("neynar lookup never returns the api key", async () => {
  process.env.NEYNAR_API_KEY = "super-secret-neynar-key";
  let seenKey = "";
  const user = await lookupFid(6841, async (_url, options) => {
    seenKey = options.headers["x-api-key"];
    return {
      ok: true,
      json: async () => ({
        users: [{ fid: 6841, username: "amina", display_name: "Amina", pfp_url: "https://example.com/a.png" }],
      }),
    };
  });
  assert.equal(seenKey, "super-secret-neynar-key");
  assert.equal(user.username, "amina");
  assert.equal(JSON.stringify(user).includes("super-secret-neynar-key"), false);
  delete process.env.NEYNAR_API_KEY;
  const skipped = await lookupFid(6841, async () => {
    throw new Error("should not fetch");
  });
  assert.equal(skipped, null);
});

await check("client source does not mention the server key", () => {
  const root = path.resolve("src");
  const files = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.(js|jsx|css)$/.test(entry.name)) files.push(full);
    }
  };
  walk(root);
  const hits = files.filter((file) => fs.readFileSync(file, "utf8").includes("NEYNAR_API_KEY"));
  assert.deepEqual(hits, []);
});

if (saved.key === undefined) delete process.env.NEYNAR_API_KEY;
else process.env.NEYNAR_API_KEY = saved.key;
if (saved.file === undefined) delete process.env.MINIAPP_NOTIFICATIONS_FILE;
else process.env.MINIAPP_NOTIFICATIONS_FILE = saved.file;
if (saved.origin === undefined) delete process.env.PUBLIC_APP_ORIGIN;
else process.env.PUBLIC_APP_ORIGIN = saved.origin;

console.log(failed ? `\n${failed} failed` : "\nall mini app checks passed");
process.exit(failed ? 1 : 0);
