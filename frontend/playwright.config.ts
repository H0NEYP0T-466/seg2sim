import { defineConfig } from "@playwright/test";
export default defineConfig({
  webServer: [
    {
      command: "cd ../backend && .venv/bin/uvicorn app.main:app",
      url: "http://127.0.0.1:8000/api/health",
      reuseExistingServer: true,
    },
    {
      command: "npm run dev -- --host 127.0.0.1",
      url: "http://127.0.0.1:5173",
      reuseExistingServer: true,
    },
  ],
  testMatch: "**/*.spec.ts",
  use: {
    baseURL: "http://127.0.0.1:5173",
    viewport: { width: 1360, height: 900 },
    launchOptions: { executablePath: process.env.CHROME },
  },
});
