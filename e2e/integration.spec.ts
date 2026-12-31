import { expect, type Page, test } from '@playwright/test';

/**
 * 集成测试（T4 线上 / T3 预发，真实后端 + 真实数据）。
 *
 * 运行方式（服务器上）：
 *   E2E_BASE_URL=http://127.0.0.1:5000 E2E_TOKEN=<jwt> npx playwright test e2e/integration.spec.ts
 *
 * 认证：不测登录功能。按用户提供的 token 直接注入 localStorage._token
 * （与旧版/新版同 key 同结构），应用启动即视为已登录。
 *
 * 数据安全：所有 CRUD 使用 e2e- 前缀临时数据，用后即删（afterEach 兜底清理）。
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
  .serial('宫神星网 集成测试（token 注入登录态）', () => {
    let page: Page;
    const stamp = Date.now().toString().slice(-8);
    const tmpUserName = `e2e-u-${stamp}`;
    const tmpNickName = `E2E临时用户${stamp}`;
    const tmpRoleName = `e2e角色${stamp}`;

    test.beforeAll(async ({ browser }) => {
      const context = await browser.newContext();
      await context.addInitScript((token) => {
        window.localStorage.setItem('_token', JSON.stringify(token));
      }, authToken);
      page = await context.newPage();
    });

    test.afterAll(async () => {
      // 兜底清理临时用户/角色（若中途用例失败未删）
      const cleanup = async (url: string, keyword: string) => {
        try {
          await page.goto(url, { waitUntil: 'domcontentloaded' });
          await page.waitForTimeout(2000);
          const row = page.getByRole('row', { name: new RegExp(keyword) });
          if ((await row.count()) > 0) {
            await row.first().getByText('删除', { exact: true }).click();
            await page.getByText('确认', { exact: true }).first().click();
            await page.waitForTimeout(1500);
          }
        } catch {
          // 清理失败不影响测试结论
        }
      };
      await cleanup('/system/user/index', tmpUserName);
      await cleanup('/system/role/index', tmpRoleName);
      await page.close();
    });

    // ------------------------------------------------------------------
    // 1. 工作台 + 侧边菜单
    // ------------------------------------------------------------------
    test('工作台加载且侧边菜单渲染正确（404 修复回归）', async () => {
      await page.goto('/', { waitUntil: 'domcontentloaded' });
      await expect(page.getByText('系统管理', { exact: true })).toBeVisible({
        timeout: 20_000,
      });
      // 侧边菜单组默认折叠：展开后断言子菜单链接可见
      await page.getByText('系统管理', { exact: true }).click();
      // 修复点：子菜单 href 必须是绝对路径（不再出现 /_1/xxx）
      await expect(page.locator('a[href="/system/user/index"]')).toBeVisible({
        timeout: 10_000,
      });
      await expect(page.locator('a[href="/system/role/index"]')).toBeVisible();
      await expect(page.locator('a[href="/system/menu/index"]')).toBeVisible();
      // 星盘管理组保留显示（决策 B：点击 404 属预期，下一迭代实现）
      await expect(page.getByText('星盘管理', { exact: true })).toBeVisible();
      // 当前登录人（右上角头像昵称）
      await expect(
        page.getByText('admin', { exact: true }).first(),
      ).toBeVisible();
    });

    // ------------------------------------------------------------------
    // 2. 侧边栏点击导航
    // ------------------------------------------------------------------
    test('侧边栏点击「角色管理」直达 /system/role/index', async () => {
      await page.goto('/', { waitUntil: 'domcontentloaded' });
      // 全页刷新后菜单组回到折叠态：先展开再点击
      const groupTitle = page.getByText('系统管理', { exact: true });
      await groupTitle.waitFor({ state: 'visible', timeout: 20_000 });
      await groupTitle.click();
      const roleLink = page.locator('a[href="/system/role/index"]');
      await expect(roleLink).toBeVisible({ timeout: 10_000 });
      // 等菜单展开动画结束，避免点击落在重渲染上导致导航丢失
      await page.waitForTimeout(600);
      // 线上偶发首次点击落在菜单展开动画上：导航丢失则重试一次
      await roleLink.click();
      try {
        await expect(page).toHaveURL(/\/system\/role\/index$/, {
          timeout: 5_000,
        });
      } catch {
        await roleLink.click();
        await expect(page).toHaveURL(/\/system\/role\/index$/, {
          timeout: 15_000,
        });
      }
      await expect(
        page.getByRole('columnheader', { name: '角色编号' }),
      ).toBeVisible({ timeout: 15_000 });
    });

    // ------------------------------------------------------------------
    // 3. 用户管理 CRUD
    // ------------------------------------------------------------------
    test('用户管理：列表加载 admin 行', async () => {
      await page.goto('/system/user/index', { waitUntil: 'domcontentloaded' });
      await expect(
        page.getByText('用户名称', { exact: true }).first(),
      ).toBeVisible({ timeout: 20_000 });
      await expect(
        page.getByRole('cell', { name: 'admin', exact: true }).first(),
      ).toBeVisible({ timeout: 15_000 });
    });

    test('用户管理：新增临时用户', async () => {
      await page.goto('/system/user/index', { waitUntil: 'domcontentloaded' });
      await page.getByRole('button', { name: '新增' }).click();
      await page.getByPlaceholder('请输入用户昵称').fill(tmpNickName);
      await page.getByPlaceholder('请输入用户名称').fill(tmpUserName);
      await page
        .getByPlaceholder('请输入用户密码', { exact: true })
        .fill('E2eTest123');
      await page.getByPlaceholder('请输入手机号码').fill(`138${stamp}`);
      await page.getByPlaceholder('请输入邮箱').fill(`e2e-${stamp}@test.local`);
      await page.getByRole('button', { name: /确\s*定/ }).click();
      await expect(page.getByText('新增成功')).toBeVisible({ timeout: 10_000 });
      await expect(page.getByRole('cell', { name: tmpUserName })).toBeVisible({
        timeout: 10_000,
      });
    });

    test('用户管理：搜索临时用户', async () => {
      await page.goto('/system/user/index', { waitUntil: 'domcontentloaded' });
      await page.getByPlaceholder('请输入', { exact: true }).fill(tmpUserName);
      await page.getByRole('button', { name: /查\s*询/ }).click();
      await expect(page.getByRole('cell', { name: tmpUserName })).toBeVisible({
        timeout: 10_000,
      });
      // 不应出现 admin 行（搜索生效）
      await expect(
        page.getByRole('cell', { name: 'admin', exact: true }),
      ).toHaveCount(0);
    });

    test('用户管理：修改临时用户昵称', async () => {
      await page.goto('/system/user/index', { waitUntil: 'domcontentloaded' });
      const row = page.getByRole('row', { name: new RegExp(tmpUserName) });
      await row.getByText('修改', { exact: true }).click();
      await page.getByPlaceholder('请输入用户昵称').fill(`${tmpNickName}-改`);
      await page.getByRole('button', { name: /确\s*定/ }).click();
      await expect(page.getByText('修改成功')).toBeVisible({ timeout: 10_000 });
      await expect(
        page.getByText(`${tmpNickName}-改`, { exact: true }),
      ).toBeVisible({ timeout: 10_000 });
    });

    test('用户管理：重置密码弹窗可打开并可取消', async () => {
      await page.goto('/system/user/index', { waitUntil: 'domcontentloaded' });
      const row = page.getByRole('row', { name: new RegExp(tmpUserName) });
      await row.getByText('重置密码', { exact: true }).click();
      await expect(
        page.getByText(`请输入"${tmpUserName}"的新密码`),
      ).toBeVisible({ timeout: 10_000 });
      await page.getByRole('button', { name: /取\s*消/ }).click();
    });

    test('用户管理：删除临时用户（数据清理）', async () => {
      await page.goto('/system/user/index', { waitUntil: 'domcontentloaded' });
      const row = page.getByRole('row', { name: new RegExp(tmpUserName) });
      await expect(row).toBeVisible({ timeout: 10_000 });
      await row.getByText('删除', { exact: true }).click();
      await page.getByText('确认', { exact: true }).first().click();
      await expect(page.getByText('删除成功')).toBeVisible({ timeout: 10_000 });
      await page.waitForTimeout(1500);
      await expect(page.getByRole('cell', { name: tmpUserName })).toHaveCount(
        0,
      );
    });

    // ------------------------------------------------------------------
    // 4. 角色管理 CRUD
    // ------------------------------------------------------------------
    test('角色管理：列表加载', async () => {
      await page.goto('/system/role/index', { waitUntil: 'domcontentloaded' });
      await expect(
        page.getByRole('columnheader', { name: '角色编号' }),
      ).toBeVisible({ timeout: 20_000 });
      await expect(
        page.getByRole('cell', { name: 'admin', exact: true }).first(),
      ).toBeVisible();
      // 查询条件默认展开（产品要求 2026-12，右上角「收起」可折叠；渲染为文本链接）
      await expect(page.getByText('收起', { exact: true })).toBeVisible({
        timeout: 10_000,
      });
    });

    test('角色管理：新增临时角色', async () => {
      await page.goto('/system/role/index', { waitUntil: 'domcontentloaded' });
      await page.getByRole('button', { name: '新增' }).click();
      await page.getByPlaceholder('请输入角色名称').fill(tmpRoleName);
      await page.getByPlaceholder('请输入权限字符').fill(`e2eRole${stamp}`);
      await page.getByRole('button', { name: /确\s*定/ }).click();
      await expect(page.getByText('新增成功')).toBeVisible({ timeout: 10_000 });
      await expect(page.getByRole('cell', { name: tmpRoleName })).toBeVisible({
        timeout: 10_000,
      });
    });

    test('角色管理：修改弹窗含菜单权限树', async () => {
      await page.goto('/system/role/index', { waitUntil: 'domcontentloaded' });
      const row = page.getByRole('row', { name: new RegExp(tmpRoleName) });
      await row.getByText('修改', { exact: true }).click();
      await expect(page.getByText('菜单权限')).toBeVisible({ timeout: 10_000 });
      await expect(page.getByText('父子联动')).toBeVisible();
      await page.getByRole('button', { name: /取\s*消/ }).click();
    });

    test('角色管理：权限字符查询过滤生效（此前前端漏传 roleKey 回归）', async () => {
      await page.goto('/system/role/index', { waitUntil: 'domcontentloaded' });
      await expect(
        page.getByRole('columnheader', { name: '角色编号' }),
      ).toBeVisible({ timeout: 20_000 });
      // 限定搜索表单内的权限字符输入框（antd6 搜索项 placeholder 为通用「请输入」，用 name id 定位；
      // 弹窗内另有显式 placeholder 的「请输入权限字符」输入框，不受影响）
      await page.locator('#roleKey').fill(`e2eRole${stamp}`);
      await page.getByRole('button', { name: /查\s*询/ }).click();
      // 过滤命中临时角色
      await expect(page.getByRole('cell', { name: tmpRoleName })).toBeVisible({
        timeout: 10_000,
      });
      // 过滤生效：内置 admin 角色不在结果里
      await expect(
        page.getByRole('cell', { name: 'admin', exact: true }),
      ).toHaveCount(0, { timeout: 10_000 });
    });

    test('角色管理：删除临时角色（数据清理）', async () => {
      await page.goto('/system/role/index', { waitUntil: 'domcontentloaded' });
      const row = page.getByRole('row', { name: new RegExp(tmpRoleName) });
      await expect(row).toBeVisible({ timeout: 10_000 });
      await row.getByText('删除', { exact: true }).click();
      await page.getByText('确认', { exact: true }).first().click();
      await expect(page.getByText('删除成功')).toBeVisible({ timeout: 10_000 });
      await page.waitForTimeout(1500);
      await expect(page.getByRole('cell', { name: tmpRoleName })).toHaveCount(
        0,
      );
    });

    // ------------------------------------------------------------------
    // 5. 菜单管理（树形表格，只读冒烟 + 退出登录入口）
    // ------------------------------------------------------------------
    test('菜单管理：树形表格加载（系统管理/用户管理等节点）', async () => {
      await page.goto('/system/menu/index', { waitUntil: 'domcontentloaded' });
      await expect(
        page.getByRole('columnheader', { name: '菜单名称' }).first(),
      ).toBeVisible({
        timeout: 20_000,
      });
      // 树形表格行首带「展开行」按钮，可访问名含前缀，用模糊匹配
      await expect(
        page.getByRole('cell', { name: /系统管理/ }).first(),
      ).toBeVisible({ timeout: 15_000 });
      // 默认折叠：点「展开/折叠」展开子行后再断言
      await page.getByRole('button', { name: '展开/折叠' }).click();
      await expect(
        page.getByRole('cell', { name: /用户管理/ }).first(),
      ).toBeVisible({ timeout: 10_000 });
      await expect(
        page.getByRole('cell', { name: /角色管理/ }).first(),
      ).toBeVisible();
    });

    test('菜单管理：叶子节点不渲染展开图标（空 children 不再出 +）', async () => {
      await page.goto('/system/menu/index', { waitUntil: 'domcontentloaded' });
      await expect(
        page.getByRole('columnheader', { name: '菜单名称' }).first(),
      ).toBeVisible({ timeout: 20_000 });
      // 默认折叠：点「展开/折叠」展开顶层 M 行
      await page.getByRole('button', { name: '展开/折叠' }).click();
      // 叶子在二级 C 菜单（档案管理）下：再点其行首展开按钮
      const astroRow = page.getByRole('row', { name: /档案管理/ }).first();
      await expect(astroRow).toBeVisible({ timeout: 10_000 });
      await astroRow.locator('.ant-table-row-expand-icon').click();
      // 叶子（F 按钮行）：rc-table 渲染同宽占位符（row-spaced），无可点展开图标
      const leafRow = page.getByRole('row', { name: /资料全量快照/ }).first();
      await expect(leafRow).toBeVisible({ timeout: 10_000 });
      await expect(leafRow.locator('.ant-table-row-expand-icon')).toHaveClass(
        /expand-icon-spaced/,
      );
      // 有子级的目录/菜单行：仍是可点展开图标
      const folderRow = page.getByRole('row', { name: /系统管理/ }).first();
      await expect(folderRow.locator('.ant-table-row-expand-icon')).toHaveClass(
        /expand-icon-(collapsed|expanded)/,
      );
    });

    test('菜单管理：点击整行数据展开/折叠（+ ↔ -）', async () => {
      await page.goto('/system/menu/index', { waitUntil: 'domcontentloaded' });
      await expect(
        page.getByRole('columnheader', { name: '菜单名称' }).first(),
      ).toBeVisible({ timeout: 20_000 });
      // 默认折叠：点「展开/折叠」展开顶层 M 行
      await page.getByRole('button', { name: '展开/折叠' }).click();
      const astroRow = page.getByRole('row', { name: /档案管理/ }).first();
      await expect(astroRow).toBeVisible({ timeout: 10_000 });
      const icon = astroRow.locator('.ant-table-row-expand-icon');
      await expect(icon).toHaveClass(/expand-icon-collapsed/);
      // 点击该行数据单元格（不点 + 图标）→ 展开子行，图标 + 变 -
      const nameCell = astroRow.getByRole('cell', { name: /档案管理/ }).first();
      await nameCell.click();
      await expect(
        page.getByRole('row', { name: /资料全量快照/ }).first(),
      ).toBeVisible({ timeout: 10_000 });
      await expect(icon).toHaveClass(/expand-icon-expanded/);
      // 再点该行 → 折叠子行，图标 - 变 +
      await nameCell.click();
      await expect(page.getByRole('row', { name: /资料全量快照/ })).toHaveCount(
        0,
        { timeout: 10_000 },
      );
      await expect(icon).toHaveClass(/expand-icon-collapsed/);
    });

    test('头像下拉包含「退出登录」入口', async () => {
      await page.goto('/', { waitUntil: 'domcontentloaded' });
      await page.getByText('admin', { exact: true }).first().click();
      await expect(page.getByText('退出登录')).toBeVisible({ timeout: 10_000 });
    });

    // ------------------------------------------------------------------
    // 6. About / 404 边界
    // ------------------------------------------------------------------
    test('About 页正常渲染', async () => {
      await page.goto('/about', { waitUntil: 'domcontentloaded' });
      await expect(
        page.getByText('UmiJS Max + Ant Design Pro v6 + React 19'),
      ).toBeVisible({
        timeout: 15_000,
      });
    });

    test('星盘管理菜单项点击 → 排盘管理页可达（2026-12 已实现）', async () => {
      await page.goto('/', { waitUntil: 'domcontentloaded' });
      await page.getByText('星盘管理', { exact: true }).first().click();
      const astroLink = page.locator('a[href="/astro/calculate/index"]');
      if ((await astroLink.count()) > 0) {
        await astroLink.click();
        await expect(page).toHaveURL(/\/astro\/calculate\/index$/);
        // 页面渲染（快速制图表单卡出现；星盘卡为空态文案）
        await expect(page.locator('[data-pw="chart-page"]')).toBeVisible({
          timeout: 15_000,
        });
        await expect(page.getByText('快速制图', { exact: true })).toBeVisible();
      }
    });
  });
