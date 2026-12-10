import fs from "fs";
import path from "path";
import { sendNotificationRequestSchema } from "@farcaster/miniapp-core";
import { resolveAppOrigin } from "./farcasterPublic.js";
import { lookupFid } from "./neynar.js";

const WELCOME = {
  notificationId: "welcome-v1",
  title: "Qazaq Stack",
  body: "Kazakhstan APIs are ready when you are.",
};

function storeFile() {
  return process.env.MINIAPP_NOTIFICATIONS_FILE || path.join(process.cwd(), ".data", "miniapp-notifications.json");
}

function emptyStore() {
  return { version: 1, subscribers: {} };
}

export function readNotificationStore() {
  try {
    const parsed = JSON.parse(fs.readFileSync(storeFile(), "utf8"));
    if (!parsed || typeof parsed !== "object" || !parsed.subscribers) return emptyStore();
    return parsed;
  } catch {
    return emptyStore();
  }
}

function writeStore(store) {
  const file = storeFile();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(store));
  fs.renameSync(tmp, file);
}

function isHttpsUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname !== "localhost" && !url.hostname.endsWith(".localhost");
  } catch {
    return false;
  }
}

function subscriberKey(fid, appFid) {
  return `${fid}:${appFid}`;
}

export function notificationStatus() {
  const store = readNotificationStore();
  const subscribers = Object.values(store.subscribers);
  return {
    configured: Boolean(process.env.NEYNAR_API_KEY?.trim()),
    subscribers: subscribers.filter((row) => row.enabled && row.token && row.url).length,
  };
}

export async function sendMiniappNotification(row, message, fetchImpl = fetch) {
  const request = {
    notificationId: message.notificationId,
    title: message.title,
    body: message.body,
    targetUrl: message.targetUrl,
    tokens: [row.token],
  };
  const parsed = sendNotificationRequestSchema.safeParse(request);
  if (!parsed.success || !isHttpsUrl(row.url)) return { ok: false, invalid: false };

  const response = await fetchImpl(row.url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(parsed.data),
    signal: AbortSignal.timeout(8000),
  });
  const body = await response.json().catch(() => null);
  const invalidTokens = body?.invalidTokens || body?.result?.invalidTokens || [];
  const invalid = Array.isArray(invalidTokens) && invalidTokens.includes(row.token);
  return { ok: response.ok, invalid };
}

export async function applyWebhookEvent(parsed, deps = {}) {
  const fetchImpl = deps.fetchImpl || fetch;
  const fid = Number(parsed?.fid);
  const appFid = Number(parsed?.appFid);
  const event = parsed?.event;
  if (!Number.isInteger(fid) || fid <= 0 || !Number.isInteger(appFid) || !event?.event) return;

  const key = subscriberKey(fid, appFid);
  const store = readNotificationStore();
  const current = store.subscribers[key] || { fid, appFid, enabled: false, welcomed: false };
  const name = event.event;

  if (name === "miniapp_removed" || name === "notifications_disabled") {
    store.subscribers[key] = { ...current, enabled: false, token: undefined, url: undefined };
    writeStore(store);
    return;
  }

  if (name !== "miniapp_added" && name !== "notifications_enabled") return;

  const details = event.notificationDetails;
  const next = {
    ...current,
    fid,
    appFid,
    enabled: Boolean(details?.token && details?.url && isHttpsUrl(details.url)),
    token: details?.token && isHttpsUrl(details?.url) ? details.token : undefined,
    url: details?.url && isHttpsUrl(details.url) ? details.url : undefined,
  };

  if (!next.username) {
    const profile = await lookupFid(fid, fetchImpl).catch(() => null);
    if (profile?.username) next.username = profile.username;
  }

  const shouldWelcome = name === "miniapp_added" && next.enabled && next.token && !current.welcomed;
  if (shouldWelcome) {
    const targetUrl = `${resolveAppOrigin()}/`;
    try {
      const sent = await sendMiniappNotification(
        next,
        { ...WELCOME, targetUrl },
        fetchImpl,
      );
      if (sent.invalid) {
        next.enabled = false;
        next.token = undefined;
        next.url = undefined;
      } else if (sent.ok) {
        next.welcomed = true;
      }
    } catch (err) {
      console.error("[miniapp-notify]", err?.name || "send failed");
    }
  }

  store.subscribers[key] = next;
  writeStore(store);
}
