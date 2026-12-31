/**
 * 出生墙钟换算（档案管理 / 排盘管理共用）。
 *
 * 存储语义（与 app 端一致）：`birthMillis` 是出生墙钟按 UTC+8 解释的 epoch；
 * 展示/回填时把 +8 墙钟分量映射为浏览器本地 Dayjs，提交时做逆变换。
 */
import dayjs, { type Dayjs } from 'dayjs';

const TZ_SHIFT_MS = 8 * 60 * 60 * 1000;

/** 表单墙钟（用户所见的 +8 墙钟）→ epoch 毫秒 */
export function wallToMillis(value: Dayjs): number {
  return (
    Date.UTC(
      value.year(),
      value.month(),
      value.date(),
      value.hour(),
      value.minute(),
    ) - TZ_SHIFT_MS
  );
}

/** epoch 毫秒 → 表单墙钟 dayjs（+8 墙钟分量映射到浏览器本地墙钟） */
export function millisToWall(ms: number): Dayjs {
  const wall = new Date(ms + TZ_SHIFT_MS);
  return dayjs(
    new Date(
      wall.getUTCFullYear(),
      wall.getUTCMonth(),
      wall.getUTCDate(),
      wall.getUTCHours(),
      wall.getUTCMinutes(),
    ),
  );
}

/** 列表展示：`1990-01-01 12:00`（+8 墙钟） */
export function formatBirth(ms: number): string {
  const wall = new Date(ms + TZ_SHIFT_MS);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${wall.getUTCFullYear()}-${pad(wall.getUTCMonth() + 1)}-${pad(
    wall.getUTCDate(),
  )} ${pad(wall.getUTCHours())}:${pad(wall.getUTCMinutes())}`;
}
