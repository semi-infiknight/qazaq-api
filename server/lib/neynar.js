const NEYNAR_USER_BULK = "https://api.neynar.com/v2/farcaster/user/bulk";

export function neynarApiKey() {
  const key = process.env.NEYNAR_API_KEY?.trim() || "";
  return key;
}

export function neynarConfigured() {
  return Boolean(neynarApiKey());
}

function redactSecrets(text) {
  const key = neynarApiKey();
  if (!key || !text) return text;
  return String(text).split(key).join("[redacted]");
}

export async function lookupFid(fid, fetchImpl = fetch) {
  const apiKey = neynarApiKey();
  const id = Number(fid);
  if (!apiKey || !Number.isInteger(id) || id <= 0) return null;

  let response;
  try {
    response = await fetchImpl(`${NEYNAR_USER_BULK}?fids=${id}`, {
      headers: {
        accept: "application/json",
        "x-api-key": apiKey,
      },
    });
  } catch (err) {
    console.error("[neynar] lookup failed", redactSecrets(err?.message || "network"));
    return null;
  }

  if (!response.ok) {
    console.error("[neynar] lookup status", response.status);
    return null;
  }

  const body = await response.json().catch(() => null);
  const user = body?.users?.[0];
  if (!user) return null;

  return {
    fid: user.fid ?? id,
    username: user.username || undefined,
    displayName: user.display_name || user.displayName || undefined,
    pfpUrl: user.pfp_url || user.pfpUrl || undefined,
    profileSource: "neynar",
  };
}
