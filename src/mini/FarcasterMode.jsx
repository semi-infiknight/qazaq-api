import { useEffect } from "react";
import "./safe-area.css";

const ADD_PROMPT_KEY = "qazaq-fc-add-prompted";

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

function hasCapability(capabilities, name) {
  return Array.isArray(capabilities) && capabilities.includes(name);
}

export default function FarcasterMode({ children }) {
  useEffect(() => {
    if (!mayBeMiniAppHost()) return undefined;
    let cancel = false;
    let removeClick = () => {};
    let removeKey = () => {};
    let removeSubmit = () => {};
    let restoreOpen = () => {};
    let navEnabled = false;

    (async () => {
      let sdk;
      try {
        ({ sdk } = await import("@farcaster/miniapp-sdk"));
        const inMini = await sdk.isInMiniApp(1500);
        if (cancel || !inMini) return;

        let context = null;
        try {
          context = await sdk.context;
        } catch {
          context = null;
        }
        if (cancel) return;
        applySafeArea(context?.client?.safeAreaInsets);

        let capabilities = [];
        try {
          const listed = await sdk.getCapabilities();
          if (Array.isArray(listed)) capabilities = listed;
        } catch {
          capabilities = [];
        }
        if (cancel) return;

        const hapticsAllowed = context?.features?.haptics !== false;
        const canSelect = hapticsAllowed && hasCapability(capabilities, "haptics.selectionChanged");
        const canImpact = hapticsAllowed && hasCapability(capabilities, "haptics.impactOccurred");
        const canAdd = hasCapability(capabilities, "actions.addMiniApp") && context?.client?.added !== true;
        let addStarted = false;

        const selection = () => {
          if (!canSelect) return;
          sdk.haptics.selectionChanged().catch(() => {});
        };
        const impact = () => {
          if (!canImpact) return;
          sdk.haptics.impactOccurred("light").catch(() => {});
        };
        const promptAdd = () => {
          if (!canAdd || addStarted) return;
          try {
            if (localStorage.getItem(ADD_PROMPT_KEY) === "1") return;
          } catch {
            return;
          }
          addStarted = true;
          sdk.actions
            .addMiniApp()
            .catch(() => {})
            .finally(() => {
              try {
                localStorage.setItem(ADD_PROMPT_KEY, "1");
              } catch {
                // Private mode can reject storage. The in-memory guard still holds for this load.
              }
            });
        };

        const onClick = (event) => {
          if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          const anchor = event.target?.closest?.("a[href]");
          const url = externalHttpUrl(anchor);
          if (url && !event.defaultPrevented) {
            event.preventDefault();
            sdk.actions.openUrl(url).catch(() => {
              window.open(url, "_blank", "noopener,noreferrer");
            });
            return;
          }
          if (event.target?.closest?.("a.api-card, a.catalogue-search-row, .service-browse-card")) {
            selection();
            promptAdd();
          }
        };
        const onKeyDown = (event) => {
          if (event.key !== "Enter" || event.shiftKey) return;
          const field = event.target?.closest?.("textarea.ai-input-field");
          if (!field || !field.value.trim() || !field.closest("form.ai-input")) return;
          impact();
          promptAdd();
        };
        const onSubmit = (event) => {
          const form = event.target;
          if (!(form instanceof HTMLFormElement) || !form.classList.contains("ai-input")) return;
          impact();
          promptAdd();
        };

        document.addEventListener("click", onClick, true);
        document.addEventListener("keydown", onKeyDown, true);
        document.addEventListener("submit", onSubmit, true);
        removeClick = () => document.removeEventListener("click", onClick, true);
        removeKey = () => document.removeEventListener("keydown", onKeyDown, true);
        removeSubmit = () => document.removeEventListener("submit", onSubmit, true);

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

        if (hasCapability(capabilities, "back")) {
          try {
            await sdk.back.enableWebNavigation();
            navEnabled = true;
          } catch {
            navEnabled = false;
          }
        }
        if (cancel) {
          if (navEnabled) sdk.back.disableWebNavigation().catch(() => {});
          return;
        }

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
      removeKey();
      removeSubmit();
      restoreOpen();
      clearSafeArea();
      if (navEnabled) {
        import("@farcaster/miniapp-sdk")
          .then(({ sdk }) => sdk.back.disableWebNavigation())
          .catch(() => {});
      }
    };
  }, []);

  return children;
}
