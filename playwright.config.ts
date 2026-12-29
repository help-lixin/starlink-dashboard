import { defineConfig, devices } from '@playwright/test';

/**
 * E2E 配置（三种模式）：
 *
 * 1. 本地开发集成测试（推荐工作流，改完即测，无需发版）：
 *      E2E_TOKEN=<jwt> npx playwright test e2e/integration.spec.ts
 *    - baseURL = http://localhost:8000（需先 `npm run dev`，proxy 直连真实后端）
 *    - 浏览器 = 本机 Chrome（mac12 无法安装新版 chromium，用 channel: chrome）
 *
 * 2. 针对线上/远程站点的测试（必须仍在本机执行，服务器上禁止跑 Playwright）：
 *      E2E_BASE_URL=http://120.53.234.50:5000 E2E_TOKEN=<jwt> npx playwright test
 *    - 本机 Chrome 直连目标站点，浏览器进程与产物（e2e-out/）都在本机。
 *
 * 3. 本地 mock 冒烟（e2e/login.spec.ts）：不设 E2E_TOKEN，走 webServer + chromium。
 */
const remoteBaseUrl = process.env.E2E_BASE_URL;
const hasToken = Boolean(process.env.E2E_TOKEN);

// 集成测试一律在本机执行（约束：服务器禁止跑 Playwright），
// mac12 装不了新版 chromium → 统一用本机 Chrome。
const integrationMode = hasToken;

export default defineConfig({
  testDir: './e2e',
  outputDir: './e2e-out/test-results',
  reporter: [['html', { outputFolder: 'e2e-out/playwright-report' }]],
  fullyParallel: false, // 集成测试含真实 CRUD，串行执行避免数据竞争
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  timeout: 60_000,
  use: {
    baseURL: remoteBaseUrl ?? 'http://localhost:8000',
    trace: 'on-first-retry',
    locale: 'zh-CN',
  },
  projects: [
    {
      name: 'chrome',
      use: {
        ...(devices['Desktop Chrome'] as Record<string, unknown>),
        ...(integrationMode ? { channel: 'chrome' as const } : {}),
      },
    },
  ],
  ...(remoteBaseUrl
    ? {}
    : {
        webServer: {
          command: 'npm start',
          url: 'http://localhost:8000',
          reuseExistingServer: !process.env.CI,
          timeout: 120_000,
        },
      }),
});
