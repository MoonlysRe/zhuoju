import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

// Playwright used to serve only the built web bundle, so `/v1/similarity` hit a
// dead proxy and every page error that mentioned the API was real. The browser
// suite now starts the real API against a small fixture pack: that exercises the
// same route, the same OpenCC normalization and the same local index that
// production uses, instead of mocking the endpoint under test.
const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const defaultProjectRoot = resolve(scriptDirectory, "..");
const apiPort = 8000;
const emptyDatabaseUrl = "";
const fixtureManifestSegments = [
  "apps",
  "api",
  "tests",
  "fixtures",
  "poetry-pack",
  "latest.json"
];

export function buildE2eApiPlan(projectRoot = defaultProjectRoot) {
  const manifestPath = join(projectRoot, ...fixtureManifestSegments);
  const pythonCommand =
    process.platform === "win32"
      ? join(projectRoot, ".venv", "Scripts", "python.exe")
      : join(projectRoot, ".venv", "bin", "python");

  return {
    projectRoot,
    manifestPath,
    pythonCommand,
    // A relative --app-dir is fine because the child always runs with the
    // project root as its cwd, even when the script is invoked from elsewhere.
    apiArgs: [
      "-m",
      "uvicorn",
      "app.main:app",
      "--app-dir",
      "apps/api",
      "--host",
      "127.0.0.1",
      "--port",
      String(apiPort),
      "--no-access-log"
    ],
    apiCwd: projectRoot,
    environment: {
      // The fixture pack is small and deterministic; the shipped pack is
      // hundreds of megabytes and would make the suite slow and fragile.
      ZHUOJU_DATA_PACK_MANIFEST: manifestPath,
      // An explicit empty DATABASE_URL is the point of this script. A real
      // PostgreSQL URL in CI would answer with an empty candidate pool and the
      // API would return zero matches, which is indistinguishable from "no
      // similar line" and would fail the suite for the wrong reason.
      DATABASE_URL: emptyDatabaseUrl,
      ZHUOJU_ENV: "test"
    }
  };
}

function errorSummary(error) {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return String(error);
}

export function formatStartupFailure(error) {
  return `启动 e2e API 失败：${errorSummary(error)}`;
}

function reportMissingPython(pythonCommand) {
  console.error(
    [
      `缺少 Python 虚拟环境：${pythonCommand}`,
      "e2e 需要在本机启动真实 API，请先在项目根目录准备虚拟环境：",
      "  python -m venv .venv",
      '  .venv\\Scripts\\pip install -e "./apps/api[dev]"   # Windows',
      '  .venv/bin/pip install -e "./apps/api[dev]"        # macOS / Linux',
      ""
    ].join("\n")
  );
}

function reportMissingManifest(manifestPath) {
  console.error(
    [
      `缺少 e2e 诗词资料包 manifest：${manifestPath}`,
      "该夹具是 sharded-v1 格式，包含《詠柳》等少量诗句，供本地相似检查使用。",
      "请先生成或恢复该夹具，再重新运行 e2e。",
      ""
    ].join("\n")
  );
}

export function assertPrerequisites(plan = buildE2eApiPlan()) {
  if (!existsSync(plan.pythonCommand)) {
    reportMissingPython(plan.pythonCommand);
    process.exit(1);
  }
  if (!existsSync(plan.manifestPath)) {
    reportMissingManifest(plan.manifestPath);
    process.exit(1);
  }
}

function forwardExitCode(code, signal) {
  if (typeof code === "number") {
    process.exitCode = code;
    return;
  }
  // No exit code means the process was terminated by a signal. Treat our own
  // shutdown signals as a clean stop and anything else as a failure.
  process.exitCode = signal === "SIGINT" || signal === "SIGTERM" ? 0 : 1;
}

export function startE2eApi(plan = buildE2eApiPlan()) {
  assertPrerequisites(plan);

  console.log(`正在启动 e2e API：http://127.0.0.1:${apiPort}/health`);
  console.log(`数据包 manifest：${plan.manifestPath}`);

  const child = spawn(plan.pythonCommand, plan.apiArgs, {
    cwd: plan.apiCwd,
    env: { ...process.env, ...plan.environment },
    stdio: "inherit",
    windowsHide: true
  });

  let shuttingDown = false;

  const shutdown = (signal) => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    if (child.exitCode !== null || child.signalCode !== null) {
      return;
    }
    child.kill(signal);
    // On Windows the signal is ignored and the process is killed abruptly; on
    // POSIX uvicorn closes its listeners and exits. Escalate only if it hangs.
    const escalation = setTimeout(() => {
      if (child.exitCode === null && child.signalCode === null) {
        child.kill("SIGKILL");
      }
    }, 5_000);
    escalation.unref();
  };

  child.once("error", (error) => {
    console.error(formatStartupFailure(error));
    process.exitCode = 1;
  });
  child.once("exit", (code, signal) => forwardExitCode(code, signal));

  process.once("SIGINT", () => shutdown("SIGINT"));
  process.once("SIGTERM", () => shutdown("SIGTERM"));

  return child;
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  startE2eApi();
}
