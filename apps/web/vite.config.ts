import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/v1": {
        target: process.env.ZHUOJU_API_TARGET ?? "http://127.0.0.1:8000"
      },
      "/health": {
        target: process.env.ZHUOJU_API_TARGET ?? "http://127.0.0.1:8000"
      }
    }
  },
  worker: {
    format: "es"
  },
  test: {
    environment: "jsdom",
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
    restoreMocks: true
  }
});
