# Farcaster Mini App plan

## Goal

Package the existing Qazaq Stack website as a Farcaster Mini App (current Mini Apps spec, formerly Frames v2) without designing a second interface. Inside a Farcaster client the page is the same dark catalogue: same components, layout, styles, and routes. The only layout difference is safe-area padding when the host reports insets. In a normal browser nothing about Farcaster runs.

## Scope

In:

- Detect a Farcaster host with `sdk.isInMiniApp()` and only then call the SDK.
- `sdk.actions.ready()` after that check, so the host can dismiss its splash. The website underneath is already the real site.
- Safe-area insets from `sdk.context.client.safeAreaInsets`, applied as CSS variables on top of the site's existing `env(safe-area-inset-*)` rules. Zero insets resolve to the same values the site already uses.
- Existing external links (`<a href="https://…">` and `window.open` of an http(s) URL) call `sdk.actions.openUrl` inside a Farcaster host. The controls are unchanged.
- Light haptics on controls that already exist: `impactOccurred("light")` when the search field is submitted, `selectionChanged` when a catalogue card or category control is activated. Both require the matching host capability, and both stay off when `context.features.haptics` is false.
- `sdk.back.enableWebNavigation()` when the host lists the `back` capability, so the client's back button follows router history. The site does not draw a back button.
- `sdk.actions.addMiniApp()` once per browser, after the first search, category tap, or card open, when the host lists `actions.addMiniApp` and the user has not already added the app. The sheet is the client's. A `localStorage` flag (`qazaq-fc-add-prompted`) stops a second prompt. Nothing is added to the page.
- `/.well-known/farcaster.json` with `accountAssociation` left as `PLACEHOLDER_OWNER_MUST_SIGN` until the owner signs it. Optional env vars can replace the placeholders at runtime without a commit.
- `fc:miniapp` and legacy `fc:frame` meta tags on shareable HTML, plus a per-page 3:2 PNG from `GET /miniapp/embed.png`. Those images use the site's dark ground and the existing Qazaq Stack wordmark.
- Icon (1024×1024 PNG, no alpha) and splash (200×200) are the same wordmark on `#0A0A0A`. Splash background in the manifest is `#0A0A0A`.

Out:

- A separate mini-app screen, light theme, greeting, chips, or new buttons.
- New share, copy, or profile buttons. Copy controls on the site copy code, cURL, or a connector URL to the clipboard. They are not cast or profile actions, so they stay on `navigator.clipboard`. There is no profile control to send to `viewProfile`, and no share control to send to `composeCast`.
- Restyling the catalogue.
- Changing existing `/api/*` response shapes or route paths.
- Deploying, merging, or printing secrets.
- A wallet. There is no on-chain action.

### Native features

Used, with no new visible UI:

- `sdk.isInMiniApp()` as the only gate.
- `sdk.actions.ready()` to dismiss the host splash.
- `sdk.context.client.safeAreaInsets` for padding only.
- `sdk.actions.openUrl` for external links the site already has.
- `sdk.haptics.selectionChanged` and `sdk.haptics.impactOccurred("light")` on existing search, category, and card controls, after a capability check.
- `sdk.back.enableWebNavigation()` when the host advertises `back`.
- `sdk.actions.addMiniApp()` once per browser after the first of those interactions, when the host advertises `actions.addMiniApp`. The prompt is the client's sheet.

Skipped, and why:

- `composeCast` and `viewProfile`: nothing on the page shares a cast or opens a Farcaster profile. Copy buttons copy text. Routing them through the cast composer would replace the copy.
- Quick Auth in the page. A silent token still asks the host to sign in the first time, and no existing surface uses the FID. `GET /api/mini/me` stays unused.
- Wallet, `swapToken`, `sendToken`, `viewToken`: no on-chain flow.
- A Neynar profile lookup in the page. `NEYNAR_API_KEY` is still read only by the server, for webhook verification and an optional profile field on that unused route.

### Backend kept, unused by the UI

These do not render anything and do not run unless a Farcaster client or a caller hits them. They stay so the manifest's `webhookUrl` is real and the owner can set `NEYNAR_API_KEY` later without another code change.

- `POST /api/miniapp/webhook` verifies events with Neynar when `NEYNAR_API_KEY` is set, stores notification tokens in gitignored `.data/`, and can send one welcome notification. With the key unset it returns 503 and stores nothing.
- `GET /api/mini/me` verifies a Quick Auth JWT and, if the key is set, attaches the public Neynar profile. The page never calls it.
- `GET /api/miniapp/notifications` returns a subscriber count only, never tokens.

### Developer API key

`NEYNAR_API_KEY` is optional and server-side only. Set it on the Railway service that runs `npm start` (service variables, runtime, not a Vite build arg). The website and the mini app both load without it.

## Approach

1. Top-level window: do not import `@farcaster/miniapp-sdk`. Render the existing layout and routes.
2. Iframe or WebView: render that same tree immediately. In the background, dynamic-import the SDK and call `isInMiniApp()`. If it is false, stop. If it is true, set safe-area variables, route external links through `openUrl`, enable web back navigation when the host supports it, arm haptics and the one-time add prompt on existing controls, and call `ready()`.
3. Manifest and embed URLs use `https://kz.up.railway.app` (override with `PUBLIC_APP_ORIGIN` or `RAILWAY_PUBLIC_DOMAIN`). Localhost is never written into the manifest.
4. `accountAssociation` stays the three placeholder strings unless `FARCASTER_ACCOUNT_ASSOCIATION_HEADER`, `FARCASTER_ACCOUNT_ASSOCIATION_PAYLOAD`, and `FARCASTER_ACCOUNT_ASSOCIATION_SIGNATURE` are all set.

### Signing `accountAssociation` (owner)

The placeholder is not a signature. Clients reject domain verification until it is replaced.

1. Deploy this build to the stable domain first. The signed payload's `domain` must equal that FQDN exactly (`kz.up.railway.app` if that stays the host). `www` would be a different app.
2. Open https://farcaster.xyz/~/developers/mini-apps/manifest (domain association is also documented at https://farcaster.xyz/~/developers/domains).
3. Enter the domain with no scheme and no path. Sign with the custody or auth address of the account that should own the app.
4. Put the tool's `header`, `payload`, and `signature` into the three `FARCASTER_ACCOUNT_ASSOCIATION_*` variables on Railway and restart. Leave the repo on the placeholder.

### Owner test in the preview

1. `https://kz.up.railway.app/.well-known/farcaster.json` returns JSON.
2. Open https://farcaster.xyz/~/developers/mini-apps/preview and launch `https://kz.up.railway.app/`.
3. After the splash, the page should be the normal dark catalogue. Search and open a result the same way as on the website. An external docs link should open through the client.

## Files

- `docs/farcaster-miniapp-plan.md` — this plan.
- `.env.example` — empty `NEYNAR_API_KEY` and the optional association / origin variables.
- `server/lib/farcasterPublic.js` — manifest and embed.
- `server/lib/miniappEmbedImage.js` — dark wordmark PNGs.
- `server/lib/neynar.js`, `quickAuthVerify.js`, `miniappNotifications.js`, `miniappWebhook.js` — unused by the UI; see above.
- `server/index.js` — manifest, embed, webhook, and HTML inject. Existing handlers stay.
- `src/mini/FarcasterMode.jsx` — detection, `ready()`, external `openUrl`, safe area. Always renders the existing app.
- `src/mini/safe-area.css` — inset overrides that match the current rules when the insets are zero.
- `src/App.jsx` — the existing route tree, wrapped so the detector can run.
- `index.html` — embed placeholder only. No paint change for a top-level browser or an iframe.
- `vite.config.js` — dev embed inject, and a `/api/` proxy so `/apis/:id` stays on the SPA.
- `public/miniapp/` — icon, splash, og, hero.
- `scripts/generate-miniapp-assets.mjs`, `scripts/validate-farcaster.mjs`, `scripts/test-miniapp.mjs`, `scripts/preview-miniapp.mjs`.

## Blast radius

- A normal browser does not import the SDK, does not call `ready()`, and does not get the `fc-mini` class.
- Inside a confirmed host the same components render. Safe-area variables are `0px` unless the host sends insets, and the overrides use `max()` with the site's existing `env(safe-area-inset-*)` values, so a zero inset does not move anything.
- External http(s) links inside a host call `openUrl` instead of leaving the webview. Same anchor, different navigation once the host is confirmed.
- New endpoints are additive. Existing `/api/*` payloads are unchanged.
- Dev proxy is `/api/` so `/apis/:id` is the SPA. Do not widen it back to `/api`.
- Notification tokens, if a client posts a verified webhook, sit in `.data/miniapp-notifications.json`. Railway's disk can drop that file on redeploy. The catalogue does not read it.

## E2E checklist

Plain web, phone width:

- `/` shows the dark catalogue, logo, and cards.
- `fc-mini` is absent, `__QAZAQ_MINI_READY__` is unset, and there is no second shell.

Mini app, same phone width, host insets at zero:

- The iframe shows the same catalogue.
- `ready()` ran.
- No greeting, verify button, or light shell.
- Pixel diff against the plain phone screenshot is 0 when insets are 0. That diff is taken before any haptic or add prompt.
- A catalogue card click then calls `selectionChanged` and, the first time only, `addMiniApp` (`addFrame` on the host). A second interaction does not prompt again.
- An external link click calls `openUrl` and does not add a control.

Manifest and embed:

- Manifest parses with `domainManifestSchema`. Association is the placeholder.
- Home and `/apis/:id` embeds differ and parse. Embed PNG is 1200×800. Icon is 1024×1024 without alpha. Splash is 200×200.
- With no `NEYNAR_API_KEY`, `/api/mini/me` rejects a missing token and the webhook returns 503.

## Verification

- `node scripts/test-miniapp.mjs`
- `node scripts/validate-farcaster.mjs` against the local servers
- `node scripts/test-suggest-eval.mjs`
- `npx vite build`
- `node scripts/preview-miniapp.mjs` writes the phone screenshots and the side-by-side

## Rollback

Revert the commit. The route tree and existing API handlers are the original ones. Delete `.data/miniapp-notifications.json` if a local file was created. Unset Railway variables if any were added.

## Open questions

- Confirm the owner's key is a Neynar key before expecting webhook verification to succeed.
- Sign the association for the final domain before announcing the app. That FQDN is permanent for the mini app.
- Notification tokens on Railway sit on ephemeral disk.
