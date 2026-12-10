import { useEffect } from "react";
import "./safe-area.css";

function mayBeMiniAppHost() {
  if (typeof window === "undefined") return false;
  return Boolean(window.ReactNativeWebView) || window.parent !== window;
}

function applySafeArea(insets) {
  const root = document.documentElement;
  const edge = (value) => `${Math.max(0, Number(value) || 0)}px`;
  root.style.setProperty("--fc-safe-top", edge(insets?.top));
  root.style.setProperty("--fc-safe-right", edge(insets?.right));
  root.style.setProperty("--fc-safe-bottom", edge(insets?.bottom));
  root.style.setProperty("--fc-safe-left", edge(insets?.left));
  root.classList.add("fc-mini");
}

function clearSafeArea() {
  const root = document.documentElement;
  root.classList.remove("fc-mini");
  for (const name of ["--fc-safe-top", "--fc-safe-right", "--fc-safe-bottom", "--fc-safe-left"]) {
    root.style.removeProperty(name);
  }
}

function externalHttpUrl(anchor) {
  if (!anchor?.href) return null;
  let url;
  try {
    url = new URL(anchor.href, window.location.href);
  } catch {
    return null;
  }
  if (url.origin === window.location.origin) return null;
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  return url.toString();
}

export default function FarcasterMode({ children }) {
  useEffect(() => {
    if (!mayBeMiniAppHost()) return undefined;
    let cancel = false;
    let removeClick = () => {};
    let restoreOpen = () => {};

    (async () => {
      try {
        const { sdk } = await import("@farcaster/miniapp-sdk");
        const inMini = await sdk.isInMiniApp(1500);
        if (cancel || !inMini) return;

        let insets = null;
        try {
          const context = await sdk.context;
          insets = context?.client?.safeAreaInsets || null;
        } catch {
          insets = null;
        }
        if (cancel) return;
        applySafeArea(insets);

        const onClick = (event) => {
          if (event.defaultPrevented || event.button !== 0) return;
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          const anchor = event.target?.closest?.("a[href]");
          const url = externalHttpUrl(anchor);
          if (!url) return;
          event.preventDefault();
          sdk.actions.openUrl(url).catch(() => {
            window.open(url, "_blank", "noopener,noreferrer");
          });
        };
        document.addEventListener("click", onClick, true);
        removeClick = () => document.removeEventListener("click", onClick, true);

        const originalOpen = window.open.bind(window);
        window.open = (url, ...rest) => {
          if (typeof url === "string" && /^https?:\/\//i.test(url)) {
            sdk.actions.openUrl(url).catch(() => originalOpen(url, ...rest));
            return null;
          }
          return originalOpen(url, ...rest);
        };
        restoreOpen = () => {
          window.open = originalOpen;
        };

        await sdk.actions.ready();
        if (!cancel) {
          window.__QAZAQ_MINI_READY__ = { called: true, ok: true, at: Date.now() };
        }
      } catch (err) {
        if (!cancel) {
          window.__QAZAQ_MINI_READY__ = {
            called: true,
            ok: false,
            error: String(err?.message || err),
            at: Date.now(),
          };
        }
      }
    })();

    return () => {
      cancel = true;
      removeClick();
      restoreOpen();
      clearSafeArea();
    };
  }, []);

  return children;
}
