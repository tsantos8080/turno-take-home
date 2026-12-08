import { execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, rmSync, unlinkSync, watch, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";

const directory = mkdtempSync(join(tmpdir(), "turno-label-e2e-"));
const database = join(directory, "database.sqlite");
const workerSignal = "start-worker";
const storage = join(directory, "storage");
const backend = fileURLToPath(new URL("../../backend/", import.meta.url));
const router = fileURLToPath(new URL("./laravel-router.php", import.meta.url));
const env = {
  ...process.env,
  APP_ENV: "testing",
  APP_DEBUG: "false",
  APP_KEY: `base64:${randomBytes(32).toString("base64")}`,
  APP_CONFIG_CACHE: join(directory, "config.php"),
  DB_CONNECTION: "sqlite",
  DB_DATABASE: database,
  DB_URL: "",
  LARAVEL_STORAGE_PATH: storage,
  SESSION_DRIVER: "database",
  SESSION_DOMAIN: "null",
  CACHE_STORE: "array",
  LOG_CHANNEL: "stderr",
  LABEL_DISK: "local",
  DEMO_ACCOUNT_PASSWORD: "local-test-fixture",
  EASYPOST_API_KEY: "local-test-fixture",
  E2E_ISOLATED: "1",
  E2E_WORKER_SIGNAL: join(directory, workerSignal),
};

try {
  mkdirSync(join(storage, "framework", "views"), { recursive: true });
  writeFileSync(database, "");
  execFileSync("php", ["artisan", "migrate", "--seed", "--no-interaction"], {
    cwd: backend, env, stdio: "inherit",
  });

  let worker;
  let workerExit;
  let shuttingDown = false;
  function startWorker() {
    if (shuttingDown || worker || !existsSync(env.E2E_WORKER_SIGNAL)) return;
    unlinkSync(env.E2E_WORKER_SIGNAL);

    worker = spawn("php", [router, "queue:work", "database", "--once", "--no-interaction"], {
      cwd: backend, env, stdio: "inherit",
    });
    workerExit = new Promise((resolve) => {
      worker.once("exit", () => {
        worker = undefined;
        resolve();
        startWorker();
      });
      worker.once("error", (error) => {
        console.error(error.message);
        resolve();
      });
    });
  }
  const watcher = watch(directory, (_event, filename) => {
    if (filename === workerSignal) startWorker();
  });

  const backendPort = new URL(env.APP_URL ?? "http://localhost:18000").port;
  const server = spawn("php", ["-S", `127.0.0.1:${backendPort}`, "-t", "public", router], {
    cwd: backend, env, stdio: ["ignore", "inherit", "pipe"],
  });
  const serverNoise = /^\[[^\]]+\] (?:PHP \S+ Development Server .+ started|127\.0\.0\.1:\d+ (?:Accepted|Closing))$/;
  createInterface({ input: server.stderr }).on("line", (line) => {
    if (!serverNoise.test(line)) {
      process.stderr.write(line + "\n");
    }
  });
  process.once("SIGTERM", () => server.kill("SIGTERM"));
  process.once("SIGINT", () => server.kill("SIGINT"));
  try {
    const code = await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.once("exit", resolve);
    });
    process.exitCode = code ?? 0;
  } finally {
    shuttingDown = true;
    watcher.close();
    worker?.kill("SIGTERM");
    await workerExit;
  }
} finally {
  rmSync(directory, { recursive: true, force: true });
}
