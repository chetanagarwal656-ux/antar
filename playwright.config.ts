import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  timeout: 65000,
  expect: { timeout: 35000 },
  workers: 1,
  use: {
    channel: process.env.PW_CHANNEL || "chrome",
    baseURL: "http://127.0.0.1:8722",
    actionTimeout: 7000,
  },
  webServer: {
    command: "python -m uvicorn src.main:app --port 8722",
    url: "http://127.0.0.1:8722",
    reuseExistingServer: false,
  },
});
