import { expect, test } from '@playwright/test';

/**
 * 登录页冒烟（dev proxy 直连真实后端）。
 * 真实验证码为图片无法自动识别，登录成功路径由人工验收（验收范围「除登录外」）；
 * 此处只覆盖失败路径的 UX 契约：有提示、不整页刷新、验证码重置。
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

  test('登录失败：弹出错误提示，不整页刷新，验证码重置', async ({ page }) => {
    test.setTimeout(90_000);
    await page.goto('/login');
    await page.getByPlaceholder('用户名').fill('admin');
    await page.getByPlaceholder('密码').fill('wrongpass');
    // 验证码填一个必然错误的值 → 真实后端 401（msg 可能是验证码错误/凭据错误）
    await page.getByPlaceholder('验证码').fill('!!!!!');
    // 标记页面实例：若发生整页 reload，标记会被清空
    await page.evaluate(() => {
      (window as unknown as { __noReloadFlag: boolean }).__noReloadFlag = true;
    });
    await page.getByRole('button', { name: '登入' }).click();
    // 401 → toast 后端真实错误信息（不整页刷新，toast 可见）
    await expect(
      page.getByText(/验证码错误|登录失败|密码错误|用户不存在/),
    ).toBeVisible({ timeout: 15_000 });
    // 未整页刷新（SPA 内提示 + 验证码图片刷新）
    expect(
      await page.evaluate(
        () =>
          (window as unknown as { __noReloadFlag?: boolean }).__noReloadFlag,
      ),
    ).toBe(true);
    // 验证码输入被清空（等待重新输入）
    await expect(page.getByPlaceholder('验证码')).toHaveValue('');
  });
});
