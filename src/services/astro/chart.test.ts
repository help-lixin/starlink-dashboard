import { describe, expect, it, vi } from 'vitest';

// chart.ts 依赖 @/utils/request（axios 实例）；本文件只测纯函数，
// mock 掉请求层避免 jsdom 下 axios/esbuild 环境问题（同 request.test.ts 模式）。
vi.mock('@/utils/request', () => ({
  ASTRO_SERVICE: '/api/astro-service',
  request: { get: vi.fn(), post: vi.fn() },
  unwrap: vi.fn(),
}));

import {
  HOUSE_SYSTEMS,
  buildChartRequestBody,
  normalizeTimezone,
} from './chart';

describe('normalizeTimezone', () => {
  it('`UTC +8` → `UTC+8`（镜像 app normalizeTimezone）', () => {
    expect(normalizeTimezone('UTC +8')).toBe('UTC+8');
    expect(normalizeTimezone('UTC 0')).toBe('UTC0');
    expect(normalizeTimezone('UTC +5:30')).toBe('UTC+5:30');
    expect(normalizeTimezone('UTC -5')).toBe('UTC-5');
  });
});

describe('buildChartRequestBody', () => {
  it('组装本命盘请求体（classic/western/showAsteroids/size 1400）', () => {
    const body = buildChartRequestBody({
      datetime: '1986-07-10T16:50:00',
      location: '流沙河镇',
      latitude: 28,
      longitude: 112.1167,
      gmtLabel: 'UTC +8',
      houseApiName: 'Placidus',
    });
    expect(body).toEqual({
      datetime: '1986-07-10T16:50:00',
      location: '流沙河镇',
      latitude: 28,
      longitude: 112.1167,
      timezone: 'UTC+8',
      theme: 'classic',
      houseSystems: ['Placidus'],
      size: 1400,
      system: 'western',
      showAsteroids: true,
    });
  });
  it('西/南半球传负值', () => {
    const body = buildChartRequestBody({
      datetime: '2000-01-01T00:00:00',
      location: 'x',
      latitude: -33.87,
      longitude: -151.21,
      gmtLabel: 'UTC +10',
      houseApiName: 'Whole Sign',
    });
    expect(body.latitude).toBe(-33.87);
    expect(body.longitude).toBe(-151.21);
    expect(body.houseSystems).toEqual(['Whole Sign']);
  });
});

describe('HOUSE_SYSTEMS', () => {
  it('九种宫位制且 apiName 逐项核对（服务端不识别静默回退）', () => {
    expect(HOUSE_SYSTEMS).toHaveLength(9);
    expect(HOUSE_SYSTEMS.map((h) => h.apiName)).toEqual([
      'Whole Sign',
      'Equal',
      'Porphyry',
      'Alcabitius',
      'Campanus',
      'Regiomontanus',
      'Placidus',
      'Koch',
      'Morinus',
    ]);
    expect(HOUSE_SYSTEMS.find((h) => h.apiName === 'Placidus')?.label).toBe(
      '普拉西德制',
    );
  });
});
