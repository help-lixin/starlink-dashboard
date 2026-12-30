/**
 * 相位表（本命盘下三角阶梯网格，全 SVG）。
 *
 * 移植 app 端 AspectTriangleView 口径：
 * - 左轨（自第二行起）+ 顶部阶梯（首行符号在最左上格位）；单元格只画
 *   column <= row 的下半三角；
 * - 标签 = app assets/glyphs 同源矢量字形（glyphAssets.ts，纯灰染色）；
 * - 相位符 = app aspectPath 同款几何矢量（合相圆环+右上斜尾 / 对分对角
 *   双圆+粗连杆 / 刑正方形 / 拱三角 / 六合六向射线），线宽 max(1.2, 格宽×0.065)，
 *   颜色按相位族（合橙/拱绿/刑红/冲红/六合蓝/次要灰）；
 * - 格内相位符下方容许度（`5°04′`）+ 入相 A / 离相 S 后缀；
 * - 格宽随容器宽度自适应（(可用宽−左轨)/(n−1)，钳制 24~42px）+
 *   ResizeObserver 重排，任何宽度下整表恰好铺满、无横向滚动。
 */
import React, {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { GLYPH_VIEWBOX, glyphPathForLabel } from './glyphAssets';
import type { AspectGrid as AspectGridData, AspectMark } from './reportMapper';

/** 行高默认值（容器无高度可用时的兜底） */
const ROW_HEIGHT_DEFAULT = 30;
/** 行高钳制区间（容器高 ÷ 行数动态均分；星盘 SVG 已限高 720px，此区间足够舒适） */
const ROW_HEIGHT_MIN = 20;
const ROW_HEIGHT_MAX = 44;
/** 小视口断点（与 index.css 的 @media (max-width: 1099px) 严格一致）：
 *  小视口两卡解除等高、相位卡按内容长高 → 行高固定 ROW_HEIGHT_MIN，
 *  不再按容器高均分（防 ResizeObserver 自反馈振荡，见 AspectGridView 注释） */
const COMPACT_VIEWPORT_QUERY = '(max-width: 1099px)';
/** 左轨宽度 */
const RAIL_WIDTH = 26;
/** 格宽钳制区间（下限低于 24 时省略度数只画符号，镜像 app 横屏 showOrb=false） */
const MIN_CELL = 16;
const MAX_CELL = 42;
/** 度数显示的格宽阈值 */
const ORB_CELL_MIN = 24;
/** 符号缩放基准（app painter 以格宽为基准；此处以定稿格 30 为基准） */
const SYMBOL_BASE = 30;

/** 45° 方向单位向量（指向右上），与 app painter 同值（Math.SQRT1_2） */
const DX_E = Math.SQRT1_2;
const DY_E = -Math.SQRT1_2;

/** 相位符 → 几何 SVG（移植 app aspectPath；cw 为当前格宽，symH 为符号绘制区高） */
function aspectSymbolSvg(
  symbol: string,
  color: string,
  cw: number,
  symH: number,
): React.ReactNode {
  const cx = cw / 2;
  const cy = symH / 2;
  const stroke = Math.max(1.1, SYMBOL_BASE * 0.065);
  const round = (v: number) => Number(v.toFixed(2));
  let el: React.ReactNode;
  switch (symbol) {
    case '☌': {
      // 合相：圆环 + 右上斜尾
      const r = SYMBOL_BASE * 0.17;
      el = (
        <>
          <circle cx={round(cx)} cy={round(cy)} r={round(r)} />
          <line
            x1={round(cx + DX_E * r)}
            y1={round(cy + DY_E * r)}
            x2={round(cx + DX_E * (r + SYMBOL_BASE * 0.16))}
            y2={round(cy + DY_E * (r + SYMBOL_BASE * 0.16))}
          />
        </>
      );
      break;
    }
    case '☍': {
      // 对分相：沿对角线的双圆环 + 粗连杆
      const r = SYMBOL_BASE * 0.11;
      const off = SYMBOL_BASE * 0.16 * DX_E;
      el = (
        <>
          <circle cx={round(cx - off)} cy={round(cy + off)} r={round(r)} />
          <circle cx={round(cx + off)} cy={round(cy - off)} r={round(r)} />
          <line
            x1={round(cx - off + DX_E * r)}
            y1={round(cy + off + DY_E * r)}
            x2={round(cx + off - DX_E * r)}
            y2={round(cy - off + DY_E * r)}
          />
        </>
      );
      break;
    }
    case '□': {
      // 刑相：正方形
      const h = SYMBOL_BASE * 0.2;
      el = (
        <rect
          x={round(cx - h)}
          y={round(cy - h)}
          width={round(h * 2)}
          height={round(h * 2)}
        />
      );
      break;
    }
    case '△': {
      // 拱相：等边三角形（顶点朝上）
      const side = SYMBOL_BASE * 0.52;
      const halfH = side * 0.433;
      el = (
        <path
          d={`M ${round(cx)} ${round(cy - halfH)} L ${round(cx - side / 2)} ${round(cy + halfH)} L ${round(cx + side / 2)} ${round(cy + halfH)} Z`}
        />
      );
      break;
    }
    case '⚹': {
      // 六合：六向射线
      const r = SYMBOL_BASE * 0.21;
      const rays: React.ReactNode[] = [];
      for (let i = 0; i < 6; i += 1) {
        const angle = Math.PI / 2 + (i * Math.PI) / 3;
        rays.push(
          <line
            key={i}
            x1={round(cx)}
            y1={round(cy)}
            x2={round(cx + r * Math.cos(angle))}
            y2={round(cy - r * Math.sin(angle))}
          />,
        );
      }
      el = <g>{rays}</g>;
      break;
    }
    default:
      // 未知相位回退字符渲染（与 app 端一致）
      return (
        <span style={{ fontSize: 13, color, lineHeight: `${symH}px` }}>
          {symbol}
        </span>
      );
  }
  return (
    <svg
      className="aspect-sym-svg"
      width={cw}
      height={symH}
      viewBox={`0 0 ${round(cw)} ${symH}`}
      fill="none"
      stroke={color}
      strokeWidth={round(stroke)}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {el}
    </svg>
  );
}

/** 标签 → SVG 字形（未命中回退文本） */
function LabelGlyph({ english }: { english: string }) {
  const inner = glyphPathForLabel(english);
  if (inner) {
    return (
      <svg
        className="chart-aspect-label-glyph"
        viewBox={GLYPH_VIEWBOX}
        aria-hidden
        data-aspect-label={english}
        // biome-ignore lint/security/noDangerouslySetInnerHtml: 资源为仓库内置常量（glyphAssets.ts，app assets/glyphs 清洗版，无用户可控输入），渲染其内部 <path>/<g> 标记
        dangerouslySetInnerHTML={{ __html: inner }}
      />
    );
  }
  return (
    <span className="chart-aspect-label-text" data-aspect-label={english}>
      {english}
    </span>
  );
}

const AspectGridView: React.FC<{ grid: AspectGridData }> = ({ grid }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [availW, setAvailW] = useState(0);
  const [availH, setAvailH] = useState(0);

  const n = grid.labels.length;

  // 小视口（<1100，断点与 index.css @media 严格一致）：两卡解除等高、
  // 相位卡按表格内容长高 → 行高固定 ROW_HEIGHT_MIN，不再按容器高均分
  // （内容驱动的高度会与 ResizeObserver 形成自反馈振荡，2026-12）
  const [smallViewport, setSmallViewport] = useState(
    () => window.matchMedia(COMPACT_VIEWPORT_QUERY).matches,
  );
  useEffect(() => {
    const mq = window.matchMedia(COMPACT_VIEWPORT_QUERY);
    const onChange = (e: MediaQueryListEvent) => setSmallViewport(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // 运行时自适应解除等高（2026-12-31）：等高模式可给相位卡的高度不足以容纳
  // 「行高下限 × 行数」时自动挂 --grow 解除等高（CSS :has 联动，见 index.css）。
  // 判据只量两个与解除动作无关的稳定量——星盘 SVG 高（宽度驱动，不随左栏
  // 布局变化）与信息卡高（内容静态）→ 无振荡回路。写死断点（1100px）在
  // 1100~1375 宽带失效（等高可行边界实为 ~1375：星盘 SVG 须 ≥ ~546px 才能
  // 在等高下放下 17 行 × 20px 表格），本方案对任意行数/信息卡高/缩放自适应。
  // 等高可给高度 = svgH + 30(星盘卡内边距) − 14(两卡 gap) − infoH − 28(相位卡内边距)
  const [grow, setGrow] = useState(false);

  // 容器宽高自适应（行高 = 可用高 ÷ 行数，须保证整表不溢出裁行）：
  // - useLayoutEffect 同步首测（首帧即正确尺寸，不闪溢出）；
  // - ResizeObserver 跟踪容器/星盘 SVG/信息卡尺寸变化（窗口缩放、列宽与
  //   卡片高度收敛都会传导）；
  // - 每次渲染后次帧 rAF 复测兜底：数据到达/布局晚收敛时自愈，杜绝「量早了」
  //   用旧的大高度算行高、末行被卡片底边裁掉的竞态（2026-12）。
  // 依赖带 n：行数变化即重新挂观测。setState 同值时不触发重渲染，无死循环。
  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return undefined;
    const update = () => {
      setAvailW((w) => (el.clientWidth === w ? w : el.clientWidth));
      setAvailH((h) => (el.clientHeight === h ? h : el.clientHeight));
      // grow 判据（相对查找，抗 SVG/信息卡元素重建）：svgH>0 排除未排盘空态。
      // 注意 SVG 元素不是 HTMLElement（SVGElement→Element），不能 instanceof
      // HTMLElement 判型，直接非空判断即可
      const main = el.closest('.chart-main');
      const svg = main?.querySelector('.chart-col-r .chart-wheel-box svg');
      const info = el.closest('.chart-col-l')?.querySelector('.chart-card');
      const svgH = svg ? svg.clientHeight : 0;
      const infoH = info ? info.clientHeight : 0;
      const next =
        n > 0 && svgH > 0 && svgH - infoH - 12 < n * ROW_HEIGHT_MIN + 2;
      setGrow((g) => (next === g ? g : next));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    const main = el.closest('.chart-main');
    const svg = main?.querySelector('.chart-col-r .chart-wheel-box svg');
    const info = el.closest('.chart-col-l')?.querySelector('.chart-card');
    if (svg) observer.observe(svg);
    if (info) observer.observe(info);
    return () => observer.disconnect();
  }, [n]);
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return undefined;
    const raf = requestAnimationFrame(() => {
      setAvailW((w) => (el.clientWidth === w ? w : el.clientWidth));
      setAvailH((h) => (el.clientHeight === h ? h : el.clientHeight));
    });
    return () => cancelAnimationFrame(raf);
  });

  const cellWidth = useMemo(() => {
    if (!n || availW <= 0) return MAX_CELL;
    const computed = Math.floor((availW - RAIL_WIDTH) / Math.max(1, n - 1));
    return Math.max(MIN_CELL, Math.min(MAX_CELL, computed));
  }, [n, availW]);
  // 行高 = 可用高 ÷ 行数（钳 20~40）：与右侧星盘卡底部贴合（2026-12）；
  // 小视口/自适应 --grow 解除等高 → 固定下限行高（卡片按内容长高，
  // 内容驱动的高度会与 ResizeObserver 形成自反馈振荡）
  const rowHeight = useMemo(() => {
    if (!n || availH <= 0) return ROW_HEIGHT_DEFAULT;
    if (smallViewport || grow) return ROW_HEIGHT_MIN;
    return Math.max(
      ROW_HEIGHT_MIN,
      Math.min(ROW_HEIGHT_MAX, Math.floor(availH / n)),
    );
  }, [n, availH, smallViewport, grow]);
  const compact = cellWidth < 34;
  // 格宽不足以单行放下度数（如 0°10' A）→ 只画符号（镜像 app 横屏口径）
  const showOrb = cellWidth >= ORB_CELL_MIN;
  // 相位符绘制区随行高缩放（14~26）
  const symbolAreaH = Math.max(14, Math.min(26, Math.round(rowHeight * 0.6)));

  const cellByKey = useMemo(() => {
    const map = new Map<string, AspectMark>();
    for (const mark of grid.cells) {
      map.set(`${mark.row}:${mark.column}`, mark);
    }
    return map;
  }, [grid.cells]);

  if (!n) {
    // 空态也用 .chart-aspect-fit 绝对定位容器：测量/观测挂载与有数据时一致
    return (
      <div
        ref={containerRef}
        className="chart-aspect-fit chart-aspect-empty"
        data-pw="aspect-grid"
      >
        暂无相位数据
      </div>
    );
  }

  const cells: React.ReactNode[] = [];
  for (let i = 0; i < n; i += 1) {
    // 左轨：自第二行起（首行符号在顶部阶梯位）
    if (i >= 1) {
      cells.push(
        <div key={`rail-${i}`} className="chart-aspect-label">
          <LabelGlyph english={grid.labels[i] as string} />
        </div>,
      );
    } else {
      cells.push(<div key={`rail-${i}`} />);
    }
    for (let j = 1; j <= n - 1; j += 1) {
      if (j === i + 1 && i < n - 1) {
        // 顶部阶梯符号
        cells.push(
          <div key={`top-${i}-${j}`} className="chart-aspect-label">
            <LabelGlyph english={grid.labels[i] as string} />
          </div>,
        );
      } else if (j <= i) {
        const mark = cellByKey.get(`${i}:${j - 1}`);
        cells.push(
          <div
            key={`cell-${i}-${j}`}
            className={`chart-aspect-cell${compact ? ' chart-aspect-cell-sm' : ''}`}
            data-aspect-cell={mark ? '1' : undefined}
          >
            {mark ? (
              <>
                {aspectSymbolSvg(
                  mark.symbol,
                  mark.color,
                  cellWidth,
                  symbolAreaH,
                )}
                {showOrb ? (
                  <span
                    className="chart-aspect-orb"
                    style={{ color: mark.color }}
                  >
                    {mark.orb}
                    {mark.applying ? ` ${mark.applying}` : ''}
                  </span>
                ) : null}
              </>
            ) : null}
          </div>,
        );
      } else {
        cells.push(
          <div key={`blank-${i}-${j}`} className="chart-aspect-blank" />,
        );
      }
    }
  }

  return (
    <div
      ref={containerRef}
      className={`chart-aspect-fit${grow ? ' chart-aspect-fit--grow' : ''}`}
      data-pw="aspect-grid"
    >
      <div
        className="chart-aspect-table"
        style={{
          gridTemplateColumns: `${RAIL_WIDTH}px repeat(${n - 1}, ${cellWidth}px)`,
          gridAutoRows: `${rowHeight}px`,
        }}
      >
        {cells}
      </div>
    </div>
  );
};

export default AspectGridView;
