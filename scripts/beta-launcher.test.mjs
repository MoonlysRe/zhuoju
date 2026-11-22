import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import {
  buildLaunchPlan,
  buildProductionBundle,
  formatLauncherFailure,
  waitForEndpoint
} from "./beta-launcher.mjs";

test("builds a local-only launch plan for the web app and API", () => {
  const plan = buildLaunchPlan("C:\\zhuoju");

  assert.equal(plan.webUrl, "http://127.0.0.1:5173");
  assert.equal(plan.healthUrl, "http://127.0.0.1:8000/health");
  assert.match(plan.apiCommand, /\.venv[\\/]Scripts[\\/]python\.exe$/i);
  assert.match(
    plan.viteEntry,
    /apps[\\/]web[\\/]node_modules[\\/]vite[\\/]bin[\\/]vite\.js$/i
  );
});

test("serves the production bundle so the offline shell is the one under test", () => {
  const plan = buildLaunchPlan("C:\\zhuoju");

  assert.ok(
    plan.buildArgs.join(" ").includes("build"),
    "the launcher must rebuild the bundle before serving it"
  );
  assert.ok(
    plan.webArgs.includes("preview"),
    "the beta launcher must run vite preview instead of the dev server"
  );
  assert.equal(plan.webArgs[0], plan.viteEntry);
});

async function writeExitScript(exitCode) {
  const directory = await mkdtemp(join(tmpdir(), "zhuoju-launcher-"));
  const script = join(directory, "exit.mjs");
  await writeFile(script, `process.exit(${String(exitCode)});`, "utf8");
  return script;
}

test("rejects when the production build fails", async () => {
  const script = await writeExitScript(7);

  await assert.rejects(
    buildProductionBundle({
      buildCommand: process.execPath,
      buildArgs: [script],
      buildCwd: process.cwd()
    }),
    /前端构建失败/
  );
});

test("resolves when the production build succeeds", async () => {
  const script = await writeExitScript(0);

  await buildProductionBundle({
    buildCommand: process.execPath,
    buildArgs: [script],
    buildCwd: process.cwd()
  });
});

test("shows the actionable reason when the launcher cannot start", () => {
  assert.equal(
    formatLauncherFailure(new Error("缺少 Web 启动依赖")),
    "启动失败：缺少 Web 启动依赖"
  );
});

test("waits until a local service is ready", async () => {
  const reservation = createServer();
  await new Promise((resolve, reject) => {
    reservation.once("error", reject);
    reservation.listen(0, "127.0.0.1", resolve);
  });
  const address = reservation.address();
  assert.notEqual(address, null);
  assert.equal(typeof address, "object");
  const port = address.port;
  await new Promise((resolve, reject) => {
    reservation.close((error) => (error ? reject(error) : resolve()));
  });

  const server = createServer((_request, response) => {
    response.writeHead(200, { "content-type": "text/plain" });
    response.end("ok");
  });
  const delay = new Promise((resolve) => setTimeout(resolve, 80));
  const listening = new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", resolve);
  });
  const waiting = waitForEndpoint(`http://127.0.0.1:${port}/health`, {
    timeoutMs: 2_000,
    intervalMs: 20
  });

  try {
    await delay;
    await listening;
    await waiting;
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});

test("reports a clear timeout when a local service never becomes ready", async () => {
  await assert.rejects(
    waitForEndpoint("http://127.0.0.1:1/health", {
      timeoutMs: 120,
      intervalMs: 20
    }),
    /did not become ready/
  );
});
