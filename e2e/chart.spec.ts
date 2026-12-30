/**
 * 排盘管理 E2E（免登录，token 注入；与 profile.spec 同模式）。
 *
 * 覆盖：
 * - 页面可达 + 三卡渲染（制图人信息卡 / 星盘 SVG / 相位表）；
 * - 七页签逐一切换（特征/黄道/宫位/法达/小限/阿拉伯/恒星）；
 * - 相位表：无横向滚动 + 标签全 SVG（无中文）；
 * - 出生时间双历法回归：农历 2024 正月初一 + 时间列 08:05 → 2024-02-10 08:05
 *   （时间经面板时间列点选设定，消除对页面默认「当前时间」的时序依赖）；
 * - 更新星图联动（改姓名 → 信息卡同步）；
 * - 地图选点弹窗可开（mapKey 由 /astro/profile/list 下发）。
 *
 * 定位约定：页面自定义钩子 data-pw（cast/name/place/wheel/aspect-grid/
 * tab-页签名/info-字段名等），BirthDatePicker 农历面板沿用
 * .birth-lunar-panel 与 data-birth-day（与档案管理用例一致）；antd Select
 * 选项需 showSearch 键入过滤 + Enter（虚拟滚动渲染区外点不到）。
 */
import { expect, test } from '@playwright/test';

const TOKEN = process.env.E2E_TOKEN ?? '';

const authToken = {
  accessToken: TOKEN,
  tokenType: 'Bearer',
  expiresIn: 7200,
  refreshToken: 'e2e-no-refresh',
  jti: 'e2e-jti',
};

test.beforeEach(() => {
  expect(TOKEN, 'E2E_TOKEN 未设置').toBeTruthy();
});

/** 注入登录态并进入排盘管理（等待表单卡出现） */
async function gotoChart(page: import('@playwright/test').Page) {
  await page.addInitScript((token) => {
    window.localStorage.setItem('_token', JSON.stringify(token));
  }, authToken);
  await page.goto('/astro/calculate/index', { waitUntil: 'domcontentloaded' });
  const page_ = page.locator('[data-pw="chart-page"]');
  await expect(page_).toBeVisible({ timeout: 20_000 });
  return page_;
}

test.describe
  .serial('排盘管理（快速制图 + 星盘 + 相位表 + 七页签）', () => {
    // ------------------------------------------------------------------
    // 1. 页面可达 + 默认盘排图（更新星图）
    // ------------------------------------------------------------------
    test('页面可达 + 更新星图 → 星盘/相位表/信息卡渲染', async ({ page }) => {
      const root = await gotoChart(page);
      // 默认表单值（原型定稿盘）
      await expect(page.locator('[data-pw="name"]')).toHaveValue('demo');
      await expect(page.locator('[data-pw="place"]')).toHaveValue('深圳市');
      // 更新星图（线上接口同源直连）
      await page.locator('[data-pw="cast"]').click();
      // 星盘 SVG 渲染
      await expect(root.locator('[data-pw="chart-wheel"] svg')).toBeVisible({
        timeout: 30_000,
      });
      // 相位表：全 SVG 标签 + 有成相格
      const aspectGrid = page.locator('[data-pw="aspect-grid"]');
      await expect(aspectGrid).toBeVisible();
      await expect(
        aspectGrid.locator('.chart-aspect-label-glyph').first(),
      ).toBeVisible();
      expect(
        await aspectGrid.locator('[data-aspect-cell]').count(),
      ).toBeGreaterThan(10);
      // 制图人信息卡联动
      await expect(page.locator('[data-pw="info-name"]')).toHaveText('demo');
      // 默认出生时间 = 进入页面那一刻的当前时间（只断言日期部分避免时序竞态）
      const now = new Date();
      const todayText = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      await expect(page.locator('[data-pw="info-birth"]')).toContainText(
        todayText,
      );
      await expect(page.locator('[data-pw="info-gmt"]')).toContainText(
        'UTC +8.00',
      );
      // 相位表无横向滚动
      const scrollable = await aspectGrid.evaluate((el) => {
        const box = el.querySelector('.chart-aspect-fit') ?? el;
        return box.scrollWidth > box.clientWidth + 1;
      });
      expect(scrollable).toBe(false);
    });

    // ------------------------------------------------------------------
    // 2. 七页签逐一切换
    // ------------------------------------------------------------------
    for (const tab of ['黄道', '宫位', '法达', '小限', '阿拉伯', '恒星']) {
      test(`页签切换：${tab}`, async ({ page }) => {
        await gotoChart(page);
        await page.locator('[data-pw="cast"]').click();
        await expect(
          page.locator('[data-pw="chart-wheel"] svg').first(),
        ).toBeVisible({ timeout: 30_000 });
        await page.locator(`[data-pw="tab-${tab}"]`).click();
        const panel = page.locator(`[data-pw="panel-${tab}"]`);
        await expect(panel).toBeVisible();
        await expect(panel.locator('table')).toBeVisible();
        await expect(panel.locator('tbody tr').first()).toBeVisible();
        if (tab === '法达') {
          await expect(page.getByText('法达星限')).toBeVisible();
        }
        if (tab === '小限') {
          await expect(page.getByText('小限法 (该年生日起限)')).toBeVisible();
        }
        if (tab === '黄道') {
          await expect(page.getByText('先天黄道状态')).toBeVisible();
          await expect(page.getByText('附属状态')).toBeVisible();
        }
      });
    }

    // ------------------------------------------------------------------
    // 3. 相位表标签全 SVG（无中文）
    // ------------------------------------------------------------------
    test('相位表：标签全 SVG 无中文', async ({ page }) => {
      await gotoChart(page);
      await page.locator('[data-pw="cast"]').click();
      await expect(
        page.locator('[data-pw="chart-wheel"] svg').first(),
      ).toBeVisible({ timeout: 30_000 });
      const grid = page.locator('[data-pw="aspect-grid"]');
      // 标签元素全部是 svg 字形（非文本 span）
      const labels = grid.locator('.chart-aspect-label');
      const total = await labels.count();
      expect(total).toBeGreaterThan(20);
      const textLabels = await labels
        .locator('.chart-aspect-label-text')
        .count();
      // 允许 ASC/MC 字形资源缺失时回退文本（AC/MC 资源在库，通常为 0）
      expect(textLabels).toBeLessThanOrEqual(2);
    });

    // ------------------------------------------------------------------
    // 4. 出生时间双历法回归（与档案管理同款组件）
    // ------------------------------------------------------------------
    test('出生时间：农历面板换算公历（农历2024正月初一+08:05→2024-02-10 08:05）', async ({
      page,
    }) => {
      await gotoChart(page);
      await page.getByPlaceholder('请选择日期').click();
      await page.getByText('农历', { exact: true }).click();
      const panel = page.locator('.birth-lunar-panel');
      await expect(panel).toBeVisible({ timeout: 10_000 });
      const selects = panel.locator('.ant-select');
      // 年 → 2024（键入过滤 + Enter）
      await selects.nth(0).click();
      await page.keyboard.type('2024');
      await page.keyboard.press('Enter');
      // 月 → 1月
      await selects.nth(1).click();
      await page.keyboard.type('1月');
      await page.keyboard.press('Enter');
      // 日格「初一」（农历 y-m-d 定位；时分沿用当前值）
      await panel.locator('[data-birth-day="2024-1-1"]').click();
      // 时间列：点选 08 时 / 05 分（data-lunar-hour/minute，点击即生效、
      // 日期保持），消除对页面默认「当前时间」的时序依赖
      await panel.locator('[data-lunar-hour="8"]').click();
      await panel.locator('[data-lunar-minute="5"]').click();
      // 面板头部大号时间同步显示 08:05
      await expect(panel.locator('[data-lunar-time-label="1"]')).toHaveText(
        '08:05',
      );
      // 确定 → 关面板 → 断言换算结果（2024 农历正月初一 = 公历 2024-02-10）
      await panel.getByRole('button', { name: '确定' }).click();
      await expect(page.getByPlaceholder('请选择日期')).toHaveValue(
        '2024-02-10 08:05',
        { timeout: 10_000 },
      );
    });

    // ------------------------------------------------------------------
    // 5. 更新星图联动（改姓名 → 信息卡同步）
    // ------------------------------------------------------------------
    test('更新星图：改姓名/时间后信息卡联动', async ({ page }) => {
      await gotoChart(page);
      await page.locator('[data-pw="name"]').fill('测试盘主');
      await page.locator('[data-pw="cast"]').click();
      await expect(page.locator('[data-pw="info-name"]')).toHaveText(
        '测试盘主',
        { timeout: 30_000 },
      );
      // 重置回默认盘（demo，时间为点重置那一刻的当前时间）
      await page.locator('[data-pw="reset"]').click();
      await expect(page.locator('[data-pw="name"]')).toHaveValue('demo');
    });

    // ------------------------------------------------------------------
    // 6. 地图选点弹窗可开可关（mapKey 联动）
    // ------------------------------------------------------------------
    test('地图选点：弹窗可开可关', async ({ page }) => {
      await gotoChart(page);
      // mapKey 由 /list 下发；线上已配置 → 按钮可见
      const mapBtn = page.locator('[data-pw="map-btn"]');
      await expect(mapBtn).toBeVisible({ timeout: 15_000 });
      await mapBtn.click();
      await expect(page.getByPlaceholder(/搜索地点/)).toBeVisible({
        timeout: 10_000,
      });
      // 取消（弹窗是最后渲染的 modal）
      await page
        .getByRole('button', { name: /取\s*消/ })
        .last()
        .click();
      await expect(page.getByPlaceholder(/搜索地点/)).toBeHidden({
        timeout: 10_000,
      });
    });
  });
