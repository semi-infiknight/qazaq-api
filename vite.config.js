import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { buildEmbed, DEFAULT_APP_ORIGIN, injectEmbedHtml, shareDescriptor } from "./server/lib/farcasterPublic.js";

function farcasterEmbedDevPlugin() {
  return {
    name: "farcaster-embed",
    async transformIndexHtml(html, ctx) {
      if (!ctx.server) return html;
      const requestPath = String(ctx.originalUrl || "/").split("?")[0];
      let embed = null;
      try {
        const res = await fetch(
          `http://127.0.0.1:8787/api/miniapp/embed?path=${encodeURIComponent(requestPath)}`,
        );
        if (res.ok) embed = await res.json();
      } catch {
        embed = null;
      }
      if (!embed) {
        embed = buildEmbed({
          origin: DEFAULT_APP_ORIGIN,
          page: shareDescriptor(requestPath),
        });
      }
      return injectEmbedHtml(html, embed);
    },
  };
}

export default defineConfig({
  plugins: [react(), farcasterEmbedDevPlugin()],
  server: {
    host: "0.0.0.0",
    port: 5173,
    proxy: {
      // Trailing slash so /apis/:id stays on the Vite SPA instead of the API server.
      "/api/": { target: "http://localhost:8787", changeOrigin: true },
      "/openapi.json": { target: "http://localhost:8787", changeOrigin: true },
      "/health": { target: "http://localhost:8787", changeOrigin: true },
      "/og": { target: "http://localhost:8787", changeOrigin: true },
      "/.well-known": { target: "http://localhost:8787", changeOrigin: true },
      "/miniapp/embed.png": { target: "http://localhost:8787", changeOrigin: true },
    },
  },
});
