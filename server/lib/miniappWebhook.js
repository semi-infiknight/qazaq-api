import { parseWebhookEvent, verifyAppKeyWithNeynar } from "@farcaster/miniapp-node";
import { neynarConfigured } from "./neynar.js";
import { applyWebhookEvent } from "./miniappNotifications.js";

export async function receiveWebhook(rawBody) {
  if (!neynarConfigured()) {
    return { status: 503, body: { error: "NEYNAR_API_KEY is not set" } };
  }

  try {
    const parsed = await parseWebhookEvent(rawBody, verifyAppKeyWithNeynar);
    await applyWebhookEvent(parsed);
    return { status: 200, body: { ok: true } };
  } catch (err) {
    console.error("[miniapp-webhook]", err?.name || "rejected");
    return { status: 401, body: { error: "invalid webhook" } };
  }
}
