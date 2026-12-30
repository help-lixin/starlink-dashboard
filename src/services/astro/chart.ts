/**
 * astro-service 排盘（排盘管理页）。
 *
 * 契约镜像 app 端 `AstroApiClient`（transit_synastry feature）：
 * - `POST /astro/report/generate?format=json` → 报告 JSON（信封 {code,msg,data}）；
 * - `POST /astro/chart/svg`                  → 星盘 SVG **裸文本**（非信封，
 *   须校验响应含 `<svg`，错误时可能返回 JSON {msg}）。
 *
 * 请求体与 app 端 `_requestBody` 一致（本命盘口径）：
 * { datetime, location, latitude, longitude, timezone, theme:'classic',
 *   houseSystems:[apiName], size, system:'western', showAsteroids:true }
 * - datetime 为**本地钟面时间**（时区语义由 timezone 字段表达）；
 * - timezone 用 `UTC +8` 标签去空格（`UTC+8`），与 app normalizeTimezone 一致；
 * - latitude/longitude 十进制（E/N 为正、W/S 为负）。
 */
import { ASTRO_SERVICE, request, unwrap } from '@/utils/request';

/** 星盘 SVG 基准尺寸（viewBox 边长；与 app 端 fetchChartSvg 一致取 1400） */
export const CHART_SVG_SIZE = 1400;

/** 宫位制（app HouseSystem 同款九种；服务端不识别会静默回退 Placidus） */
export interface HouseSystemOption {
  /** 星盘服务 houseSystems 参数名 */
  apiName: string;
  /** 界面中文 */
  label: string;
}

export const HOUSE_SYSTEMS: HouseSystemOption[] = [
  { apiName: 'Whole Sign', label: '整宫制' },
  { apiName: 'Equal', label: '等宫制' },
  { apiName: 'Porphyry', label: '波菲里制' },
  { apiName: 'Alcabitius', label: '阿卡比特制' },
  { apiName: 'Campanus', label: '坎帕努斯制' },
  { apiName: 'Regiomontanus', label: '瑞吉奥蒙塔努斯制' },
  { apiName: 'Placidus', label: '普拉西德制' },
  { apiName: 'Koch', label: '科赫制' },
  { apiName: 'Morinus', label: '莫林制' },
];

/** 排盘表单 → 服务端请求体 */
export interface ChartRequestBody {
  /** 本地钟面 `yyyy-MM-ddTHH:mm:ss` */
  datetime: string;
  location: string;
  latitude: number;
  longitude: number;
  /** `UTC+8` / `UTC-5` / `UTC+5:30`（`UTC +8` 去空格） */
  timezone: string;
  theme: 'classic';
  houseSystems: string[];
  size: number;
  system: 'western';
  showAsteroids: boolean;
}

/** 排盘入参（页面表单语义） */
export interface ChartCastInput {
  /** 本地钟面 `yyyy-MM-ddTHH:mm:ss` */
  datetime: string;
  location: string;
  latitude: number;
  longitude: number;
  /** `UTC +8` 式标签（GMT_OPTIONS 的 value） */
  gmtLabel: string;
  houseApiName: string;
}

/** `UTC +8` → `UTC+8`；`UTC 0` → `UTC0`（镜像 app normalizeTimezone） */
export function normalizeTimezone(gmtLabel: string): string {
  return gmtLabel.replaceAll(/\s+/g, '');
}

/** 排盘入参 → 请求体（纯函数，单测覆盖） */
export function buildChartRequestBody(input: ChartCastInput): ChartRequestBody {
  return {
    datetime: input.datetime,
    location: input.location,
    latitude: input.latitude,
    longitude: input.longitude,
    timezone: normalizeTimezone(input.gmtLabel),
    theme: 'classic',
    houseSystems: [input.houseApiName],
    size: CHART_SVG_SIZE,
    system: 'western',
    showAsteroids: true,
  };
}

/** 拉取报告 JSON（信封解包；code != 200 由 unwrap 统一提示） */
export function generateReport(
  body: ChartRequestBody,
): Promise<ChartReport> {
  return unwrap<ChartReport>(
    request.post(`${ASTRO_SERVICE}/astro/report/generate`, body, {
      params: { format: 'json' },
    }),
  );
}

/**
 * 拉取星盘 SVG 裸文本；非 200 / 响应不含 `<svg` 抛 Error（msg 透出服务端文案）。
 */
export async function fetchChartSvg(body: ChartRequestBody): Promise<string> {
  const res = await request.post<string>(
    `${ASTRO_SERVICE}/astro/chart/svg`,
    body,
    { responseType: 'text' },
  );
  const text = typeof res.data === 'string' ? res.data : String(res.data ?? '');
  if (!text.includes('<svg')) {
    // 服务端可能以 JSON 返回错误，尝试取 msg 透出
    let serverMsg = '';
    try {
      serverMsg = (JSON.parse(text) as { msg?: string }).msg ?? '';
    } catch {
      /* 非 JSON：维持空文案 */
    }
    throw new Error(serverMsg || '星盘生成失败');
  }
  return text;
}

// ---------------------------------------------------------------------------
// 报告 JSON 类型（服务端 data 形状；表格节均为 {headers, rows}）
// ---------------------------------------------------------------------------

export interface ReportTableSection {
  headers?: unknown[];
  rows?: unknown[][];
}

export interface ReportDignitiesSection {
  sect?: string;
  headers?: unknown[];
  rows?: unknown[][];
}

export interface ReportHousesSection {
  houseSystem?: string;
  sect?: string;
  headers?: unknown[];
  rows?: unknown[][];
}

export interface ReportFirdariaPeriod {
  planet?: string;
  startDate?: string;
  endDate?: string;
  startAge?: number;
  endAge?: number;
  subPeriods?: ReportFirdariaPeriod[];
}

export interface ReportFirdariaSection {
  sect?: string;
  method?: string;
  cycleYears?: number;
  rounds?: number;
  periods?: ReportFirdariaPeriod[];
}

export interface ReportProfectionSection {
  title?: string;
  headers?: unknown[];
  rows?: unknown[][];
}

export interface ReportArabicSection {
  sect?: string;
  headers?: unknown[];
  rows?: unknown[][];
}

export interface ReportFixedStarsSection {
  houseSystem?: string;
  headers?: unknown[];
  rows?: unknown[][];
}

export interface ReportAspectsSection {
  headers?: unknown[];
  rows?: unknown[][];
}

/** `/astro/report/generate` 的 data（本命盘口径） */
export interface ChartReport {
  title?: string;
  generatedAt?: string;
  overview?: Record<string, string>;
  planetPositions?: ReportTableSection;
  houseCusps?: ReportTableSection;
  houses?: ReportHousesSection;
  aspects?: ReportAspectsSection;
  dignities?: ReportDignitiesSection;
  fixedStars?: ReportFixedStarsSection;
  julianDay?: number;
  feature?: ReportTableSection;
  dispositor?: unknown;
  profection?: ReportProfectionSection;
  firdaria?: ReportFirdariaSection;
  arabicParts?: ReportArabicSection;
  system?: string;
}
