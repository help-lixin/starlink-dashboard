/**
 * 档案资料 → 排盘表单回填映射（纯函数，单测覆盖）。
 *
 * 只映射排盘表单实际字段：gender 无对应项忽略；isDst 已在档案保存时
 * 联动写入 gmtLabel（±1h），直接作为时区；house 沿用排盘页默认。
 */
import type { Dayjs } from 'dayjs';
import { millisToWall } from '@/components/astro/birthTime';
import {
  LAT_PATTERN,
  LON_PATTERN,
  parseCoordinate,
} from '@/components/astro/geo';
import type { AstroProfileDocument } from '@/services/typings';

export interface ProfileChartFormValues {
  name: string;
  birth?: Dayjs;
  place: string;
  lonDeg?: number;
  lonHemi?: 'E' | 'W';
  lonMin?: number;
  latDeg?: number;
  latHemi?: 'N' | 'S';
  latMin?: number;
  gmtLabel: string;
}

export function mapProfileToChartForm(
  doc: Pick<
    AstroProfileDocument,
    'name' | 'birthMillis' | 'gmtLabel' | 'place' | 'lonLabel' | 'latLabel'
  >,
): ProfileChartFormValues {
  const lon = parseCoordinate(doc.lonLabel, LON_PATTERN, 180);
  const lat = parseCoordinate(doc.latLabel, LAT_PATTERN, 90);
  return {
    name: doc.name,
    birth: Number.isFinite(doc.birthMillis)
      ? millisToWall(doc.birthMillis)
      : undefined,
    place: doc.place,
    lonDeg: lon?.deg,
    lonHemi: (lon?.h as 'E' | 'W' | undefined) ?? 'E',
    lonMin: lon?.min,
    latDeg: lat?.deg,
    latHemi: (lat?.h as 'N' | 'S' | undefined) ?? 'N',
    latMin: lat?.min,
    gmtLabel: doc.gmtLabel,
  };
}
