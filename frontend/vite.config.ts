import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "API_");
  return {
    plugins: [react(), tailwindcss()],
    server: {
      port: 5173,
      // Same origin for the API, so cookies, images and calendar links just work.
      proxy: { "/api": env.API_PROXY_TARGET || "http://localhost:8000" },
      // Docker bind mounts on Windows emit no inotify events, so Vite never
      // notices edits without polling.
      watch: { usePolling: true, interval: 300 },
    },
  };
});
