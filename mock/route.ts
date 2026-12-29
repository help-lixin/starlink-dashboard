/**
 * mock：登录态与权限数据（T1 离线开发用；信封结构与后端一致）。
 */
import type { Request, Response } from 'express';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** 模拟 token（仅 mock 环境使用） */
const MOCK_TOKEN = {
  accessToken: 'mock-access-token',
  tokenType: 'Bearer',
  expiresIn: 7200,
  refreshToken: 'mock-refresh-token',
  jti: 'mock-jti',
};

export default {
  'POST /passport/login': async (req: Request, res: Response) => {
    await wait(200);
    const { username, password, captcha } = req.query as Record<string, string>;
    if (!username || !password || !captcha) {
      res.status(200).json({ code: 500, msg: '参数不完整' });
      return;
    }
    // T1 mock 约定：admin/123456 + 任意非空验证码 → 成功（e2e 友好）
    if (username === 'admin' && password === '123456') {
      res.status(200).json({ code: 200, msg: 'ok', data: MOCK_TOKEN });
      return;
    }
    res.status(401).json({ code: 401, msg: '登录失败,用户名或密码错误' });
  },

  'GET /passport/captcha': (_req: Request, res: Response) => {
    // 1x1 透明 PNG（mock 环境无真实图形验证码；T1 联调输入任意字符，
    // 想走成功分支时验证码填 mock）
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
      'base64',
    );
    res.setHeader('Content-Type', 'image/png');
    res.status(200).send(png);
  },

  'GET /passport/logout': (_req: Request, res: Response) => {
    res.status(200).json({ code: 200, msg: 'ok' });
  },

  'GET /passport/refresh/token': (_req: Request, res: Response) => {
    res.status(200).json({ code: 200, msg: 'ok', data: MOCK_TOKEN });
  },

  'GET /api/system-service/system/user/getProfile': (_req: Request, res: Response) => {
    res.status(200).json({
      code: 200,
      msg: 'ok',
      data: { postGroup: '管理员', userName: 'admin', roleGroup: 'admin', avatar: '' },
    });
  },

  'GET /api/system-service/system/menu/perms': (_req: Request, res: Response) => {
    res.status(200).json({
      code: 200,
      msg: 'ok',
      data: [
        'system:user:list',
        'system:user:add',
        'system:user:edit',
        'system:user:remove',
        'system:user:resetPwd',
        'system:role:list',
        'system:menu:list',
        'system:plugin:list',
      ],
    });
  },

  'GET /api/system-service/getRouters': (_req: Request, res: Response) => {
    res.status(200).json({
      code: 200,
      msg: 'ok',
      data: [
        { component: 'system/user/index', menuName: '用户管理', path: '/system/user/index' },
        { component: 'system/role/index', menuName: '角色管理', path: '/system/role/index' },
        { component: 'system/menu/index', menuName: '菜单管理', path: '/system/menu/index' },
        {
          component: 'system/plugin/definition/index',
          menuName: '插件定义',
          path: '/system/plugin/definition/index',
        },
        {
          component: 'system/plugin/instance/index',
          menuName: '插件实例',
          path: '/system/plugin/instance/index',
        },
      ],
    });
  },

  'GET /api/system-service/system/menu/menuTree': (_req: Request, res: Response) => {
    res.status(200).json({
      code: 200,
      msg: 'ok',
      data: [
        {
          menuId: '1',
          parentId: '0',
          menuName: '系统管理',
          component: '',
          orderNum: 1,
          icon: 'system',
          children: [
            { menuId: '11', parentId: '1', menuName: '用户管理', component: '/system/user/index', orderNum: 1, icon: 'user' },
            { menuId: '12', parentId: '1', menuName: '角色管理', component: '/system/role/index', orderNum: 2, icon: 'role' },
            { menuId: '13', parentId: '1', menuName: '菜单管理', component: '/system/menu/index', orderNum: 3, icon: 'menu' },
            { menuId: '14', parentId: '1', menuName: '插件定义', component: '/system/plugin/definition/index', orderNum: 4, icon: 'plugin' },
            { menuId: '15', parentId: '1', menuName: '插件实例', component: '/system/plugin/instance/index', orderNum: 5, icon: 'plugin' },
          ],
        },
      ],
    });
  },
};
