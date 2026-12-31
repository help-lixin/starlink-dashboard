import { expect, type Page, test } from '@playwright/test';

/**
 * 档案管理 E2E（树形表格 + 坐标三控件 + 地图选点弹窗）。
 *
 * 运行方式（本机，dev 代理直连真实后端）：
 *   E2E_TOKEN=<jwt> npx playwright test e2e/profile.spec.ts
 *
 * 认证：不测登录。token 注入 localStorage._token（与 integration.spec 一致）。
 * 数据安全：临时数据 e2e- 前缀，用后即删（afterEach 兜底清理）。
 *
 * 覆盖点：
 * - 树形表格：默认展开全部、叶子节点不渲染展开图标（占位符）、展开/折叠切换；
 * - 资料夹：新建（工具栏）/ 重命名 / 级联删除（行内操作，原独立弹窗已移除）；
 * - 资料：新增（度/半球/分三控件组装 `112°E33'`）/ 修改 / 删除；
 * - 地图选点：编辑弹窗「选择地点」入口可开弹窗（GL 渲染不深度断言，防抖动）。
 */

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

test.describe
  .serial('档案管理（树形表格 + 三控件坐标 + 地图选点）', () => {
    let page: Page;
    const stamp = Date.now().toString().slice(-8);
    const tmpFolderName = `e2e-f-${stamp}`;
    const tmpFolderRenamed = `${tmpFolderName}-改`;
    const tmpDocName = `e2e-d-${stamp}`;
    const tmpDocRenamed = `${tmpDocName}-改`;

    test.beforeAll(async ({ browser }) => {
      const context = await browser.newContext();
      await context.addInitScript((token) => {
        window.localStorage.setItem('_token', JSON.stringify(token));
      }, authToken);
      page = await context.newPage();
    });

    // 兜底清理（用例中途失败时残留的临时资料/资料夹）
    test.afterAll(async () => {
      const cleanupRow = async (keyword: RegExp, isFolder: boolean) => {
        try {
          await page.goto('/astro/profile/index', {
            waitUntil: 'domcontentloaded',
          });
          await page
            .getByRole('columnheader', { name: '姓名' })
            .first()
            .waitFor({ state: 'visible', timeout: 20_000 });
          const row = page.getByRole('row', { name: keyword }).first();
          if ((await row.count()) === 0) return;
          // 若在折叠的资料夹下，先点展开
          const icon = row.locator('.ant-table-row-expand-icon');
          if ((await icon.count()) > 0) {
            const collapsed = await icon.evaluate((el) =>
              el.className.includes('collapsed'),
            );
            if (collapsed) await icon.click();
          }
          await row.getByText('删除', { exact: true }).click();
          await page.getByText('确认', { exact: true }).first().click();
          await page.waitForTimeout(1500);
          void isFolder;
        } catch {
          // 清理失败不影响测试结论
        }
      };
      await cleanupRow(new RegExp(tmpDocRenamed), false);
      await cleanupRow(new RegExp(tmpDocName), false);
      await cleanupRow(new RegExp(tmpFolderRenamed), true);
      await cleanupRow(new RegExp(tmpFolderName), true);
      await page.close();
    });

    const gotoProfile = async () => {
      await page.goto('/astro/profile/index', {
        waitUntil: 'domcontentloaded',
      });
      await expect(
        page.getByRole('columnheader', { name: '姓名' }).first(),
      ).toBeVisible({ timeout: 20_000 });
    };

    // ------------------------------------------------------------------
    // 1. 资料夹：工具栏新建
    // ------------------------------------------------------------------
    test('资料夹：工具栏新建临时资料夹', async () => {
      await gotoProfile();
      await page.getByRole('button', { name: '新增资料夹' }).click();
      await expect(page.getByText('新建资料夹')).toBeVisible({
        timeout: 10_000,
      });
      await page.getByPlaceholder('输入资料夹名称').fill(tmpFolderName);
      await page.getByRole('button', { name: '新建', exact: true }).click();
      await expect(page.getByText('新建成功')).toBeVisible({
        timeout: 10_000,
      });
      await expect(page.getByRole('cell', { name: tmpFolderName })).toBeVisible(
        { timeout: 10_000 },
      );
    });

    // ------------------------------------------------------------------
    // 2. 资料：行内新增（预选资料夹）+ 三控件坐标组装
    // ------------------------------------------------------------------
    test('资料：行内新增（三控件坐标 + 出生时间）', async () => {
      await gotoProfile();
      const folderRow = page
        .getByRole('row', { name: new RegExp(tmpFolderName) })
        .first();
      await expect(folderRow).toBeVisible({ timeout: 10_000 });
      await folderRow.getByText('新增资料', { exact: true }).click();
      // 弹窗标题断言限定在 .ant-modal-title（页面上「新增资料」字样元素众多）
      await expect(
        page.locator('.ant-modal-title').filter({ hasText: '新增资料' }),
      ).toBeVisible({ timeout: 10_000 });
      const modal = page.locator('.ant-modal-container');
      await modal.getByPlaceholder('请输入姓名').fill(tmpDocName);
      // 性别：默认选中「男」（产品要求 2026-12）；显式点击幂等确保
      await modal.getByText('男', { exact: true }).first().click();
      // 出生时间：键盘输入 + Enter 提交
      const birthInput = modal.getByPlaceholder('请选择日期');
      await birthInput.click();
      await birthInput.fill('1990-01-01 12:00');
      await page.keyboard.press('Enter');
      // 地点（必填）
      await modal.getByPlaceholder('请输入出生地点（城市名）').fill('宜昌市');
      // 经度 112 / E(默认) / 33；纬度 27 / N(默认) / 59
      const lonGroup = page
        .locator('.ant-form-item')
        .filter({ hasText: /^经度/ })
        .first();
      await lonGroup.getByPlaceholder('度').fill('112');
      await lonGroup.getByPlaceholder('分').fill('33');
      const latGroup = page
        .locator('.ant-form-item')
        .filter({ hasText: /^纬度/ })
        .first();
      await latGroup.getByPlaceholder('度').fill('27');
      await latGroup.getByPlaceholder('分').fill('59');
      await modal.getByRole('button', { name: /确\s*定/ }).click();
      await expect(page.getByText('新增成功')).toBeVisible({
        timeout: 10_000,
      });
      // 新建后 reload，新资料夹保留用户的折叠态 → 手动展开后再断言子行
      const folderRowAfter = page
        .getByRole('row', { name: new RegExp(tmpFolderName) })
        .first();
      await folderRowAfter.locator('.ant-table-row-expand-icon').click();
      await expect(page.getByRole('cell', { name: tmpDocName })).toBeVisible({
        timeout: 10_000,
      });
    });

    // ------------------------------------------------------------------
    // 2.5 出生时间：公历/农历面板切换换算（不落库）
    // ------------------------------------------------------------------
    test('出生时间：农历面板换算公历（农历2024正月初一→2024-02-10）', async () => {
      await gotoProfile();
      await page.getByRole('button', { name: 'plus 新增资料' }).click();
      await expect(
        page.locator('.ant-modal-title').filter({ hasText: '新增资料' }),
      ).toBeVisible({ timeout: 10_000 });
      const modal = page.locator('.ant-modal-container');
      // 打开面板 → 头部切农历（同一 DatePicker，UI 与公历一致）
      await modal.getByPlaceholder('请选择日期').click();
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
      // 日格「初一」（农历 y-m-d 定位）
      await panel.locator('[data-birth-day="2024-1-1"]').click();
      // 确定 → 关面板 → 断言换算结果（2024 农历正月初一 = 公历 2024-02-10）
      await panel.getByRole('button', { name: '确定' }).click();
      await expect(modal.getByPlaceholder('请选择日期')).toHaveValue(
        '2024-02-10 00:00',
        { timeout: 10_000 },
      );
      await modal.getByRole('button', { name: /取\s*消/ }).click();
    });

    // ------------------------------------------------------------------
    // 3. 树形：叶子节点无展开图标（占位符），父行有可点图标
    // ------------------------------------------------------------------
    test('树形表格：叶子节点不渲染展开图标', async () => {
      await gotoProfile();
      // 默认收起（产品要求 2026-12）：先展开资料夹，子资料行才可见
      const folderRow = page
        .getByRole('row', { name: new RegExp(tmpFolderName) })
        .first();
      await expect(folderRow).toBeVisible({ timeout: 10_000 });
      const folderIcon0 = folderRow.locator('.ant-table-row-expand-icon');
      if (
        await folderIcon0.evaluate((el) => el.className.includes('collapsed'))
      ) {
        await folderIcon0.click();
      }
      const docRow = page.getByRole('row', { name: tmpDocName }).first();
      await expect(docRow).toBeVisible({ timeout: 10_000 });
      // 叶子：占位符（expand-icon-spaced），无 collapsed/expanded 可点图标
      const leafIcon = docRow.locator('.ant-table-row-expand-icon');
      await expect(leafIcon).toHaveClass(/expand-icon-spaced/);
      // 父行（资料夹）：可点展开图标
      const folderIcon = folderRow.locator('.ant-table-row-expand-icon');
      await expect(folderIcon).toHaveClass(/expand-icon-(collapsed|expanded)/);
    });

    // ------------------------------------------------------------------
    // 4. 展开 / 折叠切换
    // ------------------------------------------------------------------
    test('树形表格：工具栏展开/折叠一键切换', async () => {
      await gotoProfile();
      const folderRow = page
        .getByRole('row', { name: new RegExp(tmpFolderName) })
        .first();
      // 先确保展开
      const icon = folderRow.locator('.ant-table-row-expand-icon');
      const collapsed = await icon.evaluate((el) =>
        el.className.includes('collapsed'),
      );
      if (collapsed) await icon.click();
      await expect(page.getByRole('cell', { name: tmpDocName })).toBeVisible();
      // 一键折叠 → 子行隐藏
      await page.getByRole('button', { name: '展开/折叠' }).click();
      await expect(page.getByRole('cell', { name: tmpDocName })).toHaveCount(
        0,
        { timeout: 10_000 },
      );
      // 一键展开 → 子行恢复
      await page.getByRole('button', { name: '展开/折叠' }).click();
      await expect(page.getByRole('cell', { name: tmpDocName })).toBeVisible({
        timeout: 10_000,
      });
    });

    // ------------------------------------------------------------------
    // 4.5 行点击展开 / 折叠（+ ↔ -）
    // ------------------------------------------------------------------
    test('树形表格：点击整行数据展开/折叠（+ ↔ -）', async () => {
      await gotoProfile();
      const folderRow = page
        .getByRole('row', { name: new RegExp(tmpFolderName) })
        .first();
      await expect(folderRow).toBeVisible({ timeout: 10_000 });
      const icon = folderRow.locator('.ant-table-row-expand-icon');
      // 统一从折叠态开始
      if (await icon.evaluate((el) => el.className.includes('expanded'))) {
        await icon.click();
      }
      await expect(icon).toHaveClass(/expand-icon-collapsed/);
      const nameCell = folderRow
        .getByRole('cell', { name: new RegExp(tmpFolderName) })
        .first();
      // 点击资料夹行数据单元格（不点 + 图标）→ 展开子资料，图标 + 变 -
      await nameCell.click();
      await expect(page.getByRole('cell', { name: tmpDocName })).toBeVisible({
        timeout: 10_000,
      });
      await expect(icon).toHaveClass(/expand-icon-expanded/);
      // 再点该行 → 折叠，图标 - 变 +
      await nameCell.click();
      await expect(page.getByRole('cell', { name: tmpDocName })).toHaveCount(
        0,
        { timeout: 10_000 },
      );
      await expect(icon).toHaveClass(/expand-icon-collapsed/);
    });

    // ------------------------------------------------------------------
    // 4.6 叶子节点「排盘」：入口位于「修改」前，跳转排盘页回填并自动排盘
    // ------------------------------------------------------------------
    test('叶子节点排盘：入口在修改前 + 携带资料回填并自动排盘', async () => {
      await gotoProfile();
      const folderRow = page
        .getByRole('row', { name: new RegExp(tmpFolderName) })
        .first();
      await expect(folderRow).toBeVisible({ timeout: 10_000 });
      // 资料夹行（非叶子）无排盘入口
      await expect(folderRow.getByText('排盘', { exact: true })).toHaveCount(0);
      // 先展开资料夹找到资料行
      const folderIcon = folderRow.locator('.ant-table-row-expand-icon');
      if (
        await folderIcon.evaluate((el) => el.className.includes('collapsed'))
      ) {
        await folderIcon.click();
      }
      const docRow = page.getByRole('row', { name: tmpDocName }).first();
      await expect(docRow).toBeVisible({ timeout: 10_000 });
      // 操作列顺序：排盘在修改前面
      const actionCell = docRow.locator('td').last();
      await expect(actionCell.getByText('排盘', { exact: true })).toBeVisible();
      await expect(actionCell.getByText('修改', { exact: true })).toBeVisible();
      const cellText = await actionCell.innerText();
      expect(cellText.indexOf('排盘')).toBeLessThan(cellText.indexOf('修改'));
      // 点击排盘 → 跳转排盘管理并携带 profileId
      await actionCell.getByText('排盘', { exact: true }).click();
      await expect(page).toHaveURL(/\/astro\/calculate\/index\?profileId=/);
      await expect(page.locator('[data-pw="chart-page"]')).toBeVisible({
        timeout: 20_000,
      });
      // 表单字段回填
      await expect(page.locator('[data-pw="name"]')).toHaveValue(tmpDocName);
      await expect(page.locator('[data-pw="place"]')).toHaveValue('宜昌市');
      await expect(page.locator('[data-pw="lon-deg"]')).toHaveValue('112');
      await expect(page.locator('[data-pw="lon-min"]')).toHaveValue('33');
      await expect(page.locator('[data-pw="lat-deg"]')).toHaveValue('27');
      await expect(page.locator('[data-pw="lat-min"]')).toHaveValue('59');
      // 信息卡同步 + 自动排盘出图
      await expect(page.locator('[data-pw="info-name"]')).toHaveText(
        tmpDocName,
      );
      await expect(page.locator('[data-pw="info-birth"]')).toContainText(
        '1990-01-01 12:00',
      );
      await expect(page.locator('[data-pw="info-place"]')).toHaveText('宜昌市');
      await expect(page.locator('[data-pw="chart-wheel"] svg')).toBeVisible({
        timeout: 30_000,
      });
    });

    // ------------------------------------------------------------------
    // 5. 资料修改 + 地图选点弹窗开关
    // ------------------------------------------------------------------
    test('资料：修改名称 + 地图选点弹窗可开可关', async () => {
      await gotoProfile();
      // 默认收起：先展开资料夹
      const folderRow = page
        .getByRole('row', { name: new RegExp(tmpFolderName) })
        .first();
      await expect(folderRow).toBeVisible({ timeout: 10_000 });
      const folderIcon = folderRow.locator('.ant-table-row-expand-icon');
      if (
        await folderIcon.evaluate((el) => el.className.includes('collapsed'))
      ) {
        await folderIcon.click();
      }
      const docRow = page.getByRole('row', { name: tmpDocName }).first();
      await expect(docRow).toBeVisible({ timeout: 10_000 });
      await docRow.getByText('修改', { exact: true }).click();
      await expect(
        page.locator('.ant-modal-title').filter({ hasText: '修改资料' }),
      ).toBeVisible({ timeout: 10_000 });
      // 编辑回填：三控件已有值（度/半球/分）
      const lonGroup = page
        .locator('.ant-form-item')
        .filter({ hasText: /^经度/ })
        .first();
      await expect(lonGroup.getByPlaceholder('度')).toHaveValue('112');
      await expect(lonGroup.getByPlaceholder('分')).toHaveValue('33');
      // 地图选点入口（mapKey 已由 /list 下发）；弹窗标题与按钮同名 → 用标题断言
      await page.getByRole('button', { name: /选择地点/ }).click();
      await expect(
        page.locator('.ant-modal-title').filter({ hasText: '选择地点' }),
      ).toBeVisible({ timeout: 10_000 });
      await expect(page.getByPlaceholder(/搜索地点/)).toBeVisible();
      // 搜索建议点击回归（此前被 GL 版权层吞点击）：点第一条 → 面板关闭 + 搜索框回填
      const searchInput = page.getByPlaceholder(/搜索地点/);
      await searchInput.fill('宜昌');
      const firstSuggestion = page
        .locator('[style*="padding: 8px 12px"]')
        .first();
      await firstSuggestion.waitFor({ timeout: 10_000 });
      await firstSuggestion.click();
      await expect(firstSuggestion).toHaveCount(0, { timeout: 10_000 });
      await expect(searchInput).not.toHaveValue('宜昌');
      // 地图选点弹窗是最后渲染的 modal → 取消用 last()
      await page
        .locator('.ant-modal-container')
        .last()
        .getByRole('button', { name: '取消' })
        .click();
      // 改名提交
      await page.getByPlaceholder('请输入姓名').fill(tmpDocRenamed);
      await page.getByRole('button', { name: /确\s*定/ }).click();
      await expect(page.getByText('修改成功')).toBeVisible({
        timeout: 10_000,
      });
      await expect(page.getByRole('cell', { name: tmpDocRenamed })).toBeVisible(
        { timeout: 10_000 },
      );
    });

    // ------------------------------------------------------------------
    // 6. 资料夹重命名
    // ------------------------------------------------------------------
    test('资料夹：行内修改重命名', async () => {
      await gotoProfile();
      const folderRow = page
        .getByRole('row', { name: new RegExp(tmpFolderName) })
        .first();
      await expect(folderRow).toBeVisible({ timeout: 10_000 });
      await folderRow.getByText('修改', { exact: true }).click();
      await expect(
        page.getByText(`重命名资料夹「${tmpFolderName}」`),
      ).toBeVisible({ timeout: 10_000 });
      await page.getByPlaceholder('输入资料夹名称').fill(tmpFolderRenamed);
      await page.getByRole('button', { name: '保存', exact: true }).click();
      await expect(page.getByText('重命名成功')).toBeVisible({
        timeout: 10_000,
      });
      await expect(
        page.getByRole('cell', { name: tmpFolderRenamed }),
      ).toBeVisible({ timeout: 10_000 });
    });

    // ------------------------------------------------------------------
    // 6.5 查询条件默认展开 + 树形默认收起（产品要求 2026-12 回归）
    // ------------------------------------------------------------------
    test('列表：查询条件默认展开、树形默认收起', async () => {
      await gotoProfile();
      // 查询条件默认全部展开：本页仅 2 个字段，一行放得下，ProTable 不渲染
      // 展开/收起开关（无可折叠内容）→ 断言无折叠态且字段全部可见
      await expect(page.getByText('收起', { exact: true })).toHaveCount(0);
      await expect(page.getByText('展开', { exact: true })).toHaveCount(0);
      await expect(page.getByRole('combobox', { name: /性别/ })).toBeVisible({
        timeout: 10_000,
      });
      // 树形默认收起：顶级行可见、子资料行不可见
      await expect(
        page.getByRole('cell', { name: tmpFolderRenamed }),
      ).toBeVisible({ timeout: 10_000 });
      await expect(page.getByRole('cell', { name: tmpDocRenamed })).toHaveCount(
        0,
      );
    });

    // ------------------------------------------------------------------
    // 7. 删除资料（数据清理）
    // ------------------------------------------------------------------
    test('资料：删除临时资料', async () => {
      await gotoProfile();
      // 默认收起：先展开资料夹
      const folderRow = page
        .getByRole('row', { name: new RegExp(tmpFolderRenamed) })
        .first();
      await expect(folderRow).toBeVisible({ timeout: 10_000 });
      const folderIcon = folderRow.locator('.ant-table-row-expand-icon');
      if (
        await folderIcon.evaluate((el) => el.className.includes('collapsed'))
      ) {
        await folderIcon.click();
      }
      const docRow = page.getByRole('row', { name: tmpDocRenamed }).first();
      await expect(docRow).toBeVisible({ timeout: 10_000 });
      await docRow.getByText('删除', { exact: true }).click();
      await page.getByText('确认', { exact: true }).first().click();
      await expect(page.getByText('删除成功')).toBeVisible({
        timeout: 10_000,
      });
      await expect(page.getByRole('cell', { name: tmpDocRenamed })).toHaveCount(
        0,
        { timeout: 10_000 },
      );
    });

    // ------------------------------------------------------------------
    // 8. 删除资料夹（级联，数据清理）
    // ------------------------------------------------------------------
    test('资料夹：删除临时资料夹（级联清理）', async () => {
      await gotoProfile();
      const folderRow = page
        .getByRole('row', { name: new RegExp(tmpFolderRenamed) })
        .first();
      await expect(folderRow).toBeVisible({ timeout: 10_000 });
      await folderRow.getByText('删除', { exact: true }).click();
      await page.getByText('确认', { exact: true }).first().click();
      await expect(page.getByText('删除成功')).toBeVisible({
        timeout: 10_000,
      });
      await expect(
        page.getByRole('cell', { name: tmpFolderRenamed }),
      ).toHaveCount(0, { timeout: 10_000 });
    });
  });
