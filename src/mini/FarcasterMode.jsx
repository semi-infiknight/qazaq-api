import { useEffect, useState } from "react";
import MiniApp from "./MiniApp.jsx";
import { FarcasterContext, mayBeMiniAppHost } from "./farcasterContext.js";
import "./mini.css";

function Splash() {
  return (
    <div className="fc-mini-splash" role="status" aria-live="polite">
      <img src="/miniapp/splash.png" alt="" width="72" height="72" />
      <p>Opening Qazaq Stack</p>
    </div>
  );
}

export default function FarcasterMode({ children }) {
  const [state, setState] = useState(() => ({
    mode: mayBeMiniAppHost() ? "pending" : "web",
    sdk: null,
    context: null,
  }));

  useEffect(() => {
    if (state.mode !== "pending") return undefined;
    let cancel = false;

    (async () => {
      try {
        const { sdk } = await import("@farcaster/miniapp-sdk");
        const inMini = await sdk.isInMiniApp(1500);
        if (cancel) return;
        if (!inMini) {
          document.documentElement.classList.remove("fc-mini-pending");
          setState({ mode: "web", sdk: null, context: null });
          return;
        }
        const context = await sdk.context;
        document.documentElement.classList.add("fc-mini");
        document.documentElement.classList.remove("fc-mini-pending");
        if (!cancel) setState({ mode: "mini", sdk, context });
      } catch {
        if (cancel) return;
        document.documentElement.classList.remove("fc-mini-pending", "fc-mini");
        setState({ mode: "web", sdk: null, context: null });
      }
    })();

    return () => {
      cancel = true;
    };
  }, [state.mode]);

  useEffect(() => {
    if (state.mode !== "mini") return undefined;
    const linkId = "fc-mini-font";
    if (!document.getElementById(linkId)) {
      const link = document.createElement("link");
      link.id = linkId;
      link.rel = "stylesheet";
      link.href = "https://fonts.googleapis.com/css2?family=Nunito:wght@400;600;700;800&display=swap";
      document.head.appendChild(link);
    }
    const preconnectId = "fc-auth-preconnect";
    if (!document.getElementById(preconnectId)) {
      const link = document.createElement("link");
      link.id = preconnectId;
      link.rel = "preconnect";
      link.href = "https://auth.farcaster.xyz";
      document.head.appendChild(link);
    }
    return undefined;
  }, [state.mode]);

  if (state.mode === "pending") return <Splash />;
  if (state.mode === "mini") {
    return (
      <FarcasterContext.Provider value={state}>
        <MiniApp />
      </FarcasterContext.Provider>
    );
  }
  return children;
}
