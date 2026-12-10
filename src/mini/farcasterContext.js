import { createContext, useContext } from "react";

export const FarcasterContext = createContext(null);

export function useFarcaster() {
  return useContext(FarcasterContext);
}

export function mayBeMiniAppHost() {
  if (typeof window === "undefined") return false;
  return Boolean(window.ReactNativeWebView) || window.parent !== window;
}
