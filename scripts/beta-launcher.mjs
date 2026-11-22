import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const defaultProjectRoot = resolve(scriptDirectory, "..");
const webPort = 5173;
const apiPort = 8000;
const startupTimeoutMs = 30_000;

function delay(milliseconds) {
  return new Promise((resolveDelay) => setTimeout(resolveDelay, milliseconds));
}

export function buildLaunchPlan(projectRoot = defaultProjectRoot) {
  const pythonCommand =
    process.platform === "win32"
      ? join(projectRoot, ".venv", "Scripts", "python.exe")
      : join(projectRoot, ".venv", "bin", "python");
  const viteEntry = join(
    projectRoot,
    "apps",
    "web",
    "node_modules",
    "vite",
    "bin",
    "vite.js"
  );

  return {
    projectRoot,
    webUrl: `http://127.0.0.1:${webPort}`,
    healthUrl: `http://127.0.0.1:${apiPort}/health`,
    apiCommand: pythonCommand,
    apiArgs: [
      "-m",
      "uvicorn",
      "app.main:app",
      "--app-dir",
      join(projectRoot, "apps", "api"),
      "--host",
      "127.0.0.1",
      "--port",
      String(apiPort),
      "--no-access-log"
    ],
    apiCwd: projectRoot,
    buildCommand: process.platform === "win32" ? (process.env.ComSpec ?? "cmd.exe") : "pnpm",
    // cmd.exe parses one command string; no shell:true means Node never
    // re-joins arguments, so a project path containing spaces cannot break it.
    buildArgs:
      process.platform === "win32"
        ? ["/d", "/s", "/c", "pnpm build"]
        : ["build"],
    buildCwd: projectRoot,
    viteEntry,
    // The beta build is served as a production bundle so the Service Worker,
    // the offline precache manifest and route chunks are the ones under test.
    webArgs: [
      viteEntry,
      "preview",
      "--host",
      "127.0.0.1",
      "--port",
      String(webPort),
      "--strictPort"
    ],
    webCwd: join(projectRoot, "apps", "web")
  };
}

function errorSummary(error) {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return String(error);
}

export function formatLauncherFailure(error) {
  return `启动失败：${errorSummary(error)}`;
}

export async function waitForEndpoint(
  url,
  {
    timeoutMs = startupTimeoutMs,
    intervalMs = 250,
    requestTimeoutMs = 1_000
  } = {}
) {
  const deadline = Date.now() + timeoutMs;
  let lastError = null;

  while (Date.now() < deadline) {
    const remaining = deadline - Date.now();
    const controller = new AbortController();
    const requestTimer = setTimeout(
      () => controller.abort(),
      Math.max(1, Math.min(requestTimeoutMs, remaining))
    );

    try {
      const response = await fetch(url, {
        signal: controller.signal,
        redirect: "manual"
      });
      if (response.ok) {
        return;
      }
      lastError = new Error(`HTTP ${response.status}`);
    } catch (error) {
      lastError = error;
    } finally {
      clearTimeout(requestTimer);
    }

    const sleepTime = Math.min(intervalMs, deadline - Date.now());
    if (sleepTime > 0) {
      await delay(sleepTime);
    }
  }

  throw new Error(
    `${url} did not become ready within ${timeoutMs}ms (${errorSummary(lastError)})`
  );
}

async function endpointIsReady(url) {
  try {
    const response = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(1_000)
    });
    return response.ok;
  } catch {
    return false;
  }
}

function launchChild({ label, command, args, cwd }) {
  const child = spawn(command, args, {
    cwd,
    env: process.env,
    stdio: "inherit",
    windowsHide: true
  });
  child.label = label;
  return child;
}

function stopChild(child) {
  if (child.exitCode === null && child.signalCode === null) {
    child.kill("SIGTERM");
  }
}

function openBrowser(url) {
  const command =
    process.platform === "win32"
      ? "cmd.exe"
      : process.platform === "darwin"
        ? "open"
        : "xdg-open";
  const args =
    process.platform === "win32"
      ? ["/d", "/s", "/c", "start", "", url]
      : [url];
  const child = spawn(command, args, {
    detached: true,
    stdio: "ignore",
    windowsHide: true
  });
  child.unref();
}

function validatePrerequisites(plan) {
  if (!existsSync(plan.apiCommand)) {
    throw new Error(
      `缺少 Python 虚拟环境：${plan.apiCommand}\n请先按 README 完成项目初始化。`
    );
  }
  if (!existsSync(plan.viteEntry)) {
    throw new Error(
      `缺少 Web 启动依赖：${plan.viteEntry}\n请先在项目根目录运行 pnpm install。`
    );
  }
}

export function buildProductionBundle(plan) {
  return new Promise((resolveBuild, rejectBuild) => {
    const child = spawn(plan.buildCommand, plan.buildArgs, {
      cwd: plan.buildCwd,
      env: process.env,
      stdio: "inherit",
      windowsHide: true
    });
    child.once("error", (error) => {
      rejectBuild(
        new Error(
          `无法执行前端构建（${errorSummary(error)}）。请在项目根目录手动运行 pnpm build。`
        )
      );
    });
    child.once("exit", (code) => {
      if (code === 0) {
        resolveBuild();
        return;
      }
      rejectBuild(
        new Error(
          `前端构建失败（退出码 ${String(code)}）。请在项目根目录运行 pnpm build 查看完整错误。`
        )
      );
    });
  });
}

export async function runBetaLauncher() {
  const plan = buildLaunchPlan();
  validatePrerequisites(plan);

  const [apiReady, webReady] = await Promise.all([
    endpointIsReady(plan.healthUrl),
    endpointIsReady(plan.webUrl)
  ]);

  if (apiReady && webReady) {
    console.log("琢句内测版已经在运行，正在打开浏览器。");
    openBrowser(plan.webUrl);
    return;
  }
  if (apiReady || webReady) {
    throw new Error(
      "检测到琢句只启动了一半。请先关闭占用 8000 或 5173 端口的旧进程，再重试。"
    );
  }

  console.log("正在构建内测版前端（首次或代码变动后需要一点时间）……");
  await buildProductionBundle(plan);

  console.log("正在启动琢句内测版，请稍候……");
  const children = [
    launchChild({
      label: "API",
      command: plan.apiCommand,
      args: plan.apiArgs,
      cwd: plan.apiCwd
    }),
    launchChild({
      label: "Web",
      command: process.execPath,
      args: plan.webArgs,
      cwd: plan.webCwd
    })
  ];

  let shuttingDown = false;
  let startupComplete = false;
  let startupFailureReject;
  const startupFailure = new Promise((_resolve, reject) => {
    startupFailureReject = reject;
  });
  startupFailure.catch(() => {});

  for (const child of children) {
    child.once("error", (error) => {
      if (!startupComplete && startupFailureReject) {
        startupFailureReject(
          new Error(`${child.label} 启动失败：${errorSummary(error)}`)
        );
      }
    });
    child.once("exit", (code, signal) => {
      if (!startupComplete && !shuttingDown && startupFailureReject) {
        startupFailureReject(
          new Error(
            `${child.label} 在服务就绪前退出（code=${String(code)}, signal=${String(signal)}）。`
          )
        );
      }
    });
  }

  const shutdown = async (exitCode = 0) => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    for (const child of children) {
      stopChild(child);
    }
    process.exitCode = exitCode;
  };

  process.once("SIGINT", () => void shutdown(0));
  process.once("SIGTERM", () => void shutdown(0));
  process.once("SIGHUP", () => void shutdown(0));

  try {
    await Promise.race([
      Promise.all([
        waitForEndpoint(plan.healthUrl),
        waitForEndpoint(plan.webUrl)
      ]),
      startupFailure
    ]);
  } catch (error) {
    await shutdown(1);
    throw error;
  }

  startupComplete = true;
  console.log(`琢句内测版已就绪：${plan.webUrl}`);
  console.log("使用期间请保持此窗口开启；关闭窗口或按 Ctrl+C 即可停止。");
  openBrowser(plan.webUrl);

  const firstExit = await Promise.race(
    children.map(
      (child) =>
        new Promise((resolveExit) => {
          child.once("exit", (code, signal) =>
            resolveExit({ child, code, signal })
          );
        })
    )
  );
  if (!shuttingDown) {
    console.error(
      `${firstExit.child.label} 已意外退出（code=${String(firstExit.code)}, signal=${String(firstExit.signal)}）。`
    );
    await shutdown(1);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runBetaLauncher().catch((error) => {
    console.error(formatLauncherFailure(error));
    process.exitCode = 1;
  });
}
