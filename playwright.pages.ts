import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  testMatch: "hosted.pw.ts",
  workers: 1,
  timeout: 90000,
  expect: { timeout: 45000 },
  use: {
    channel: process.env.PW_CHANNEL || "chrome",
    actionTimeout: 10000,
    baseURL:
      process.env.PAGES_URL || "https://chetanagarwal656-ux.github.io/antar/",
  },
});
