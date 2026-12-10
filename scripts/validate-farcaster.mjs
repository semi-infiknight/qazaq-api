import sharp from "sharp";
import { domainManifestSchema, safeParseMiniAppEmbed } from "@farcaster/miniapp-core";
import { ACCOUNT_ASSOCIATION_PLACEHOLDER } from "../server/lib/farcasterPublic.js";

const api = process.env.API_ORIGIN || "http://127.0.0.1:8787";
const web = process.env.WEB_ORIGIN || "http://127.0.0.1:5173";

function fail(message) {
  console.error(`FAIL  ${message}`);
  process.exitCode = 1;
}

function ok(message) {
  console.log(`OK    ${message}`);
}

const manifestRes = await fetch(`${api}/.well-known/farcaster.json`);
const manifest = await manifestRes.json();
const manifestParsed = domainManifestSchema.safeParse(manifest);
if (!manifestRes.ok || !manifestParsed.success) {
  fail(`manifest ${manifestRes.status} ${JSON.stringify(manifestParsed.error?.issues?.slice(0, 3))}`);
} else if (manifest.accountAssociation.header !== ACCOUNT_ASSOCIATION_PLACEHOLDER) {
  fail("manifest accountAssociation is not the owner placeholder");
} else {
  ok(`manifest schema valid, association=${manifest.accountAssociation.header}`);
}

async function checkHtml(urlPath) {
  const res = await fetch(`${web}${urlPath}`);
  const html = await res.text();
  const match = html.match(/<meta name="fc:miniapp" content='([^']*)'/);
  const legacy = html.match(/<meta name="fc:frame" content='([^']*)'/);
  if (!match || !legacy) {
    fail(`${urlPath} missing fc:miniapp or fc:frame`);
    return null;
  }
  const embed = JSON.parse(match[1].replace(/&amp;/g, "&"));
  const parsed = safeParseMiniAppEmbed(embed);
  if (!parsed.success) {
    fail(`${urlPath} embed ${JSON.stringify(parsed.error.issues)}`);
    return null;
  }
  if (match[1] !== legacy[1]) fail(`${urlPath} fc:frame does not match fc:miniapp`);
  ok(`${urlPath} embed ${embed.button.title} ${embed.imageUrl}`);
  return embed;
}

const home = await checkHtml("/");
const detail = await checkHtml("/apis/kz-kaspi-shop-categories");
if (home && detail && home.imageUrl === detail.imageUrl) fail("home and api embeds share an imageUrl");
if (home && detail) ok("embed image urls differ per page");

const pngRes = await fetch(`${api}/miniapp/embed.png?path=${encodeURIComponent("/apis/kz-kaspi-shop-categories")}`);
const png = Buffer.from(await pngRes.arrayBuffer());
const meta = await sharp(png).metadata();
if (!pngRes.ok || meta.width !== 1200 || meta.height !== 800) {
  fail(`embed png ${pngRes.status} ${meta.width}x${meta.height}`);
} else {
  ok(`embed png ${meta.width}x${meta.height}`);
}

const iconRes = await fetch(`${web}/miniapp/icon.png`);
const icon = await sharp(Buffer.from(await iconRes.arrayBuffer())).metadata();
if (icon.width !== 1024 || icon.height !== 1024 || icon.hasAlpha) {
  fail(`icon ${icon.width}x${icon.height} alpha=${icon.hasAlpha}`);
} else {
  ok("icon 1024x1024 without alpha");
}

const splashRes = await fetch(`${web}/miniapp/splash.png`);
const splash = await sharp(Buffer.from(await splashRes.arrayBuffer())).metadata();
if (splash.width !== 200 || splash.height !== 200) fail(`splash ${splash.width}x${splash.height}`);
else ok("splash 200x200");

const missing = await fetch(`${api}/api/mini/me`);
if (missing.status !== 401) fail(`/api/mini/me without a token returned ${missing.status}`);
else ok("/api/mini/me rejects a missing token");

const webhook = await fetch(`${api}/api/miniapp/webhook`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ header: "x", payload: "y", signature: "z" }),
});
const webhookBody = await webhook.json();
if (process.env.NEYNAR_API_KEY) {
  ok(`webhook with a key configured returned ${webhook.status}`);
} else if (webhook.status !== 503) {
  fail(`webhook without a key returned ${webhook.status}`);
} else {
  ok(`webhook without NEYNAR_API_KEY returned 503 ${webhookBody.error}`);
}

if (process.exitCode) process.exit(process.exitCode);
console.log("\nlive manifest and embeds validated");
