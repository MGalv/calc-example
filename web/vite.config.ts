import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// Dev server proxy: browser → Vite → API (avoids CORS during local / Docker dev).
// In Docker Compose, set VITE_DOCKER_API=http://api:8080 for the web service.
const apiProxyTarget =
  process.env.VITE_DOCKER_API ?? "http://127.0.0.1:8080";

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/v1": {
        target: apiProxyTarget,
        changeOrigin: true,
      },
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: "./src/test/setup.ts",
    globals: false,
    coverage: {
      provider: "v8",
      reporter: ["text", "html"],
      reportsDirectory: "./coverage",
    },
  },
});
