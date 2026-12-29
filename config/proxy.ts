/**
 * @name 代理的配置
 * @see 在生产环境 代理是无法生效的，所以这里没有生产环境的配置
 * -------------------------------
 * The agent cannot take effect in the production environment
 * so there is no configuration of the production environment
 * For details, please see
 * https://pro.ant.design/docs/deploy
 *
 * @doc https://umijs.org/docs/guides/proxy
 *
 * ---------------------------------------------------------------------------
 * Starlink Dashboard 本地联调架构（经实测确认，详见 docs/infra-notes.md）：
 *
 *   浏览器 → localhost:8000 (umi dev)
 *     ├─ /api/**      ──proxy──▶ http://120.53.234.50:5000/api/**  → gateway(10.2.4.14:9000)
 *     └─ /passport/** ──proxy──▶ http://120.53.234.50:5000/passport/** → passport(10.2.4.14:8080)
 *
 * 设计要点：
 * 1. dev 与 prod 的请求路径完全一致（/api/system-service、/passport/**），
 *    代理不做任何 pathRewrite —— 旧项目「dev 双前缀 /api/api/...」的历史包袱不再保留；
 * 2. 120.53.234.50:5000 是 nginx 边缘节点（与 443 同一 server block），
 *    /api/ → gateway、/passport/ → passport 两个反代在 IP 直连(default server)下同样生效；
 * 3. passport 的 JSESSIONID 为 host-only Cookie（无 Domain 属性），
 *    经本地代理中转后浏览器对 localhost 正常存储，无需 cookieDomainRewrite；
 * 4. 不走 443：本地对 SNI=astro.hk.cn 握手会被 reset，且两个域名均无公网 A 记录。
 */
export default {
  dev: {
    '/api/': {
      target: 'http://120.53.234.50:5000',
      changeOrigin: true,
    },
    '/passport/': {
      target: 'http://120.53.234.50:5000',
      changeOrigin: true,
    },
  },
};
