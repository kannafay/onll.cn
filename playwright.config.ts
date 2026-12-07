import { defineConfig } from "@playwright/test"

const baseURL = process.env.PLAYWRIGHT_BASE_URL || "http://127.0.0.1:4179"

export default defineConfig({
  testDir: "./tests/e2e",
  workers: 2,
  use: {
    baseURL,
    locale: "zh-CN",
    reducedMotion: "reduce",
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: {
        browserName: "chromium",
        channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL,
      },
    },
    { name: "webkit", use: { browserName: "webkit" } },
  ],
  webServer: process.env.PLAYWRIGHT_BASE_URL
    ? undefined
    : {
        // This preview serves the completed build alongside a developer's preview.
        command:
          "pnpm run build && pnpm exec vite preview --host 127.0.0.1 --port 4179 --strictPort --bypass-lock",
        url: baseURL,
      },
})
