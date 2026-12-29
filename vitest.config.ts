import { join } from 'node:path';
import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

/**
 * 测试环境说明：
 * - 本地(mac12)无 Playwright 支持的浏览器 → 默认 node 环境跑 L1 纯逻辑单测；
 * - L2 组件测试（browser mode）与 L3 e2e 在远程/CI 上执行：
 *   切换 browser.enabled=true 即可（需 npx playwright install chromium）。
 */
const useBrowser = process.env.VITEST_BROWSER === '1';

export default defineConfig({
  plugins: [
    {
      name: 'vitest-md-raw-loader',
      transform(code, id) {
        if (!id.endsWith('.md')) {
          return null;
        }
        return {
          code: `export default ${JSON.stringify(String(code))};`,
          map: null,
        };
      },
    },
  ],
  resolve: {
    alias: {
      '@': join(__dirname, 'src'),
      '@root': join(__dirname),
      '@@': join(__dirname, 'src', '.umi'),
    },
  },
  test: {
    environment: 'jsdom',
    ...(useBrowser
      ? {
          browser: {
            enabled: true,
            provider: playwright(),
            headless: true,
            instances: [{ browser: 'chromium' }],
          },
        }
      : {}),
    globals: true,
    setupFiles: ['./tests/setupTests.ts'],
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    exclude: ['node_modules', 'dist', '.umi', 'e2e/**'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      include: ['src/utils/*.ts', 'src/access.ts'],
      exclude: ['src/.umi/**', 'src/**/*.d.ts'],
    },
    passWithNoTests: true,
    testTimeout: 15000,
  },
});
