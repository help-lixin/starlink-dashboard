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
        '/system/user/list',
        '/system/user/add',
        '/system/user/edit',
        '/system/user/del/*',
        '/system/user/resetPwd',
        '/system/role/list',
        '/system/menu/list',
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
      ],
    });
  },

  'GET /api/system-service/system/menu/menuTree': (_req: Request, res: Response) => {
    res.status(200).json({
      code: 200,
      msg: 'ok',
      data: [
        {
          // 复刻真实后端形态：父级目录 component=null、icon 为 element-plus 名、
          // 子级 component 无前导斜杠（曾在本地被带斜杠 mock 掩盖导致线上 404）
          menuId: 1,
          parentId: 0,
          menuName: '系统管理',
          component: null,
          orderNum: 1,
          icon: 'House',
          children: [
            { menuId: 2, parentId: 1, menuName: '用户管理', component: 'system/user/index', orderNum: 1, icon: 'user' },
            { menuId: 12, parentId: 1, menuName: '角色管理', component: 'system/role/index', orderNum: 2, icon: 'peoples' },
            { menuId: 13, parentId: 1, menuName: '菜单管理', component: 'system/menu/index', orderNum: 3, icon: 'tree-table' },
          ],
        },
        {
          menuId: 2,
          parentId: 0,
          menuName: '星盘管理',
          component: null,
          orderNum: 2,
          icon: 'House',
          children: [
            { menuId: 20, parentId: 2, menuName: '排盘管理', component: 'astro/calculate/index', orderNum: 1, icon: 'user' },
            { menuId: 21, parentId: 2, menuName: '档案管理', component: 'astro/profile/index', orderNum: 2, icon: 'user' },
          ],
        },
      ],
    });
  },
};
