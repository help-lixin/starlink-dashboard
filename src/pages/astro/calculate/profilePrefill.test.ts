import dayjs from 'dayjs';
import { describe, expect, it } from 'vitest';
import {
  formatBirth,
  millisToWall,
  wallToMillis,
} from '@/components/astro/birthTime';
import { mapProfileToChartForm } from './profilePrefill';

const doc = {
  name: '测试资料',
  birthMillis: Date.UTC(1990, 0, 1, 12, 0) - 8 * 60 * 60 * 1000,
  gmtLabel: 'UTC +8',
  place: '宜昌市',
  lonLabel: "112°E33'",
  latLabel: "27°N59'",
};

describe('birthTime 墙钟换算', () => {
  it('wallToMillis ↔ millisToWall 互为逆变换', () => {
    const wall = dayjs(new Date(1990, 0, 1, 12, 0));
    const ms = wallToMillis(wall);
    const back = millisToWall(ms);
    expect(back.format('YYYY-MM-DD HH:mm')).toBe('1990-01-01 12:00');
    expect(formatBirth(ms)).toBe('1990-01-01 12:00');
  });
});

describe('mapProfileToChartForm', () => {
  it('资料字段映射到排盘表单（姓名/生日/地点/时区/经纬度拆分）', () => {
    const mapped = mapProfileToChartForm(doc);
    expect(mapped.name).toBe('测试资料');
    expect(mapped.birth?.format('YYYY-MM-DD HH:mm')).toBe('1990-01-01 12:00');
    expect(mapped.place).toBe('宜昌市');
    expect(mapped.gmtLabel).toBe('UTC +8');
    expect(mapped.lonDeg).toBe(112);
    expect(mapped.lonHemi).toBe('E');
    expect(mapped.lonMin).toBe(33);
    expect(mapped.latDeg).toBe(27);
    expect(mapped.latHemi).toBe('N');
    expect(mapped.latMin).toBe(59);
  });

  it('时区夏令时偏移原样透传；西/南半球保留半球', () => {
    const mapped = mapProfileToChartForm({
      ...doc,
      gmtLabel: 'UTC +9',
      lonLabel: "74°W05'",
      latLabel: "40°S07'",
    });
    expect(mapped.gmtLabel).toBe('UTC +9');
    expect(mapped.lonHemi).toBe('W');
    expect(mapped.lonDeg).toBe(74);
    expect(mapped.lonMin).toBe(5);
    expect(mapped.latHemi).toBe('S');
    expect(mapped.latDeg).toBe(40);
    expect(mapped.latMin).toBe(7);
  });

  it('非法经纬度兜底 E/N 且度分留空；非法生日留空', () => {
    const mapped = mapProfileToChartForm({
      ...doc,
      lonLabel: 'bad',
      latLabel: 'bad',
      birthMillis: Number.NaN,
    });
    expect(mapped.lonDeg).toBeUndefined();
    expect(mapped.lonMin).toBeUndefined();
    expect(mapped.lonHemi).toBe('E');
    expect(mapped.latDeg).toBeUndefined();
    expect(mapped.latMin).toBeUndefined();
    expect(mapped.latHemi).toBe('N');
    expect(mapped.birth).toBeUndefined();
  });
});
