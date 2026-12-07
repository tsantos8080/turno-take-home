import { defineConfig } from "@playwright/test";

const frontendUrl = "http://localhost:13000";
const backendUrl = "http://localhost:18000";

export default defineConfig({
  testMatch: "*.spec.ts",
  reporter: "list",
  workers: 1,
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
      command: "npm run dev -- --hostname localhost --port 13000",
      cwd: "../frontend",
      url: frontendUrl,
      env: { NEXT_PUBLIC_API_URL: backendUrl, NEXT_TELEMETRY_DISABLED: "1" },
      timeout: 120_000,
    },
  ],
});
