import { expect, test } from '@playwright/test';

/**
 * 登录页冒烟（T1 mock 环境）。
 * mock 约定（mock/route.ts）：admin/123456 + 任意非空验证码 → 登录成功。
 */
test.describe('Login Page', () => {
  test('显示登录表单', async ({ page }) => {
    test.setTimeout(60_000);
    await page.goto('/login');
    await expect(page.getByPlaceholder('用户名')).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByPlaceholder('密码')).toBeVisible();
    await expect(page.getByPlaceholder('验证码')).toBeVisible();
  });

  test('登录成功跳转工作台', async ({ page }) => {
    test.setTimeout(90_000);
    await page.goto('/login');
    await page.getByPlaceholder('用户名').fill('admin');
    await page.getByPlaceholder('密码').fill('123456');
    await page.getByPlaceholder('验证码').fill('1234');
    await page.getByRole('button', { name: '登入' }).click();
    // 登录成功后整页跳转 '/'
    await expect(page).toHaveURL(/\/$|\/index\.html/, { timeout: 30_000 });
  });
});
