# Farcaster Mini App plan

## Goal

Ship Qazaq Stack as a Farcaster Mini App (current Mini Apps spec, formerly Frames v2) on the same codebase and the same Railway deployment as the existing site. Inside a Farcaster client the catalogue opens as a light, mobile mini app and uses native Farcaster actions. In a normal browser the current site stays as it is: same routes, same API, no Farcaster login, no SDK calls.

## Scope

In:

- Detect a Farcaster host with `sdk.isInMiniApp()` and only then call the SDK.
- Mini-app mode for the existing URLs (`/`, `/apis/:id`, `/browse/...`) with a light iOS-style UI on white. The plain web tree is not restyled.
- `/.well-known/farcaster.json` with `accountAssociation` left as `PLACEHOLDER_OWNER_MUST_SIGN` until the owner signs it. Optional env vars can replace the placeholders at runtime without a commit.
- `fc:miniapp` and legacy `fc:frame` meta tags on shareable HTML, plus a per-page 3:2 PNG from `GET /miniapp/embed.png`.
- Static icon (1024×1024 PNG, no alpha), splash (200×200), and 1200×630 OG/hero images.
- Quick Auth (`sdk.quickAuth`) against `GET /api/mini/me`. The server verifies the JWT. Profile enrichment uses Neynar only when `NEYNAR_API_KEY` is set.
- `composeCast` share links that deep-link back to the same path, `addMiniApp`, `viewProfile`, `openUrl`, haptics, safe-area insets, splash dismissal via `sdk.actions.ready()`, and a notification webhook.
- Context user (pfp, username, display name, FID) to personalise the mini UI. Context is treated as untrusted until Quick Auth succeeds.

Out:

- Replacing or restyling the existing web UI.
- Changing existing `/api/*` response shapes or route paths.
- Deploying, merging, or printing secrets.
- A wallet. This product is a Kazakhstan API directory. There is no token, swap, or other on-chain action, so the EVM and Solana wallet APIs are not wired up.
- Publishing casts with the Neynar write API. That needs a signer UUID. Sharing goes through `composeCast`, which asks the user in the client.

### Native features

Used:

- `sdk.isInMiniApp()` as the only gate for Farcaster behaviour.
- `sdk.actions.ready()` to dismiss the host splash, called only after that gate passes.
- `sdk.context.user` for pfp, username, display name, and FID.
- `sdk.context.client.safeAreaInsets`, `added`, and `features.haptics`.
- `sdk.context.location` when the open came from a notification or a cast.
- `sdk.quickAuth.fetch('/api/mini/me')` for Sign In with Farcaster. No wallet popup and no email form.
- `sdk.actions.composeCast` with the current page URL as the embed.
- `sdk.actions.addMiniApp` from an explicit Add button, not on load.
- `sdk.actions.viewProfile` from the avatar.
- `sdk.actions.openUrl` for docs and other off-app links.
- `sdk.haptics` for selection, impact, and success/error when the client reports haptics.
- Manifest splash image and `#FFFFFF` splash background.
- Dynamic `fc:miniapp` embeds and images per shareable path.
- Webhook at `/api/miniapp/webhook` for add/remove and notification enable/disable. Tokens are stored only after `@farcaster/miniapp-node` verifies the event with Neynar. A welcome notification is sent once per subscriber.

Skipped, and why:

- Wallet (`sdk.wallet`, wagmi, Solana): no on-chain flow in this product.
- `swapToken`, `sendToken`, `viewToken`: same reason.
- Direct `signIn()` beside Quick Auth: Quick Auth is the native sign-in and already performs SIWF under the hood.
- Neynar “publish cast”: requires a signer the owner did not provide. `composeCast` is the consented share path.
- Neynar-hosted notification inbox: the app verifies with Neynar and keeps tokens in its own store so the webhook stays on this domain.
- `viewCast`, camera/microphone, `close`, and the host primary button: the catalogue does not need them. The host already supplies close and the app name header.

### Why this shape

The repo is already a React catalogue plus an Express API (`https://kz.up.railway.app`). The core job is search and open a Kazakhstan API. Mini-app mode reuses those endpoints and swaps the chrome, instead of adding a second product or a separate origin.

### Developer API key

The key is a Neynar API key, read only from `NEYNAR_API_KEY`. Official webhook verification (`verifyAppKeyWithNeynar`) uses that variable name. The same key looks up the verified FID’s public profile (`GET https://api.neynar.com/v2/farcaster/user/bulk`). It is optional: with it unset, the site and the mini app still load, Quick Auth still returns the FID, and the webhook answers 503 without storing tokens. The key is never sent to the browser, never written into Vite env, and never logged. Set it on the Railway service that runs `npm start` (service variables, runtime, not a build arg).

## Approach

1. Top-level window (`window.parent === window` and no React Native WebView): do not import `@farcaster/miniapp-sdk`. Render the existing `Layout` and routes.
2. Iframe or WebView: add `fc-mini-pending` before paint so the dark fluid background does not flash, dynamic-import the SDK, and call `isInMiniApp()`. False removes the pending class and renders the existing site. True renders the mini shell and then `ready()`.
3. Manifest and embed builders are pure functions. URLs use `https://kz.up.railway.app` (override with `PUBLIC_APP_ORIGIN` or `RAILWAY_PUBLIC_DOMAIN`). Localhost is never written into the manifest, because the spec requires https and forbids localhost.
4. `accountAssociation` stays the three placeholder strings unless `FARCASTER_ACCOUNT_ASSOCIATION_HEADER`, `FARCASTER_ACCOUNT_ASSOCIATION_PAYLOAD`, and `FARCASTER_ACCOUNT_ASSOCIATION_SIGNATURE` are all set in the server environment.
5. Share HTML is the existing `index.html` with the embed JSON injected per request path. Image bytes are rendered with `sharp` on `GET /miniapp/embed.png?path=`.
6. Notification tokens live in `.data/miniapp-notifications.json` (gitignored). They are never returned from an API and never logged.

### Signing `accountAssociation` (owner)

The placeholder is not a signature. Clients will reject domain verification until it is replaced.

1. Deploy this build to the stable domain first. The signed payload’s `domain` must equal that FQDN exactly (`kz.up.railway.app` if that stays the host). `www` would be a different app.
2. Open the Mini App manifest tool: <https://farcaster.xyz/~/developers/mini-apps/manifest> (domain association is also documented at <https://farcaster.xyz/~/developers/domains>).
3. Enter the domain with no scheme and no path. Sign with the custody or auth address of the Farcaster account that should own the app.
4. Put the tool’s `header`, `payload`, and `signature` into the three `FARCASTER_ACCOUNT_ASSOCIATION_*` variables on Railway and restart the service. Do not commit them if you would rather keep the repo on the placeholder; they are public once the manifest is hosted, but the repo should keep the marker until you choose to commit real values.

### Owner test in the Warpcast / Farcaster preview

1. Manifest URL returns JSON: `https://kz.up.railway.app/.well-known/farcaster.json`.
2. Open the developer preview: <https://farcaster.xyz/~/developers/mini-apps/preview> (Warpcast: the Mini Apps developer preview from the same account).
3. Launch `https://kz.up.railway.app/`. Confirm the splash, then the catalogue after `ready()`.
4. Search, open a result, share (compose cast), and add the app. Adding only works on the production domain named in the manifest, not on a tunnel.

## Files

- `docs/farcaster-miniapp-plan.md` — this plan.
- `.env.example` — empty `NEYNAR_API_KEY` and the optional association / origin variables.
- `server/lib/farcasterPublic.js` — manifest, embed, origin, button-title clip.
- `server/lib/miniappEmbedImage.js` — 3:2 PNG renderer.
- `server/lib/neynar.js` — optional profile lookup.
- `server/lib/quickAuthVerify.js` — JWT check.
- `server/lib/miniappNotifications.js` — token store and welcome send.
- `server/lib/miniappWebhook.js` — verified webhook handler.
- `server/index.js` — new routes and HTML inject. Existing handlers stay.
- `src/mini/FarcasterMode.jsx` — detection gate.
- `src/mini/MiniApp.jsx`, `src/mini/mini.css` — mini UI.
- `src/App.jsx` — branch only. Web routes stay in their current tree.
- `index.html` — embed placeholder, pending-host CSS, no visual change for a top-level browser.
- `vite.config.js` — dev embed inject and proxy for `/.well-known` and the PNG route.
- `public/miniapp/` — icon, splash, og, hero.
- `scripts/generate-miniapp-assets.mjs`, `scripts/validate-farcaster.mjs`, `scripts/test-miniapp.mjs`, `scripts/preview-miniapp.mjs`.
- `package.json` — `@farcaster/miniapp-sdk`, `@farcaster/miniapp-node`, `@farcaster/quick-auth`, `@farcaster/miniapp-core`. `sharp` moves to `dependencies` so production can render embed PNGs.

## Blast radius

- Normal top-level browsing does not import the SDK, does not call `ready()`, does not show a Farcaster login, and does not change existing routes or API payloads.
- The only early HTML change outside an embed is a class (`fc-mini-pending`) set when the page is already inside an iframe or WebView, so the dark background does not flash before detection. A top-level document never gets that class.
- If an iframe is not a Farcaster host, detection fails closed to the existing UI.
- New endpoints are additive: `/.well-known/farcaster.json`, `/miniapp/embed.png`, `/api/miniapp/embed`, `/api/mini/me`, `/api/miniapp/webhook`, `/api/miniapp/notifications` (counts only, no tokens).
- Dev proxy: Vite was forwarding every path that starts with `/api`, which also caught `/apis/:id` and returned the API 404 JSON. The proxy is now `/api/` so direct loads of catalogue pages stay on the SPA. API routes are unchanged.
- Mini mode is a second render tree for the same URLs. The existing page components are what a normal browser still mounts.
- `NEYNAR_API_KEY` is read in server modules only. Notification tokens are written under `.data/` and gitignored.
- Railway ephemeral disk: a redeploy can drop `.data/miniapp-notifications.json`. Users can add the app again. This does not affect the catalogue.

## E2E checklist

Plain web:

- Open `/` in a normal browser. The existing dark catalogue, logo, and search render.
- `fc-mini` is absent, `__QAZAQ_MINI_READY__` is unset, and the SDK is not asked to `ready()`.
- `/api/search` and `/api/catalogue` still respond.
- `/apis/:id` still follows the existing redirect into a company hub.

Mini app:

- A parent frame that speaks the Mini App channel gets `isInMiniApp() === true`.
- The iframe calls `sdk.actions.ready()` and shows the light catalogue, not the dark chrome.
- Context user personalises the header. Share calls `composeCast` with the page URL. Category changes call haptics when enabled.
- `/` and `/apis/:id` HTML each contain a parseable `fc:miniapp` tag whose `imageUrl` differs.
- Manifest parses with the official `domainManifestSchema`. Icon and splash match the spec sizes. Embed PNG is 1200×800.
- With no `NEYNAR_API_KEY`, `/api/mini/me` still rejects a missing token and the webhook returns 503 without writing tokens. The UI still loads.

## Verification

- `node scripts/test-miniapp.mjs` — schema, image sizes, notification store, key redaction.
- `node scripts/validate-farcaster.mjs` against the local dev servers — live manifest, both embeds, embed PNG.
- `node scripts/preview-miniapp.mjs` — screenshots of the plain site and the mini-app host, plus a check that `ready()` ran only in the iframe.
- `npx vite build` — client build. Existing `node scripts/test-suggest-eval.mjs` if it completes in this environment.
- Confirm the built client assets do not contain `NEYNAR_API_KEY`.

## Rollback

Revert the commit. The web UI and existing API handlers are untouched in place, so a revert restores the previous server and client. Delete `.data/miniapp-notifications.json` if a local token file was created. Unset the Railway variables if any were added. No migration.

## Open questions

- Confirm the owner’s key is a Neynar key. Webhook verification and profile lookup both call Neynar with `NEYNAR_API_KEY`. A Warpcast-only key would not fit this path.
- Sign the association for the final domain before announcing the app. The FQDN is permanent for that mini app.
- Notification tokens on Railway sit on ephemeral disk. A volume or Redis is a follow-up if welcomes must survive deploys.
- No wallet until the product has an on-chain action worth a transaction.
