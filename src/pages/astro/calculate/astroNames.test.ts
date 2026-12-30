import { describe, expect, it } from 'vitest';

import {
  aspectColor,
  aspectSymbol,
  bodyGlyph,
  formatOrb,
  houseNumber,
  joyLabel,
  orientationLabel,
  parseDmsPosition,
  parseIntList,
  sectLabel,
  signGlyph,
  solarPhaseLabel,
  speedLabel,
} from './astroNames';

describe('parseDmsPosition', () => {
  it("解析标准黄经（17°49' Cancer）", () => {
    expect(parseDmsPosition("17°49' Cancer")).toEqual({
      degree: 17,
      minute: 49,
      sign: 'Cancer',
      retrograde: false,
    });
  });
  it("解析逆行标记（6°25' Leo R）", () => {
    const parsed = parseDmsPosition("6°25' Leo R");
    expect(parsed?.retrograde).toBe(true);
    expect(parsed?.sign).toBe('Leo');
  });
  it('未知星座返回 null', () => {
    expect(parseDmsPosition("17°49' Foo")).toBeNull();
  });
  it('格式不符返回 null', () => {
    expect(parseDmsPosition('17 Cancer')).toBeNull();
    expect(parseDmsPosition('')).toBeNull();
  });
});

describe('formatOrb', () => {
  it('度数取整、分四舍五入两位补零', () => {
    expect(formatOrb('5.06°')).toBe('5°04′');
    expect(formatOrb('0.17°')).toBe('0°10′');
    expect(formatOrb('2.26')).toBe('2°16′');
  });
  it('分进位 60（5.999 → 6°00′）', () => {
    expect(formatOrb('5.999')).toBe('6°00′');
  });
  it('非数字原样返回', () => {
    expect(formatOrb('abc')).toBe('abc');
  });
});

describe('标签映射', () => {
  it('速度', () => {
    expect(speedLabel('slow')).toBe('慢');
    expect(speedLabel('average')).toBe('平均');
    expect(speedLabel('fast')).toBe('快');
    expect(speedLabel('retrograde')).toBe('逆行');
    expect(speedLabel('stationary')).toBe('停');
    expect(speedLabel('—')).toBe('-');
  });
  it('昼夜', () => {
    expect(sectLabel('inSect')).toBe('得时');
    expect(sectLabel('outOfSect')).toBe('失时');
    expect(sectLabel('neutral')).toBe('-');
  });
  it('方向', () => {
    expect(orientationLabel('oriental')).toBe('东出');
    expect(orientationLabel('occidental')).toBe('西入');
    expect(orientationLabel('—')).toBe('-');
  });
  it('日光下', () => {
    expect(solarPhaseLabel('cazimi')).toBe('日核');
    expect(solarPhaseLabel('combust')).toBe('焦伤');
    expect(solarPhaseLabel('underBeams')).toBe('日光下');
    expect(solarPhaseLabel('—')).toBe('-');
  });
  it('喜乐', () => {
    expect(joyLabel('joy')).toBe('喜乐');
    expect(joyLabel('—')).toBe('-');
  });
});

describe('符号映射', () => {
  it('星体（含 +/- 清洗）', () => {
    expect(bodyGlyph('Sun')).toBe('☉');
    expect(bodyGlyph('Mercury')).toBe('☿');
    expect(bodyGlyph('Venus+')).toBe('♀');
    expect(bodyGlyph('Mars-')).toBe('♂');
    expect(bodyGlyph('Unknown')).toBeNull();
  });
  it('星座', () => {
    expect(signGlyph('Cancer')).toBe('♋');
    expect(signGlyph('Sagittarius')).toBe('♐');
    expect(signGlyph('Foo')).toBeNull();
  });
  it('相位符号与颜色', () => {
    expect(aspectSymbol('Conjunction')).toBe('☌');
    expect(aspectSymbol('Opposition')).toBe('☍');
    expect(aspectSymbol('Trine')).toBe('△');
    expect(aspectSymbol('Square')).toBe('□');
    expect(aspectSymbol('Sextile')).toBe('⚹');
    expect(aspectColor('Conjunction')).toBe('#f57c00');
    expect(aspectColor('Trine')).toBe('#2e7d32');
    expect(aspectColor('Square')).toBe('#d32f2f');
    expect(aspectColor('Opposition')).toBe('#d32f2f');
    expect(aspectColor('Sextile')).toBe('#1e88e5');
    expect(aspectColor('UnknownAspect')).toBe('#9e9e9e');
  });
});

describe('杂项', () => {
  it('houseNumber（House 3 / 纯数字 / 无数字）', () => {
    expect(houseNumber('House 3')).toBe(3);
    expect(houseNumber('9')).toBe(9);
    expect(houseNumber('—')).toBe(0);
  });
  it('parseIntList（9 / 7, 10 / —）', () => {
    expect(parseIntList('9')).toEqual([9]);
    expect(parseIntList('7, 10')).toEqual([7, 10]);
    expect(parseIntList('—')).toEqual([]);
  });
});
