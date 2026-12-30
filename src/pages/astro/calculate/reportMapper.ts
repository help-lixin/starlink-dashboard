/**
 * `/astro/report/generate` 返回 data → 页面表格/相位表数据。
 *
 * 字段对应关系（与页面页签一一对应，移植 app 端 ReportBundleMapper）：
 * - feature       → 特征
 * - dignities     → 黄道
 * - houses        → 宫位
 * - firdaria      → 法达（大限+子限摊平为 18 行 × 4 组连续网格）
 * - profection    → 小限（17 行 × 6 组在渲染侧切分）
 * - arabicParts   → 阿拉伯
 * - fixedStars    → 恒星
 * - aspects       → 相位三角（下三角稀疏单元格）
 */
import type {
  ChartReport,
  ReportFirdariaPeriod,
  ReportTableSection,
} from '@/services/astro/chart';

import {
  ASPECT_LABEL_ORDER,
  aspectColor,
  aspectSymbol,
  bodyGlyph,
  type DmsPosition,
  formatOrb,
  houseNumber,
  parseDmsPosition,
  parseIntList,
  signGlyph,
} from './astroNames';

/** 法达网格：18 行 × 4 组 = 72 格（与 app 端一致） */
export const FIRDARIA_ROWS = 18;
export const FIRDARIA_GROUPS = 4;

/** 小限每列行数与组数（与 app 端一致） */
export const PROFECTION_PER_COLUMN = 17;
export const PROFECTION_GROUPS = 6;

/** 报告相位行英文名 → 相位表标签键（ASPECT_LABEL_ORDER 口径）。
 *  位置/引擎层命名与名单键不同源：福点=「Part of Fortune」→「Fortune」（2026-12
 *  福点相位裁决：引擎已准入福点相位，此处归一使名单/字形/排序全部命中） */
export function aspectLabelKey(english: string): string {
  if (english === 'Part of Fortune') return 'Fortune';
  return english;
}

// ---------------------------------------------------------------------------
// 行模型
// ---------------------------------------------------------------------------

/** 黄道/宫位表的符号格：`Venus+` → ♀+；`Mars-` → ♂- */
export interface GlyphMark {
  glyph: string;
  plus: boolean;
  minus: boolean;
}

export interface ZodiacRow {
  bodyKey: string;
  glyph: string | null;
  position: DmsPosition;
  house: number;
  ruledHouses: number[];
  exaltationHouses: number[];
  domicile: GlyphMark[];
  exaltation: GlyphMark[];
  triplicity: GlyphMark[];
  term: GlyphMark[];
  face: GlyphMark[];
  detriment: GlyphMark[];
  detrimentSuffix: string;
  fall: GlyphMark[];
  fallSuffix: string;
  score: string;
  speed: string;
  sect: string;
  orient: string;
  /** 附属状态：日光下（日核/焦伤/日光下） */
  extra: string;
  /** 附属状态：喜乐 */
  joy: string;
}

export interface HouseRow {
  house: number;
  position: DmsPosition;
  domicile: GlyphMark[];
  exaltation: GlyphMark[];
  almuten: GlyphMark[];
}

export interface PeriodCell {
  major: GlyphMark | null;
  minor: GlyphMark | null;
  date: string | null;
}

export interface ProfectionCell {
  year: number;
  house: number;
  ruler: GlyphMark;
}

export interface ArabicLotRow {
  name: string;
  degree: number;
  sign: string;
  minute: number;
  house: number;
}

export interface FixedStarRow {
  name: string;
  position: DmsPosition;
  house: number;
  /** 合相原文（如 `Mercury 0°36′`、`Saturn 1°17′、ASC 1°49′`），渲染侧拆符号 */
  conjunctRaw: string;
}

/** 本命盘相位三角 */
export interface AspectGrid {
  /** 英文名单（按 ASPECT_LABEL_ORDER 过滤出现者） */
  labels: string[];
  /** 稀疏单元格，只画 column <= row 的下半三角 */
  cells: AspectMark[];
}

export interface AspectMark {
  row: number;
  column: number;
  /** 相位英文（Conjunction/Opposition/…；符号映射在渲染层） */
  aspect: string;
  symbol: string;
  /** 已格式化容许度（`5°04′`） */
  orb: string;
  color: string;
  /** 入相 A / 离相 S；null = 服务端未给出 */
  applying: 'A' | 'S' | null;
}

export interface ChartPageData {
  features: string[];
  zodiac: ZodiacRow[];
  houses: HouseRow[];
  firdaria: PeriodCell[][];
  profection: ProfectionCell[];
  arabicLots: ArabicLotRow[];
  fixedStars: FixedStarRow[];
  aspects: AspectGrid;
}

// ---------------------------------------------------------------------------
// 小工具
// ---------------------------------------------------------------------------

const rowsOf = (section: ReportTableSection | undefined): unknown[][] =>
  (section?.rows as unknown[][] | undefined) ?? [];

const cell = (row: unknown[], index: number): string =>
  row[index] == null ? '' : String(row[index]);

const cellSafe = (row: unknown[], index: number): string =>
  index < row.length ? cell(row, index) : '';

const intCell = (row: unknown[], index: number): number => {
  const parsed = Number.parseInt(cell(row, index).trim(), 10);
  return Number.isNaN(parsed) ? 0 : parsed;
};

/** `'—'` / `'-'` → '-'，其余原样 */
const dashText = (text: string): string => {
  const t = text.trim();
  return t === '—' || t === '-' ? '-' : t;
};

/** `'Venus+'` / `'Venus'` → GlyphMark；`'—'`/空 → [] */
function markCell(row: unknown[], index: number): GlyphMark[] {
  const text = cell(row, index).trim();
  if (!text || text === '—') return [];
  const glyph = bodyGlyph(text);
  if (!glyph) return [];
  return [{ glyph, plus: text.endsWith('+'), minus: false }];
}

/** `'Venus / Mars / Moon'` → 三个符号 */
function marksCell(row: unknown[], index: number): GlyphMark[] {
  return cell(row, index)
    .split('/')
    .flatMap((part) => markCell([part], 0));
}

/**
 * 陷/落两列专用：服务端形如 `Venus-`/`Saturn`/`Sun+`/`—`。
 * 减号后缀通用识别，不写死任何具体星体（与 app 端一致）。
 */
function detrimentFallMarkCell(
  row: unknown[],
  index: number,
): { marks: GlyphMark[]; suffix: string } {
  const text = cell(row, index).trim();
  if (!text || text === '—') return { marks: [], suffix: '' };
  const hasMinus = text.endsWith('-');
  const name = hasMinus ? text.slice(0, -1) : text;
  const glyph = bodyGlyph(name);
  if (!glyph) return { marks: [], suffix: '' };
  return {
    marks: [{ glyph, plus: !hasMinus && text.endsWith('+'), minus: hasMinus }],
    suffix: hasMinus ? '-' : '',
  };
}

// ---------------------------------------------------------------------------
// 各节映射
// ---------------------------------------------------------------------------

function mapFeatures(report: ChartReport): string[] {
  return rowsOf(report.feature).map((row) => cell(row, 0));
}

function mapZodiac(report: ChartReport): ZodiacRow[] {
  const result: ZodiacRow[] = [];
  for (const row of rowsOf(report.dignities)) {
    const position = parseDmsPosition(cell(row, 1));
    if (!position) continue;
    const bodyKey = cell(row, 0);
    const detriment = detrimentFallMarkCell(row, 10);
    const fall = detrimentFallMarkCell(row, 11);
    result.push({
      bodyKey,
      glyph: bodyGlyph(bodyKey),
      position,
      house: intCell(row, 2),
      ruledHouses: parseIntList(cell(row, 3)),
      exaltationHouses: parseIntList(cell(row, 4)),
      domicile: markCell(row, 5),
      exaltation: markCell(row, 6),
      triplicity: marksCell(row, 7),
      term: markCell(row, 8),
      face: markCell(row, 9),
      detriment: detriment.marks,
      detrimentSuffix: detriment.suffix,
      fall: fall.marks,
      fallSuffix: fall.suffix,
      score: dashText(cell(row, 12)),
      speed: cell(row, 13),
      sect: cell(row, 14),
      orient: cell(row, 15),
      // 列 16/17 为日光下/喜乐；旧版服务端行不足时取 '' → 标签映射 '-'（防御式）
      extra: cellSafe(row, 16),
      joy: cellSafe(row, 17),
    });
  }
  return result;
}

function mapHouses(report: ChartReport): HouseRow[] {
  const result: HouseRow[] = [];
  for (const row of rowsOf(report.houses)) {
    const position = parseDmsPosition(cell(row, 1));
    const domicile = markCell(row, 2);
    const almuten = markCell(row, 4);
    if (!position || !domicile.length || !almuten.length) continue;
    result.push({
      house: houseNumber(cell(row, 0)),
      position,
      domicile,
      exaltation: markCell(row, 3),
      almuten,
    });
  }
  return result;
}

/**
 * 服务端按大限(periods)给出子限(subPeriods)；页面是 4 组 × 18 行连续网格。
 * 摊平规则（与 app 端逐格核对一致）：
 * 1. 每个大限先放一格「主星 + 起始日期」（无次星）；
 * 2. 其后跳过与大限同星的首个子限，依次放「主星 + 次星 + 次限起始日」；
 * 3. 只取 startAge < 100 的格子；
 * 4. 按每列 18 行切成最多 4 列，不足补空格。
 */
function mapFirdaria(report: ChartReport): PeriodCell[][] {
  const periods = (report.firdaria?.periods ?? []) as ReportFirdariaPeriod[];
  const cells: PeriodCell[] = [];
  for (const period of periods) {
    const major = bodyGlyph(period.planet ?? '');
    const startAge = period.startAge ?? 0;
    if (!major || startAge >= 100) continue;
    cells.push({
      major: { glyph: major, plus: false, minus: false },
      minor: null,
      date: period.startDate ?? null,
    });
    for (const sub of (period.subPeriods ?? []).slice(1)) {
      const minor = bodyGlyph(sub.planet ?? '');
      const subAge = sub.startAge ?? 0;
      if (!minor || subAge >= 100) continue;
      cells.push({
        major: { glyph: major, plus: false, minus: false },
        minor: { glyph: minor, plus: false, minus: false },
        date: sub.startDate ?? null,
      });
    }
  }
  const capacity = FIRDARIA_ROWS * FIRDARIA_GROUPS;
  const clipped = cells.slice(0, capacity);
  const grid: PeriodCell[][] = [];
  for (let row = 0; row < FIRDARIA_ROWS; row += 1) {
    const line: PeriodCell[] = [];
    for (let group = 0; group < FIRDARIA_GROUPS; group += 1) {
      const index = group * FIRDARIA_ROWS + row;
      line.push(
        index < clipped.length
          ? (clipped[index] as PeriodCell)
          : { major: null, minor: null, date: null },
      );
    }
    grid.push(line);
  }
  return grid;
}

function mapProfection(report: ChartReport): ProfectionCell[] {
  const result: ProfectionCell[] = [];
  for (const row of rowsOf(report.profection)) {
    const ruler = markCell(row, 2);
    if (!ruler.length) continue;
    result.push({
      year: intCell(row, 0),
      house: intCell(row, 1),
      ruler: ruler[0] as GlyphMark,
    });
  }
  return result;
}

function mapArabic(report: ChartReport): ArabicLotRow[] {
  const result: ArabicLotRow[] = [];
  for (const row of rowsOf(report.arabicParts)) {
    const sign = signGlyph(cell(row, 2));
    if (!sign) continue;
    result.push({
      name: cell(row, 0),
      degree: intCell(row, 1),
      sign: cell(row, 2),
      minute: intCell(row, 3),
      house: intCell(row, 4),
    });
  }
  return result;
}

function mapFixedStars(report: ChartReport): FixedStarRow[] {
  const result: FixedStarRow[] = [];
  for (const row of rowsOf(report.fixedStars)) {
    const position = parseDmsPosition(cell(row, 1));
    if (!position) continue;
    result.push({
      name: cell(row, 0),
      position,
      house: intCell(row, 2),
      conjunctRaw: cell(row, 3),
    });
  }
  return result;
}

function mapAspects(report: ChartReport): AspectGrid {
  const rows = rowsOf(report.aspects);
  // 标签：按既定顺序过滤出报告中实际出现的星体（Part of Fortune → Fortune 归一）
  const present = new Set<string>();
  for (const row of rows) {
    present.add(aspectLabelKey(cell(row, 0)));
    present.add(aspectLabelKey(cell(row, 2)));
  }
  const orderedNames = ASPECT_LABEL_ORDER.filter((name) => present.has(name));
  const index = new Map(orderedNames.map((name, i) => [name, i]));
  const cells: AspectMark[] = [];
  for (const row of rows) {
    const first = index.get(aspectLabelKey(cell(row, 0)));
    const second = index.get(aspectLabelKey(cell(row, 2)));
    if (first == null || second == null || first === second) continue;
    const hi = Math.max(first, second);
    const lo = Math.min(first, second);
    const aspectEnglish = cell(row, 1);
    const applyingText = cell(row, 4).trim();
    cells.push({
      row: hi,
      column: lo,
      aspect: aspectEnglish,
      symbol: aspectSymbol(aspectEnglish),
      orb: formatOrb(cell(row, 3)),
      color: aspectColor(aspectEnglish),
      applying:
        applyingText === 'A' || applyingText === 'S'
          ? (applyingText as 'A' | 'S')
          : null,
    });
  }
  return { labels: orderedNames, cells };
}

/** 报告 JSON → 页面数据（入口） */
export function mapChartReport(report: ChartReport): ChartPageData {
  return {
    features: mapFeatures(report),
    zodiac: mapZodiac(report),
    houses: mapHouses(report),
    firdaria: mapFirdaria(report),
    profection: mapProfection(report),
    arabicLots: mapArabic(report),
    fixedStars: mapFixedStars(report),
    aspects: mapAspects(report),
  };
}
