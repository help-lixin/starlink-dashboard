import { defineConfig, devices } from '@playwright/test';

/**
 * E2E 配置。
 * - 本地开发：webServer 自动起 npm start（mock/真实均由 config/proxy.ts 决定）；
 * - 远程/线上（E2E_BASE_URL 已设置，如 E2E_BASE_URL=http://127.0.0.1:5000）：
 *   直连已部署站点，不启动 webServer（集成测试模式）。
 */
const remoteBaseUrl = process.env.E2E_BASE_URL;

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
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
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
