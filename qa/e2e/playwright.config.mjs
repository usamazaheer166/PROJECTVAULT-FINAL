import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: ".",
  timeout: 60000,
  use: {
    baseURL: process.env.QA_BASE_URL || "http://localhost:3100",
    trace: "retain-on-failure",
  },
  webServer: process.env.QA_BASE_URL
    ? undefined
    : {
        command: "npx next start -p 3100",
        url: "http://localhost:3100",
        reuseExistingServer: true,
        cwd: "../..",
      },
  projects: [360, 768, 1440].map((w) => ({
    name: `w${w}`,
    use: { viewport: { width: w, height: 900 } },
  })),
});
