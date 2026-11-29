import { defineConfig, devices } from "@playwright/test";

const E2E_DB = process.env.E2E_DATABASE_URL ?? "postgresql://lianc:lianc@localhost:5432/lianc_e2e?schema=public";
const PORT = 3100;

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 120_000,
  expect: { timeout: 15_000 },
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "off",
    launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    // 每次运行前重置 e2e 库并导入种子 + 演示数据（需先 npm run build）
    command: `npx prisma migrate deploy && npx tsx tests/reset-test-db.ts && rm -rf data/e2e-storage data/e2e-uploads && npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/`,
    timeout: 180_000,
    reuseExistingServer: false,
    env: {
      DATABASE_URL: E2E_DB,
      DEMO_MODE: "true",
      DISABLE_RATE_LIMIT: "true",
      APP_URL: `http://localhost:${PORT}`,
      SESSION_SECRET: "e2e-secret-e2e-secret-e2e-secret",
      STORAGE_DRIVER: "local",
      STORAGE_LOCAL_DIR: "./data/e2e-storage",
      UPLOAD_TMP_DIR: "./data/e2e-uploads",
      PRISMA_SKIP_POSTINSTALL_GENERATE: "true",
    },
  },
});
