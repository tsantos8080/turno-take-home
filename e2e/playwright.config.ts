import { defineConfig } from "@playwright/test";

const frontendPort = Number(process.env.E2E_FRONTEND_PORT ?? 13000);
const backendPort = Number(process.env.E2E_BACKEND_PORT ?? 18000);
const frontendUrl = `http://localhost:${frontendPort}`;
const backendUrl = `http://localhost:${backendPort}`;

export default defineConfig({
  testMatch: "*.spec.ts",
  reporter: "list",
  workers: 1,
  timeout: 45_000,
  globalTimeout: 240_000,
  use: { baseURL: frontendUrl, browserName: "chromium" },
  webServer: [
    {
      name: "Laravel",
      command: "node support/start-backend.mjs",
      url: `${backendUrl}/up`,
      env: { APP_URL: backendUrl, FRONTEND_URL: frontendUrl },
      gracefulShutdown: { signal: "SIGTERM", timeout: 5_000 },
    },
    {
      name: "Next.js",
      command: `npm run dev -- --hostname localhost --port ${frontendPort}`,
      cwd: "../frontend",
      url: frontendUrl,
      env: { NEXT_PUBLIC_API_URL: backendUrl, NEXT_TELEMETRY_DISABLED: "1" },
      timeout: 120_000,
    },
  ],
});
