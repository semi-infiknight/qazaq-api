import { Errors, createClient } from "@farcaster/quick-auth";

const client = createClient();

export async function verifyQuickAuthToken(authorization, domain) {
  if (!authorization || !authorization.startsWith("Bearer ")) {
    return { ok: false, status: 401, error: "missing token" };
  }
  const token = authorization.slice("Bearer ".length).trim();
  if (!token || !domain) {
    return { ok: false, status: 401, error: "missing token" };
  }

  try {
    const payload = await client.verifyJwt({ token, domain });
    const fid = Number(payload?.sub);
    if (!Number.isInteger(fid) || fid <= 0) {
      return { ok: false, status: 401, error: "invalid token" };
    }
    return { ok: true, fid };
  } catch (err) {
    if (err instanceof Errors.InvalidTokenError) {
      return { ok: false, status: 401, error: "invalid token" };
    }
    console.error("[quick-auth]", err?.name || "verify failed");
    return { ok: false, status: 401, error: "invalid token" };
  }
}
