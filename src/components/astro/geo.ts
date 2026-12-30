/**
 * 经纬度度分标签与换算（镜像 app 端 GeoCoordinate；档案管理 / 排盘管理共用）。
 */

export const LON_PATTERN = /^(\d{1,3})°([EW])(\d{1,2})'$/;
export const LAT_PATTERN = /^(\d{1,3})°([NS])(\d{1,2})'$/;

export interface Coordinate {
  deg: number;
  h: string;
  min: number;
}

/** 解析并校验：格式不符 / 分 >59 / 度超半球范围返回 null（半球字母宽容大写） */
export function parseCoordinate(
  label: string,
  pattern: RegExp,
  maxDegrees: number,
): Coordinate | null {
  const match = pattern.exec(label.trim().toUpperCase());
  if (!match) return null;
  const deg = Number(match[1]);
  const min = Number(match[3]);
  if (min > 59 || deg > maxDegrees) return null;
  return { deg, h: match[2], min };
}

/** 规范化输出：分两位补零（`112°e33'` → `112°E33'`） */
export function formatCoordinate(coordinate: Coordinate): string {
  return `${coordinate.deg}°${coordinate.h}${String(coordinate.min).padStart(2, '0')}'`;
}

/** 十进制 → 度/半球/分（地图选点回填；分四舍五入 60 进位，镜像 app format） */
export function decimalToParts(
  value: number,
  maxDegrees: number,
  positive: string,
  negative: string,
): Coordinate | null {
  if (!Number.isFinite(value)) return null;
  const hemisphere = value < 0 ? negative : positive;
  const abs = Math.abs(value);
  let deg = Math.floor(abs);
  let min = Math.round((abs - deg) * 60);
  if (min >= 60) {
    deg += 1;
    min = 0;
  }
  if (deg > maxDegrees) return null;
  return { deg, h: hemisphere, min };
}

/**
 * 度/半球/分 三列 → 十进制（星盘服务 latitude/longitude 用；E/N 为正、W/S 为负）。
 * 度与分均为空视为 0（镜像档案页 fieldsToDecimal 语义）。
 */
export function partsToDecimal(
  deg: number | undefined,
  hemi: string | undefined,
  min: number | undefined,
): number {
  if (deg == null && min == null) return 0;
  const value = (deg ?? 0) + (min ?? 0) / 60;
  return hemi === 'W' || hemi === 'S' ? -value : value;
}
