/**
 * 星盘服务(report/generate)英文输出 → 界面符号/中文的映射与文本解析。
 *
 * 全部为纯函数，移植 app 端 `AstroNames`（transit_synastry feature）单一口径：
 * 星座/星体/相位符号、速度·昼夜·方向·日光下·喜乐中文标签、
 * 「17°47' Cancer R」式黄经与「5.06°」式容许度的解析，以及相位表
 * 标签排序（行星用中文单字口径供表格，相位表网格标签走 SVG 字形，
 * 见 glyphAssets.ts）。
 */

/** 英文星体名 → 符号（表格混排用 Unicode 字形；相位表网格标签用 SVG 资源） */
export const BODY_GLYPHS: Record<string, string> = {
  Sun: '☉',
  Moon: '☽',
  Mercury: '☿',
  Venus: '♀',
  Mars: '♂',
  Jupiter: '♃',
  Saturn: '♄',
  Uranus: '♅',
  Neptune: '♆',
  Pluto: '♇',
  'True Node': '☊',
  'Mean Node': '☊',
  'North Node': '☊',
  'South Node': '☋',
  Lilith: '⚸',
  Chiron: '⚷',
  Ceres: '⚳',
  Pallas: '⚴',
  Juno: '⚵',
  Vesta: '⚶',
  Fortune: '⊗',
  'Part of Fortune': '⊗',
  Spirit: '⊕',
};

/** 英文星座名 → 符号 */
export const SIGN_GLYPHS: Record<string, string> = {
  Aries: '♈',
  Taurus: '♉',
  Gemini: '♊',
  Cancer: '♋',
  Leo: '♌',
  Virgo: '♍',
  Libra: '♎',
  Scorpio: '♏',
  Sagittarius: '♐',
  Capricorn: '♑',
  Aquarius: '♒',
  Pisces: '♓',
};

/** 相位英文 → 相位符号（含次要相位） */
export const ASPECT_SYMBOLS: Record<string, string> = {
  Conjunction: '☌',
  Opposition: '☍',
  Trine: '△',
  Square: '□',
  Sextile: '⚹',
  Semisquare: '∠',
  Sesquisquare: '◲',
  Quincunx: '⚻',
  Semisextile: '⚺',
};

/** 相位英文 → 颜色（与 app mock 相位三角同色系；未知灰） */
export const ASPECT_COLORS: Record<string, string> = {
  Conjunction: '#f57c00',
  Trine: '#2e7d32',
  Square: '#d32f2f',
  Opposition: '#d32f2f',
  Sextile: '#1e88e5',
  Semisquare: '#9e9e9e',
  Sesquisquare: '#9e9e9e',
};

/** 未知相位/缺省颜色（灰） */
export const DEFAULT_ASPECT_COLOR = '#9e9e9e';

/** 相位表标签排序：先十大星体、再交点，最后轴点/虚星；按报告实际出现过滤 */
export const ASPECT_LABEL_ORDER = [
  'Sun',
  'Moon',
  'Mercury',
  'Venus',
  'Mars',
  'Jupiter',
  'Saturn',
  'Uranus',
  'Neptune',
  'Pluto',
  'True Node',
  'Mean Node',
  'South Node',
  'Chiron',
  'Lilith',
  'Fortune',
  'Spirit',
  'ASC',
  'MC',
  'DSC',
  'IC',
  'Vertex',
];

/** 行星速度英文 → 中文；未知 '-' */
export function speedLabel(english: string): string {
  switch (english.trim()) {
    case 'slow':
      return '慢';
    case 'average':
      return '平均';
    case 'fast':
      return '快';
    case 'retrograde':
      return '逆行';
    case 'stationary':
      return '停';
    default:
      return '-';
  }
}

/** 昼夜得失时英文 → 中文；neutral/'—' → '-' */
export function sectLabel(english: string): string {
  switch (english.trim()) {
    case 'inSect':
      return '得时';
    case 'outOfSect':
      return '失时';
    default:
      return '-';
  }
}

/** 东出西入英文 → 中文；'—' → '-' */
export function orientationLabel(english: string): string {
  switch (english.trim()) {
    case 'oriental':
      return '东出';
    case 'occidental':
      return '西入';
    default:
      return '-';
  }
}

/** 日光下状态英文 → 中文（Lilly 口径三态互斥）；'—'/未知 → '-' */
export function solarPhaseLabel(english: string): string {
  switch (english.trim()) {
    case 'cazimi':
      return '日核';
    case 'combust':
      return '焦伤';
    case 'underBeams':
      return '日光下';
    default:
      return '-';
  }
}

/** 喜乐英文 → 中文；'—'/未知 → '-' */
export function joyLabel(english: string): string {
  return english.trim() === 'joy' ? '喜乐' : '-';
}

export function bodyGlyph(english: string): string | null {
  const key = english.trim();
  return (
    BODY_GLYPHS[key] ??
    BODY_GLYPHS[key.replaceAll('+', '').replaceAll('-', '')] ??
    null
  );
}

export function signGlyph(english: string): string | null {
  return SIGN_GLYPHS[english.trim()] ?? null;
}

export function aspectSymbol(english: string): string {
  return ASPECT_SYMBOLS[english.trim()] ?? '?';
}

export function aspectColor(english: string): string {
  return ASPECT_COLORS[english.trim()] ?? DEFAULT_ASPECT_COLOR;
}

export interface DmsPosition {
  degree: number;
  minute: number;
  sign: string;
  retrograde: boolean;
}

/** 解析「17°47' Cancer」/「6°25' Leo R」→ 度、分、星座、逆行；不符返回 null */
export function parseDmsPosition(text: string): DmsPosition | null {
  const match = /^\s*(\d{1,2})°(\d{1,2})'\s*([A-Za-z ]+?)(\s+R)?\s*$/.exec(
    text.trim(),
  );
  if (!match) return null;
  const sign = match[3].trim();
  if (!SIGN_GLYPHS[sign]) return null;
  return {
    degree: Number(match[1]),
    minute: Number(match[2]),
    sign,
    retrograde: Boolean((match[4] ?? '').trim()),
  };
}

/** 「5.06°」式容许度 → 「5°04′」（分四舍五入，两位补零，60 进位） */
export function formatOrb(degreesText: string): string {
  const value = Number.parseFloat(degreesText.trim().replaceAll('°', ''));
  if (Number.isNaN(value)) return degreesText;
  let deg = Math.floor(value);
  let minutes = Math.round((value - deg) * 60);
  if (minutes >= 60) {
    deg += 1;
    minutes = 0;
  }
  return `${deg}°${String(minutes).padStart(2, '0')}′`;
}

/** `'House 1'` / `'9'` → 1；无数字返回 0 */
export function houseNumber(text: string): number {
  const match = /\d+/.exec(text.trim());
  return match ? Number(match[0]) : 0;
}

/** `'9'` / `'7, 10'` → [9] / [7, 10]；`'—'` → [] */
export function parseIntList(text: string): number[] {
  return text
    .split(',')
    .map((part) => part.trim())
    .filter((part) => /^-?\d+$/.test(part))
    .map((part) => Number.parseInt(part, 10));
}
