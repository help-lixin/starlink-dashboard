/**
 * @name umi 的路由配置
 * @description 只支持 path,component,routes,redirect,wrappers,name,icon 的配置
 * @param path  path 只支持两种占位符配置，第一种是动态参数 :id 的形式，第二种是 * 通配符，通配符只能出现路由字符串的最后。
 * @param component 配置 location 和 path 匹配后用于渲染的 React 组件路径。可以是绝对路径，也可以是相对路径，如果是相对路径，会从 src/pages 开始找起。
 * @param routes 配置子路由，通常在需要为多个路径增加 layout 组件时使用。
 * @param redirect 配置路由跳转
 * @param wrappers 配置路由组件的包装组件，通过包装组件可以为当前的路由组件组合进更多的功能。 比如，可以用于路由级别的权限校验
 * @param name 配置路由的标题，默认读取国际化文件 menu.ts 中 menu.xxxx 的值，如配置 name 为 login，则读取 menu.ts 中 menu.login 的取值作为标题
 * @param icon 配置路由的图标，取值参考 https://ant.design/components/icon-cn， 注意去除风格后缀和大小写，如想要配置图标为 <StepBackwardOutlined /> 则取值应为 stepBackward 或 StepBackward，如想要配置图标为 <UserOutlined /> 则取值应为 user 或者 User
 * @doc https://umijs.org/docs/guides/routes
 *
 * ---------------------------------------------------------------------------
 * 路由路径与旧版(Vue)逐字一致（见 tag legacy-vue-final:src/router/index.ts）：
 *   /login  /  /about  /system/{user,role,menu}/index  /system/plugin/{definition,instance}/index  404
 *
 * 动态裁剪说明：/system/** 五条路由在此静态声明（保证 component 映射存在），
 * 实际是否可达由后端 /getRouters 返回结果在 src/app.tsx 的 patchClientRoutes 中
 * 运行时裁剪 —— 与旧版「动态路由 + removeRoute」语义等价。
 * 侧边菜单不使用本文件的 name/icon，而是由 /system/menu/menuTree 数据驱动（见 app.tsx layout）。
 */
export default [
  {
    path: '/login',
    layout: false,
    name: 'login',
    component: './user/login',
  },
  {
    path: '/',
    name: 'home',
    icon: 'home',
    component: './Welcome',
  },
  {
    path: '/about',
    name: 'about',
    component: './About',
  },
  {
    path: '/system/user/index',
    name: 'user',
    component: './system/user',
  },
  {
    path: '/system/role/index',
    name: 'role',
    component: './system/role',
  },
  {
    path: '/system/menu/index',
    name: 'menu',
    component: './system/menu',
  },
  {
    path: '/system/plugin/definition/index',
    name: 'plugin-definition',
    component: './system/plugin/definition',
  },
  {
    path: '/system/plugin/instance/index',
    name: 'plugin-instance',
    component: './system/plugin/instance',
  },
  {
    path: '/',
    redirect: '/',
  },
  {
    component: './exception/404',
    path: '/*',
  },
];
