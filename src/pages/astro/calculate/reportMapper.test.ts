import { describe, expect, it } from 'vitest';

import type { ChartReport } from '@/services/astro/chart';

import {
  FIRDARIA_GROUPS,
  FIRDARIA_ROWS,
  mapChartReport,
  PROFECTION_GROUPS,
  PROFECTION_PER_COLUMN,
} from './reportMapper';

/** 与服务端实际形状一致的代表性样例（真实报告裁剪） */
const REPORT: ChartReport = {
  feature: {
    headers: ['特征'],
    rows: [['☉ (本垣+三分) 与 ☽ (本垣+三分)互容'], ['☉ 被 ♃ 接纳(曜升)']],
  },
  dignities: {
    sect: 'day',
    headers: [],
    rows: [
      [
        'Sun',
        "17°49' Cancer",
        '8',
        '9',
        '5',
        'Moon',
        'Jupiter',
        'Venus / Mars / Moon',
        'Mercury',
        'Mercury',
        'Saturn',
        'Mars',
        '0 P',
        'slow',
        'neutral',
        '—',
        '—',
        '—',
      ],
      [
        'Mercury',
        "6°25' Leo R",
        '8',
        '7, 10',
        '10',
        'Sun',
        '—',
        'Sun / Jupiter / Saturn',
        'Venus',
        'Saturn',
        'Saturn-',
        '—',
        '0 P',
        'retrograde',
        'inSect',
        'occidental',
        'cazimi',
        'joy',
      ],
    ],
  },
  houses: {
    houseSystem: 'Placidus',
    rows: [
      ['House 1', "11°37' Sagittarius", 'Jupiter', '—', 'Jupiter'],
      ['House 2', "12°52' Capricorn", 'Saturn', 'Mars', 'Mars'],
    ],
  },
  firdaria: {
    sect: 'day',
    periods: [
      {
        planet: 'Sun',
        startDate: '1986-07-10',
        endDate: '1996-07-10',
        startAge: 0,
        endAge: 10,
        subPeriods: [
          // 首个子限与大限同星，摊平时跳过
          { planet: 'Sun', startDate: '1986-07-10', startAge: 0 },
          { planet: 'Venus', startDate: '1987-12-14', startAge: 1.43 },
          { planet: 'Mercury', startDate: '1989-05-19', startAge: 2.86 },
        ],
      },
      {
        planet: 'Venus',
        startDate: '2061-07-10',
        startAge: 101, // 超龄大限整段丢弃
        subPeriods: [],
      },
    ],
  },
  profection: {
    rows: [
      ['1986', 1, 'Jupiter'],
      ['1987', 2, 'Saturn'],
    ],
  },
  arabicParts: {
    rows: [
      ['福点', 17, 'Capricorn', 30, 2],
      ['精神点', 5, 'Scorpio', 43, 11],
    ],
  },
  fixedStars: {
    rows: [['轩辕十四 Regulus', "29°38' Leo", '9', 'Mercury 0°36′、ASC 1°49′']],
  },
  aspects: {
    headers: [],
    rows: [
      ['Sun', 'Opposition', 'Mars', '0.17°', 'S'],
      ['Sun', 'Trine', 'Jupiter', '5.03°', 'S'],
      ['Moon', 'Conjunction', 'Venus', '4.80°', 'A'],
      ['Sun', 'Sextile', 'Ceres', '3.57°', 'A'], // Ceres 不在标签名单 → 过滤
      ['Mars', 'Opposition', 'Sun', '0.17°', 'S'], // 与首行同对（镜像）→ 去重合并
      // 福点（2026-12 相位裁决）：报告行用引擎层命名，前端归一为 Fortune
      ['Part of Fortune', 'Sextile', 'Moon', '2.10°', 'A'],
    ],
  },
};

describe('mapChartReport', () => {
  const data = mapChartReport(REPORT);

  it('特征：句子原样透传', () => {
    expect(data.features).toHaveLength(2);
    expect(data.features[0]).toContain('互容');
  });

  it('黄道：黄经/落宫/守护宫/曜升宫解析', () => {
    expect(data.zodiac).toHaveLength(2);
    const sun = data.zodiac[0];
    expect(sun.glyph).toBe('☉');
    expect(sun.position).toEqual({
      degree: 17,
      minute: 49,
      sign: 'Cancer',
      retrograde: false,
    });
    expect(sun.house).toBe(8);
    expect(sun.ruledHouses).toEqual([9]);
    expect(sun.exaltationHouses).toEqual([5]);
    expect(sun.domicile[0]?.glyph).toBe('☽');
    expect(sun.exaltation[0]?.glyph).toBe('♃');
    expect(sun.triplicity.map((m) => m.glyph)).toEqual(['♀', '♂', '☽']);
    expect(sun.score).toBe('0 P');
  });

  it('黄道：陷列减号后缀 / 附属状态中文透传由渲染层完成', () => {
    const mercury = data.zodiac[1];
    expect(mercury.detriment[0]).toEqual({
      glyph: '♄',
      plus: false,
      minus: true,
    });
    expect(mercury.detrimentSuffix).toBe('-');
    expect(mercury.fall).toEqual([]);
    expect(mercury.position.retrograde).toBe(true);
  });

  it('宫位：House N → 序号，本垣/曜升/宫神星符号', () => {
    expect(data.houses).toHaveLength(2);
    expect(data.houses[0]?.house).toBe(1);
    expect(data.houses[0]?.domicile[0]?.glyph).toBe('♃');
    expect(data.houses[1]?.exaltation[0]?.glyph).toBe('♂');
    expect(data.houses[1]?.almuten[0]?.glyph).toBe('♂');
  });

  it('法达：大限格 + 跳过首个子限 + 超龄丢弃 + 18×4 网格', () => {
    expect(data.firdaria).toHaveLength(FIRDARIA_ROWS);
    expect(data.firdaria[0]).toHaveLength(FIRDARIA_GROUPS);
    const flat = data.firdaria.flat();
    // Sun 大限格 + 两个有效子限格（首个同星子限跳过、超龄大限丢弃）
    const filled = flat.filter((c) => c.major || c.minor || c.date);
    expect(filled).toHaveLength(3);
    expect(filled[0]).toEqual({
      major: { glyph: '☉', plus: false, minus: false },
      minor: null,
      date: '1986-07-10',
    });
    expect(filled[1]?.minor?.glyph).toBe('♀'); // Venus 子限
    expect(filled[2]?.minor?.glyph).toBe('☿'); // Mercury 子限
  });

  it('小限：年/宫/主星透传', () => {
    expect(data.profection).toHaveLength(2);
    expect(data.profection[0]).toEqual({
      year: 1986,
      house: 1,
      ruler: { glyph: '♃', plus: false, minus: false },
    });
  });

  it('阿拉伯点/恒星：黄经与合相原文透传', () => {
    expect(data.arabicLots[0]).toMatchObject({
      name: '福点',
      degree: 17,
      sign: 'Capricorn',
      minute: 30,
      house: 2,
    });
    expect(data.fixedStars).toHaveLength(1);
    expect(data.fixedStars[0]?.conjunctRaw).toContain('ASC 1°49′');
    expect(data.fixedStars[0]?.position.sign).toBe('Leo');
  });

  it('相位：名单按既定排序过滤（小行星/虚点剔除）、下三角去重镜像对、A/S 透传', () => {
    // 名单 = ASPECT_LABEL_ORDER ∩ 报告出现者：Sun/Moon/Venus/Mars/Jupiter + Fortune
    // （Ceres 不在名单被剔除；Part of Fortune 归一为 Fortune 后命中名单）
    expect(data.aspects.labels).toEqual([
      'Sun',
      'Moon',
      'Venus',
      'Mars',
      'Jupiter',
      'Fortune',
    ]);
    // 镜像对 (Mars, Sun) 与 (Sun, Mars) 合并为一格：row=火(3), column=日(0)
    const sunMars = data.aspects.cells.find(
      (c) => c.row === 3 && c.column === 0,
    );
    expect(sunMars).toMatchObject({
      aspect: 'Opposition',
      symbol: '☍',
      orb: '0°10′',
      color: '#d32f2f',
      applying: 'S',
    });
    // Ceres 行被过滤
    expect(data.aspects.cells.every((c) => c.row >= c.column)).toBe(true);
    // 月金合：row=金(2), column=月(1)
    expect(data.aspects.cells.some((c) => c.row === 2 && c.column === 1)).toBe(
      true,
    );
    // 福点六合月亮：Part of Fortune 归一 Fortune(idx 5) × Moon(idx 1) → row=5, column=1
    const fortuneMoon = data.aspects.cells.find(
      (c) => c.row === 5 && c.column === 1,
    );
    expect(fortuneMoon).toMatchObject({
      aspect: 'Sextile',
      symbol: '⚹',
      orb: '2°06′',
      applying: 'A',
    });
  });

  it('相位标签全部具备 SVG 字形资产（杜绝英文/中文文本回退；福点=fortune 字形）', async () => {
    const { glyphPathForLabel } = await import('./glyphAssets');
    expect(data.aspects.labels).toContain('Fortune');
    for (const label of data.aspects.labels) {
      expect(glyphPathForLabel(label), `label ${label} 缺字形`).toBeTruthy();
    }
  });
});

describe('小限分组常量', () => {
  it('17 行 × 6 组（与 app 端一致）', () => {
    expect(PROFECTION_PER_COLUMN).toBe(17);
    expect(PROFECTION_GROUPS).toBe(6);
  });
});
