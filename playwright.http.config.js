import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/http-ci",
  use: { baseURL: "http://127.0.0.1:4173", launchOptions: { chromiumSandbox: process.env.COVERAGE_LOCAL_SANDBOX === "1" } },
  webServer: {
    command: "python3 -m http.server 4173 --bind 127.0.0.1",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: true,
  },
});
