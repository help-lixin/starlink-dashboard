/**
 * 时区目录与标签（镜像 app 端 GmtOffsetCatalog；档案管理 / 排盘管理共用）。
 */

/** 全部真实世界标准偏移（分钟），−12:00 → +14:00 升序 */
export const GMT_OFFSET_MINUTES: number[] = [
  -720, -660, -600, -570, -540, -480, -420, -360, -300, -240, -210, -180, -120,
  -60, 0, 60, 120, 180, 210, 240, 300, 330, 345, 360, 390, 420, 480, 525, 540,
  570, 600, 630, 660, 720, 765, 780, 840,
];

/** 默认偏移：与 app 新建资料默认标签 `UTC +8` 一致 */
export const DEFAULT_GMT_MINUTES = 480;

/** `480` → `UTC +8`；`0` → `UTC 0`；`330` → `UTC +5:30` */
export function formatGmtLabel(minutes: number): string {
  if (minutes === 0) return 'UTC 0';
  const sign = minutes < 0 ? '-' : '+';
  const magnitude = Math.abs(minutes);
  const hours = Math.floor(magnitude / 60);
  const mins = magnitude % 60;
  if (mins === 0) return `UTC ${sign}${hours}`;
  return `UTC ${sign}${hours}:${String(mins).padStart(2, '0')}`;
}

/** 解析 `UTC +8` / `UTC -5` / `UTC 0` / `UTC +5:30`；无法解析返回 null */
export function parseGmtLabel(text: string): number | null {
  const match = /^UTC ?([+-]?\d{1,2})(?::(\d{2}))?$/.exec(text.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const mins = match[2] ? Number(match[2]) : 0;
  const sign = hours < 0 || text.trim().includes('-') ? -1 : 1;
  return sign * (Math.abs(hours) * 60 + mins);
}

/** 加偏移并钳制在目录范围内（夏令时 ±1h 用，镜像 app shift） */
export function shiftGmt(minutes: number, delta: number): number {
  const shifted = minutes + delta;
  if (shifted < GMT_OFFSET_MINUTES[0]) return GMT_OFFSET_MINUTES[0];
  const last = GMT_OFFSET_MINUTES[GMT_OFFSET_MINUTES.length - 1];
  if (shifted > last) return last;
  return shifted;
}

/** 下拉选项（label = value，与旧版一致） */
export const GMT_OPTIONS = GMT_OFFSET_MINUTES.map((m) => {
  const label = formatGmtLabel(m);
  return { label, value: label };
});

/** 经/纬半球下拉选项（度+半球+分三列控件的半球列） */
export const HEMI_LON_OPTIONS = [
  { label: 'E', value: 'E' },
  { label: 'W', value: 'W' },
];
export const HEMI_LAT_OPTIONS = [
  { label: 'N', value: 'N' },
  { label: 'S', value: 'S' },
];
