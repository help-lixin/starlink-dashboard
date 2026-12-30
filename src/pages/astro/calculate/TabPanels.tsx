/**
 * 底部七页签数据面板（移植 app 端 ChartDataPanel 各表格口径）：
 * 特征 / 黄道 / 宫位 / 法达 / 小限 / 阿拉伯 / 恒星。
 *
 * - 黄道：两层表头（先天黄道状态 8 列 + 附属状态 5 列），首尾星体列；
 * - 法达星限 / 小限法：多组摊平网格，组间虚线分隔（app dashedAfter）；
 * - 混排文本（特征句 / 恒星合相）：行星符号统一纯灰（app tableGlyphGrey），
 *   轴点词（ASC/AC/MC/Vertex）灰粗（app AxisPiece 回退文本口径）。
 */
import React, { useState } from 'react';

import {
  BODY_GLYPHS,
  type DmsPosition,
  joyLabel,
  orientationLabel,
  sectLabel,
  signGlyph,
  solarPhaseLabel,
  speedLabel,
} from './astroNames';
import type {
  ArabicLotRow,
  ChartPageData,
  FixedStarRow,
  GlyphMark,
  HouseRow,
  PeriodCell,
  ProfectionCell,
  ZodiacRow,
} from './reportMapper';
import { PROFECTION_GROUPS, PROFECTION_PER_COLUMN } from './reportMapper';

const TABS = [
  '特征',
  '黄道',
  '宫位',
  '法达',
  '小限',
  '阿拉伯',
  '恒星',
] as const;
export type ChartTab = (typeof TABS)[number];

// ---------------------------------------------------------------------------
// 单元格渲染件
// ---------------------------------------------------------------------------

/** 星体符号串：`♀+` / `♂-` */
function MarksRun({ marks }: { marks: GlyphMark[] }) {
  if (!marks.length) return null;
  return (
    <>
      {marks.map((mark) => (
        <span
          key={`${mark.glyph}${mark.plus ? '+' : ''}${mark.minus ? '-' : ''}`}
          className="chart-gl chart-gl-s"
        >
          {mark.glyph}
          {mark.plus ? '+' : ''}
          {mark.minus ? '-' : ''}
        </span>
      ))}
    </>
  );
}

/** 黄经度数：度 + 星座符 + 分 (+ Rx) */
function LongitudeCell({ position }: { position: DmsPosition }) {
  const glyph = signGlyph(position.sign);
  return (
    <span className="chart-td-long">
      <span className="chart-d">{position.degree}</span>
      <span className="chart-gl chart-gl-s">{glyph ?? position.sign}</span>
      <span className="chart-m">{position.minute}</span>
      {position.retrograde ? <span className="chart-rx">Rx</span> : null}
    </span>
  );
}

/**
 * 混排文本：行星符号字符 → 灰符号；ASC/AC/MC/Vertex 词 → 灰粗；其余原样。
 * （app parseFeaturePieces / splitAxisPieces 的 React 版）
 */
const GLYPH_CHARS = new Set<string>(Object.values(BODY_GLYPHS));
const AXIS_LABELS = ['Vertex', 'ASC', 'AC', 'MC'];

export function MixedText({ text }: { text: string }) {
  const nodes: React.ReactNode[] = [];
  let buf = '';
  let seq = 0;
  const flush = () => {
    if (!buf) return;
    // 轴点词灰粗（词边界）
    const parts = buf.split(/(\b(?:Vertex|ASC|AC|MC)\b)/g);
    parts.forEach((part) => {
      if (!part) return;
      seq += 1;
      if (AXIS_LABELS.includes(part)) {
        nodes.push(
          <span key={`ax${seq}`} className="chart-gl chart-gl-axis">
            {part}
          </span>,
        );
      } else {
        nodes.push(<span key={`tx${seq}`}>{part}</span>);
      }
    });
    buf = '';
  };
  Array.from(text).forEach((ch) => {
    if (GLYPH_CHARS.has(ch)) {
      flush();
      seq += 1;
      nodes.push(
        <span key={`g${seq}`} className="chart-gl chart-gl-s">
          {ch}
        </span>,
      );
    } else {
      buf += ch;
    }
  });
  flush();
  return <>{nodes}</>;
}

// ---------------------------------------------------------------------------
// 表格骨架
// ---------------------------------------------------------------------------

interface CellSpec {
  text?: string;
  node?: React.ReactNode;
  /** 组末虚线分隔（app dashedAfter） */
  sep?: boolean;
}

function renderRow(cells: CellSpec[], key: number) {
  return (
    <tr key={key}>
      {cells.map((c, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: 静态表格，列位置即稳定标识（无重排）
        <td key={i} className={c.sep ? 'chart-grp-sep' : undefined}>
          {c.node ?? c.text ?? ''}
        </td>
      ))}
    </tr>
  );
}

function AstroTable({
  title,
  head,
  bodyRows,
  feature = false,
}: {
  title?: string;
  head?: CellSpec[];
  bodyRows: CellSpec[][];
  feature?: boolean;
}) {
  return (
    <>
      {title ? <div className="chart-tab-title">{title}</div> : null}
      <div className="chart-tbl-scroll">
        <table
          className={`chart-astro${feature ? ' chart-feature' : ''}`}
          data-pw="panel-table"
        >
          {head ? (
            <thead>
              <tr>
                {head.map((c, i) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: 静态表头，列位置即稳定标识
                  <th key={i} className={c.sep ? 'chart-grp-sep' : undefined}>
                    {c.text ?? ''}
                  </th>
                ))}
              </tr>
            </thead>
          ) : null}
          <tbody>{bodyRows.map(renderRow)}</tbody>
        </table>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// 各页签表体
// ---------------------------------------------------------------------------

function FeaturePanel({ data }: { data: ChartPageData }) {
  return (
    <AstroTable
      feature
      bodyRows={data.features.map((text) => [
        { node: <MixedText text={text} /> },
      ])}
    />
  );
}

/** 黄道两层表头（原生两层 tr） */
function zodiacHead(): React.ReactNode {
  return (
    <>
      <tr>
        <th rowSpan={2}>星体</th>
        <th rowSpan={2}>黄经度数</th>
        <th rowSpan={2}>落宫</th>
        <th rowSpan={2}>守护宫</th>
        <th rowSpan={2}>曜升宫</th>
        <th colSpan={8}>先天黄道状态</th>
        <th colSpan={5} className="chart-grp-sep">
          附属状态
        </th>
        <th rowSpan={2}>星体</th>
      </tr>
      <tr>
        <th>本垣</th>
        <th>曜升</th>
        <th>三分</th>
        <th>界</th>
        <th>十度</th>
        <th>陷</th>
        <th>落</th>
        <th>分数</th>
        <th>速度</th>
        <th>昼夜</th>
        <th className="chart-grp-sep">方向</th>
        <th>日光下</th>
        <th>喜乐</th>
      </tr>
    </>
  );
}

function zodiacBody(rows: ZodiacRow[]): CellSpec[][] {
  return rows.map((row) => {
    const bodyCell: CellSpec = {
      node: (
        <MarksRun
          marks={
            row.glyph ? [{ glyph: row.glyph, plus: false, minus: false }] : []
          }
        />
      ),
    };
    return [
      bodyCell,
      { node: <LongitudeCell position={row.position} /> },
      { text: String(row.house) },
      { text: row.ruledHouses.length ? row.ruledHouses.join(' ') : '' },
      {
        text: row.exaltationHouses.length ? row.exaltationHouses.join(' ') : '',
      },
      { node: <MarksRun marks={row.domicile} /> },
      { node: <MarksRun marks={row.exaltation} /> },
      { node: <MarksRun marks={row.triplicity} /> },
      { node: <MarksRun marks={row.term} /> },
      { node: <MarksRun marks={row.face} /> },
      { node: <MarksRun marks={row.detriment} /> },
      { node: <MarksRun marks={row.fall} /> },
      { text: row.score },
      { text: speedLabel(row.speed) },
      { text: sectLabel(row.sect) },
      { text: orientationLabel(row.orient), sep: true },
      { text: solarPhaseLabel(row.extra) },
      { text: joyLabel(row.joy) },
      bodyCell,
    ];
  });
}

function ZodiacPanel({ rows }: { rows: ZodiacRow[] }) {
  return (
    <div className="chart-tbl-scroll">
      <table className="chart-astro" data-pw="panel-table">
        <thead>{zodiacHead()}</thead>
        <tbody>{zodiacBody(rows).map(renderRow)}</tbody>
      </table>
    </div>
  );
}

function HousePanel({ rows }: { rows: HouseRow[] }) {
  const body = rows.map((row) => [
    { text: String(row.house) },
    { node: <LongitudeCell position={row.position} /> },
    { node: <MarksRun marks={row.domicile} /> },
    { node: <MarksRun marks={row.exaltation} /> },
    { node: <MarksRun marks={row.almuten} /> },
  ]);
  return (
    <AstroTable
      head={[
        { text: '宫' },
        { text: '黄经度数' },
        { text: '本垣' },
        { text: '曜升' },
        { text: '宫神星' },
      ]}
      bodyRows={body}
    />
  );
}

function FirdariaPanel({ rows }: { rows: PeriodCell[][] }) {
  const head: CellSpec[] = [];
  for (let g = 0; g < 4; g += 1) {
    head.push({ text: '主' }, { text: '次' }, { text: '起始日期', sep: g < 3 });
  }
  const body = rows.map((line) => {
    const cells: CellSpec[] = [];
    for (let g = 0; g < 4; g += 1) {
      const cell = line[g] as PeriodCell;
      cells.push(
        { node: cell.major ? <MarksRun marks={[cell.major]} /> : null },
        { node: cell.minor ? <MarksRun marks={[cell.minor]} /> : null },
        { text: cell.date ?? '', sep: g < 3 },
      );
    }
    return cells;
  });
  return <AstroTable title="法达星限" head={head} bodyRows={body} />;
}

function ProfectionPanel({ cells }: { cells: ProfectionCell[] }) {
  const head: CellSpec[] = [];
  for (let g = 0; g < PROFECTION_GROUPS; g += 1) {
    head.push(
      { text: '年' },
      { text: '宫' },
      { text: '主星', sep: g < PROFECTION_GROUPS - 1 },
    );
  }
  const body: CellSpec[][] = [];
  for (let row = 0; row < PROFECTION_PER_COLUMN; row += 1) {
    const line: CellSpec[] = [];
    for (let g = 0; g < PROFECTION_GROUPS; g += 1) {
      const index = g * PROFECTION_PER_COLUMN + row;
      const cell = cells[index];
      line.push(
        { text: cell ? String(cell.year) : '' },
        { text: cell ? String(cell.house) : '' },
        {
          node: cell ? <MarksRun marks={[cell.ruler]} /> : null,
          sep: g < PROFECTION_GROUPS - 1,
        },
      );
    }
    body.push(line);
  }
  return (
    <AstroTable title="小限法 (该年生日起限)" head={head} bodyRows={body} />
  );
}

function ArabicPanel({ rows }: { rows: ArabicLotRow[] }) {
  const body = rows.map((row) => [
    { text: row.name },
    {
      node: (
        <span className="chart-td-long">
          <span className="chart-d">{row.degree}</span>
          <span className="chart-gl chart-gl-s">
            {signGlyph(row.sign) ?? row.sign}
          </span>
          <span className="chart-m">{row.minute}</span>
        </span>
      ),
    },
    { text: String(row.house) },
  ]);
  return (
    <AstroTable
      head={[{ text: '阿拉伯点' }, { text: '黄经度数' }, { text: '宫位' }]}
      bodyRows={body}
    />
  );
}

function StarPanel({ rows }: { rows: FixedStarRow[] }) {
  const body = rows.map((row) => [
    { text: row.name },
    { node: <LongitudeCell position={row.position} /> },
    { text: String(row.house) },
    { node: <MixedText text={row.conjunctRaw} /> },
  ]);
  return (
    <AstroTable
      head={[
        { text: '恒星' },
        { text: '黄经度数' },
        { text: '宫位' },
        { text: '合相' },
      ]}
      bodyRows={body}
    />
  );
}

// ---------------------------------------------------------------------------
// 页签条
// ---------------------------------------------------------------------------

const TabPanels: React.FC<{ data: ChartPageData }> = ({ data }) => {
  const [tab, setTab] = useState<ChartTab>('特征');
  return (
    <div className="chart-card">
      <div className="chart-tabs" data-pw="chart-tabs">
        {TABS.map((label) => (
          <button
            key={label}
            type="button"
            className={tab === label ? 'chart-tab-on' : undefined}
            onClick={() => setTab(label)}
            data-pw={`tab-${label}`}
          >
            {label}
          </button>
        ))}
      </div>
      <div data-pw={`panel-${tab}`}>
        {tab === '特征' ? <FeaturePanel data={data} /> : null}
        {tab === '黄道' ? <ZodiacPanel rows={data.zodiac} /> : null}
        {tab === '宫位' ? <HousePanel rows={data.houses} /> : null}
        {tab === '法达' ? <FirdariaPanel rows={data.firdaria} /> : null}
        {tab === '小限' ? <ProfectionPanel cells={data.profection} /> : null}
        {tab === '阿拉伯' ? <ArabicPanel rows={data.arabicLots} /> : null}
        {tab === '恒星' ? <StarPanel rows={data.fixedStars} /> : null}
      </div>
    </div>
  );
};

export default TabPanels;
