/**
 * 星盘卡：astro-service `/astro/chart/svg` 返回的矢量图直渲染。
 * 服务端 SVG 已含完整样式（viewBox 1400），仅按容器宽度缩放，不做任何重绘。
 */
import React from 'react';

const ChartWheel: React.FC<{ svg: string }> = ({ svg }) => (
  <div className="chart-card">
    <div
      className="chart-wheel-box"
      data-pw="chart-wheel"
      // biome-ignore lint/security/noDangerouslySetInnerHtml: 服务端受信 SVG（同源 astro-service 生成，与 app 端 flutter_svg 直渲染同责），无用户可控输入
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  </div>
);

export default ChartWheel;
