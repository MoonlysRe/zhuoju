import { readdir, writeFile } from "node:fs/promises";

import react from "@vitejs/plugin-react";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";

async function collectBuiltFiles(
  directory: URL,
  prefix = ""
): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = await Promise.all(
    entries.map(async (entry) => {
      const relative = `${prefix}${entry.name}`;
      const child = new URL(
        `${entry.name}${entry.isDirectory() ? "/" : ""}`,
        directory
      );
      return entry.isDirectory()
        ? collectBuiltFiles(child, `${relative}/`)
        : [relative];
    })
  );
  return files.flat();
}

function offlinePrecachePlugin(): Plugin {
  return {
    name: "zhuoju-offline-precache",
    apply: "build",
    async closeBundle() {
      const outputDirectory = new URL("./dist/", import.meta.url);
      const files = (await collectBuiltFiles(outputDirectory))
        .filter(
          (file) =>
            !file.startsWith("data-packs/") &&
            file !== "sw-precache.json"
        )
        .map((file) => (file === "index.html" ? "/" : `/${file}`));
      await writeFile(
        new URL("sw-precache.json", outputDirectory),
        JSON.stringify(files, null, 2),
        "utf8"
      );
    }
  };
}

export default defineConfig({
  plugins: [react(), offlinePrecachePlugin()],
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
    maxWorkers: 4,
    testTimeout: 15_000,
    restoreMocks: true
  }
});
