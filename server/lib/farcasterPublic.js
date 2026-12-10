/** Pure Mini App manifest and embed builders. No secrets. */

export const DEFAULT_APP_ORIGIN = "https://kz.up.railway.app";
export const ACCOUNT_ASSOCIATION_PLACEHOLDER = "PLACEHOLDER_OWNER_MUST_SIGN";

const APP_NAME = "Qazaq Stack";
const SPLASH_BACKGROUND = "#0A0A0A";

export function resolveAppOrigin() {
  const fromEnv = (process.env.PUBLIC_APP_ORIGIN || "").trim().replace(/\/$/, "");
  if (fromEnv.startsWith("https://")) {
    try {
      const url = new URL(fromEnv);
      const host = url.hostname;
      const local = host === "localhost" || host.endsWith(".localhost") || /^\d{1,3}(\.\d{1,3}){3}$/.test(host);
      if (!local) return url.origin;
    } catch {
      // Ignore a bad override and use the default origin.
    }
  }
  if (process.env.RAILWAY_PUBLIC_DOMAIN) {
    return `https://${process.env.RAILWAY_PUBLIC_DOMAIN}`.replace(/\/$/, "");
  }
  return DEFAULT_APP_ORIGIN;
}

export function miniAuthDomain(req) {
  const explicit = process.env.FARCASTER_DOMAIN?.trim();
  if (explicit) return explicit;
  if (process.env.RAILWAY_PUBLIC_DOMAIN) return process.env.RAILWAY_PUBLIC_DOMAIN;
  const host = req?.hostname || req?.get?.("host") || "";
  return String(host).split(":")[0];
}

export function safeMiniPath(input) {
  const raw = String(input || "/").split("?")[0].split("#")[0];
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.includes("\\") || raw.includes("\0")) return "/";
  return raw.length > 1 && raw.endsWith("/") ? raw.slice(0, -1) : raw;
}

export function clipButtonTitle(text, max = 32) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean) return "Open Qazaq Stack";
  if (clean.length <= max) return clean;
  return `${clean.slice(0, max - 1).trimEnd()}…`;
}

export function readAccountAssociation() {
  const header = process.env.FARCASTER_ACCOUNT_ASSOCIATION_HEADER?.trim() || "";
  const payload = process.env.FARCASTER_ACCOUNT_ASSOCIATION_PAYLOAD?.trim() || "";
  const signature = process.env.FARCASTER_ACCOUNT_ASSOCIATION_SIGNATURE?.trim() || "";
  const placeholder = ACCOUNT_ASSOCIATION_PLACEHOLDER;
  const signed = [header, payload, signature].every((value) => value && value !== placeholder);
  if (!signed) {
    return { header: placeholder, payload: placeholder, signature: placeholder };
  }
  return { header, payload, signature };
}

export function accountAssociationIsPlaceholder(association) {
  return [association?.header, association?.payload, association?.signature].every(
    (value) => value === ACCOUNT_ASSOCIATION_PLACEHOLDER,
  );
}

function miniappConfig(origin) {
  return {
    version: "1",
    name: APP_NAME,
    homeUrl: `${origin}/`,
    iconUrl: `${origin}/miniapp/icon.png`,
    splashImageUrl: `${origin}/miniapp/splash.png`,
    splashBackgroundColor: SPLASH_BACKGROUND,
    webhookUrl: `${origin}/api/miniapp/webhook`,
    subtitle: "Your KZ stack, assembled",
    description:
      "Describe what you're building and watch your Kazakhstan stack assemble itself, from Kaspi payments to 2GIS maps. Then ask about any API, or plug it into your AI tools.",
    primaryCategory: "developer-tools",
    tags: ["kazakhstan", "apis", "catalogue"],
    heroImageUrl: `${origin}/miniapp/hero.png?v=2`,
    tagline: "Every KZ integration you need",
    ogTitle: "Qazaq Stack",
    ogDescription: "Get the exact Kazakhstan stack to ship your app: Kaspi for payments, 2GIS for maps, eGov for data.",
    ogImageUrl: `${origin}/miniapp/og.png?v=2`,
    canonicalDomain: new URL(origin).hostname,
    imageUrl: `${origin}/miniapp/embed.png?path=${encodeURIComponent("/")}&v=2`,
    buttonTitle: "Assemble my KZ stack",
    supportsFullScreen: false,
  };
}

export function buildManifest(origin = resolveAppOrigin()) {
  const config = miniappConfig(origin);
  return {
    accountAssociation: readAccountAssociation(),
    miniapp: config,
    frame: { ...config },
  };
}

export function shareDescriptor(pathname, apis = []) {
  const path = safeMiniPath(pathname);
  const apiMatch = path.match(/^\/apis\/([^/]+)$/);
  if (apiMatch) {
    const id = decodeURIComponent(apiMatch[1]);
    const entry = apis.find((api) => api.id === id || api.slug === id);
    const title = entry?.title || "Kazakhstan API";
    return { path, kicker: entry?.provider || "Kazakhstan API", title, buttonTitle: clipButtonTitle(title) };
  }

  const companyMatch = path.match(/^\/browse\/([^/]+)\/([^/]+)/);
  if (companyMatch) {
    const categorySlug = decodeURIComponent(companyMatch[1]);
    const companySlug = decodeURIComponent(companyMatch[2]);
    const entry = apis.find((api) => api.categorySlug === categorySlug && api.companySlug === companySlug);
    const title = entry?.companyName || companySlug;
    return { path, kicker: entry?.category || "Catalogue", title, buttonTitle: clipButtonTitle(title) };
  }

  const categoryMatch = path.match(/^\/browse\/([^/]+)$/);
  if (categoryMatch) {
    const slug = decodeURIComponent(categoryMatch[1]);
    const entry = apis.find((api) => api.categorySlug === slug);
    const title = entry?.category || slug;
    return { path, kicker: "Browse", title, buttonTitle: clipButtonTitle(title) };
  }

  if (path === "/") {
    return {
      path: "/",
      kicker: "Qazaq Stack",
      title: "Every Kazakhstan API",
      buttonTitle: "Assemble my KZ stack",
    };
  }

  return {
    path,
    kicker: "Qazaq Stack",
    title: "Every Kazakhstan API",
    buttonTitle: "Open Qazaq Stack",
  };
}

export function buildEmbed({ origin = resolveAppOrigin(), page }) {
  const path = safeMiniPath(page?.path || "/");
  const buttonTitle = clipButtonTitle(page?.buttonTitle || "Assemble my KZ stack");
  return {
    version: "1",
    imageUrl: `${origin}/miniapp/embed.png?path=${encodeURIComponent(path)}&v=2`,
    button: {
      title: buttonTitle,
      action: {
        type: "launch_frame",
        name: APP_NAME,
        url: path === "/" ? `${origin}/` : `${origin}${path}`,
        splashImageUrl: `${origin}/miniapp/splash.png`,
        splashBackgroundColor: SPLASH_BACKGROUND,
      },
    },
  };
}

export function injectEmbedHtml(html, embed) {
  const json = JSON.stringify(embed).replace(/&/g, "&amp;");
  if (!html.includes("__FC_MINIAPP_EMBED__")) return html;
  return html.replaceAll("__FC_MINIAPP_EMBED__", json);
}

export function htmlForRequest(html, req, apis) {
  const page = shareDescriptor(req.path, apis);
  const embed = buildEmbed({ origin: resolveAppOrigin(), page });
  return injectEmbedHtml(html, embed);
}
