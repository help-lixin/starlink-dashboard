/**
 * 农历月历面板（与 antd 公历日期时间面板同形态：日历区 + 时间列 + 底部按钮）。
 *
 * 由 BirthDatePicker 经 panelRender 挂载（两种历法共用同一个 DatePicker，
 * 输入框 / 弹层 / 时间输入完全一致，仅面板主体不同）。
 *
 * - 网格固定 42 格（周日起），跨月邻日灰显可点（与 antd 公历面板一致）；
 *   每格按连续公历日反推农历（6tail lunar，与 app 端 dart 版同作者）；
 * - 闰月支持：月值负数表示闰月，导航直接出现「闰X月」，范围 1900-2100；
 * - 选日：换算公历写回（时分沿用当前值，与 app「日期滚轮只改年月日」一致）；
 * - 时间输入（2026-12 与公历对齐）：右侧时间列 = antd 原生时间面板同款——
 *   顶部大号 `HH:mm` + 时/分双列纯数字（选中浅蓝高亮、点击即生效、
 *   滚动自动定位），底部「此刻 / 确定」；
 * - 格子带 data-birth-day="农历y-m-d"、时间项带 data-lunar-hour/minute
 *   （E2E 定位用）。
 */
import { LeftOutlined, RightOutlined } from '@ant-design/icons';
import { Button, Select } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { Lunar, LunarYear } from 'lunar-typescript';
import React, { useEffect, useMemo, useRef, useState } from 'react';

export interface LunarPanelProps {
  value?: Dayjs;
  onChange?: (value: Dayjs) => void;
  /** 面板底部「确定」 */
  onClose: () => void;
}

/** 与 app 端滚轮一致的可选年份范围 */
const MIN_YEAR = 1900;
const MAX_YEAR = 2100;

const YEAR_OPTIONS = Array.from({ length: MAX_YEAR - MIN_YEAR + 1 }, (_, i) => {
  const year = MIN_YEAR + i;
  return { label: `${year}`, value: year };
});

/** 农历年全部月份（升序），闰月（负值）紧跟其常规月之后（镜像历法顺序） */
function monthsOfYear(year: number): number[] {
  const leap = LunarYear.fromYear(year).getLeapMonth();
  const out: number[] = [];
  for (let month = 1; month <= 12; month += 1) {
    out.push(month);
    if (leap === month) {
      out.push(-month);
    }
  }
  return out;
}

/** 月导航 ±1：跨年时接上一年末月 / 下一年首月（闰月边界由月序列处理） */
function shiftMonth(
  year: number,
  month: number,
  delta: 1 | -1,
): { year: number; month: number } {
  const months = monthsOfYear(year);
  const idx = months.indexOf(month);
  if (idx < 0) return { year, month: months[0] ?? 1 };
  const next = idx + delta;
  if (next < 0) {
    const prevMonths = monthsOfYear(year - 1);
    return { year: year - 1, month: prevMonths[prevMonths.length - 1] ?? 12 };
  }
  if (next >= months.length) {
    return { year: year + 1, month: monthsOfYear(year + 1)[0] ?? 1 };
  }
  return { year, month: months[next] ?? 1 };
}

interface Cell {
  date: Dayjs;
  y: number;
  m: number;
  d: number;
  text: string;
  inMonth: boolean;
}

const WEEK_LABELS = ['日', '一', '二', '三', '四', '五', '六'];

const pad2 = (n: number) => String(n).padStart(2, '0');

/** 时间列单元高（antd 原生口径 28px；可视 8 行 = 224px） */
const TIME_CELL_H = 28;
const TIME_COL_VISIBLE = 224;

/** 时间列（时/分双列纯数字，选中浅蓝高亮、点击即生效、滚动定位） */
function TimeColumn({
  values,
  current,
  onSelect,
  testId,
}: {
  values: number[];
  current: number;
  onSelect: (v: number) => void;
  testId: 'hour' | 'minute';
}) {
  const colRef = useRef<HTMLDivElement>(null);
  // 滚动定位到当前值（列顶对齐第 3 行，近似 antd）
  useEffect(() => {
    const el = colRef.current;
    if (!el) return;
    el.scrollTop = Math.max(
      0,
      current * TIME_CELL_H - (TIME_COL_VISIBLE - TIME_CELL_H) / 2,
    );
  }, [current]);
  return (
    <div
      ref={colRef}
      data-lunar-time={testId}
      style={{
        width: 62,
        height: TIME_COL_VISIBLE,
        overflowY: 'auto',
        borderRight: '1px solid #f0f0f0',
        scrollbarWidth: 'thin',
      }}
    >
      {values.map((v) => {
        const selected = v === current;
        return (
          <div
            key={v}
            data-lunar-hour={testId === 'hour' ? v : undefined}
            data-lunar-minute={testId === 'minute' ? v : undefined}
            onClick={() => onSelect(v)}
            style={{
              height: TIME_CELL_H,
              lineHeight: `${TIME_CELL_H}px`,
              textAlign: 'center',
              fontSize: 14,
              cursor: 'pointer',
              background: selected ? '#e6f4ff' : undefined,
              color: selected ? 'rgba(0,0,0,0.88)' : 'rgba(0,0,0,0.88)',
              fontWeight: selected ? 600 : undefined,
            }}
            onMouseEnter={(e) => {
              if (!selected) e.currentTarget.style.background = '#f5f5f5';
            }}
            onMouseLeave={(e) => {
              if (!selected) e.currentTarget.style.background = '';
            }}
          >
            {pad2(v)}
          </div>
        );
      })}
    </div>
  );
}

const LunarPanel: React.FC<LunarPanelProps> = ({
  value,
  onChange,
  onClose,
}) => {
  // 视图（浏览中的农历年月）：面板挂载时以 value（空则今天）的农历定位；
  // 之后由面板内导航管理，选邻月格时手动跟随。
  const [view, setView] = useState<{ year: number; month: number }>(() => {
    const lunar = Lunar.fromDate((value ?? dayjs()).toDate());
    return { year: lunar.getYear(), month: lunar.getMonth() };
  });

  // 当月 42 格：从当月 1 日所在周的周日开始，逐公历日反推农历
  const cells = useMemo<Cell[]>(() => {
    const firstSolar = Lunar.fromYmdHms(
      view.year,
      view.month,
      1,
      0,
      0,
      0,
    ).getSolar();
    const firstDate = dayjs(
      new Date(
        firstSolar.getYear(),
        firstSolar.getMonth() - 1,
        firstSolar.getDay(),
      ),
    );
    const start = firstDate.subtract(firstDate.day(), 'day');
    const out: Cell[] = [];
    for (let i = 0; i < 42; i += 1) {
      const date = start.add(i, 'day');
      const lunar = Lunar.fromDate(date.toDate());
      out.push({
        date,
        y: lunar.getYear(),
        m: lunar.getMonth(),
        d: lunar.getDay(),
        text: lunar.getDayInChinese(),
        inMonth:
          lunar.getYear() === view.year && lunar.getMonth() === view.month,
      });
    }
    return out;
  }, [view]);

  const selected = useMemo(
    () => (value ? Lunar.fromDate(value.toDate()) : null),
    [value],
  );
  const todayKey = dayjs().format('YYYY-MM-DD');

  const monthOptions = useMemo(
    () =>
      monthsOfYear(view.year).map((m) => ({
        label: m < 0 ? `闰${-m}月` : `${m}月`,
        value: m,
      })),
    [view.year],
  );

  /** 选日：换算公历（时分沿用当前值），随后视图跟随所选月 */
  const pick = (cell: Cell) => {
    const keep = value ?? dayjs().startOf('day');
    const solar = Lunar.fromYmdHms(
      cell.y,
      cell.m,
      cell.d,
      keep.hour(),
      keep.minute(),
      0,
    ).getSolar();
    onChange?.(
      dayjs(
        new Date(
          solar.getYear(),
          solar.getMonth() - 1,
          solar.getDay(),
          solar.getHour(),
          solar.getMinute(),
        ),
      ),
    );
    setView({ year: cell.y, month: cell.m });
  };

  /** 改时/分：公历日期保持，仅改时分（value 空则今天 00:00 兜底） */
  const setTime = (hour: number, minute: number) => {
    const base = (value ?? dayjs().startOf('day')).hour(hour).minute(minute);
    onChange?.(base.second(0).millisecond(0));
  };

  const hour = value?.hour() ?? 0;
  const minute = value?.minute() ?? 0;

  return (
    <div
      className="birth-lunar-panel"
      style={{
        display: 'flex',
        position: 'relative',
        paddingBottom: 42,
        userSelect: 'none',
      }}
    >
      {/* 左：农历月历（年月导航 + 星期网格 + 日格） */}
      <div style={{ width: 288, padding: '4px 12px 0' }}>
        {/* 年月导航 */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            padding: '4px 0 8px',
          }}
        >
          <Button
            type="text"
            size="small"
            icon={<LeftOutlined />}
            aria-label="上一月"
            onClick={() => setView((v) => shiftMonth(v.year, v.month, -1))}
          />
          <Select
            variant="borderless"
            size="small"
            style={{ width: 88, flex: 'none' }}
            value={view.year}
            options={YEAR_OPTIONS}
            showSearch
            optionFilterProp="label"
            onChange={(year: number) =>
              // 切年：闰月在新年不存在 → 降级同号常规月；常规月直接保留
              setView((v) => {
                const kept = monthsOfYear(year).find((m) => m === v.month);
                return {
                  year,
                  month: kept ? kept : v.month < 0 ? -v.month : v.month,
                };
              })
            }
          />
          <Select
            variant="borderless"
            size="small"
            style={{ width: 92, flex: 'none' }}
            value={view.month}
            options={monthOptions}
            showSearch
            optionFilterProp="label"
            onChange={(month: number) => setView((v) => ({ ...v, month }))}
          />
          <Button
            type="text"
            size="small"
            icon={<RightOutlined />}
            aria-label="下一月"
            onClick={() => setView((v) => shiftMonth(v.year, v.month, 1))}
          />
        </div>
        {/* 星期头 */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)' }}>
          {WEEK_LABELS.map((w) => (
            <div
              key={w}
              style={{
                textAlign: 'center',
                fontSize: 12,
                color: 'rgba(0,0,0,0.45)',
                lineHeight: '24px',
              }}
            >
              {w}
            </div>
          ))}
        </div>
        {/* 日网格（42 格，邻月灰显可点） */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(7, 1fr)',
            rowGap: 2,
          }}
        >
          {cells.map((cell) => {
            const isSelected =
              selected !== null &&
              selected.getYear() === cell.y &&
              selected.getMonth() === cell.m &&
              selected.getDay() === cell.d;
            const isToday = cell.date.format('YYYY-MM-DD') === todayKey;
            return (
              <div
                key={cell.date.format('YYYY-MM-DD')}
                data-birth-day={`${cell.y}-${cell.m}-${cell.d}`}
                onClick={() => pick(cell)}
                style={{
                  textAlign: 'center',
                  fontSize: 13,
                  lineHeight: '30px',
                  height: 30,
                  margin: '0 auto',
                  width: 30,
                  borderRadius: 6,
                  cursor: 'pointer',
                  color: cell.inMonth ? 'rgba(0,0,0,0.88)' : 'rgba(0,0,0,0.25)',
                  background: isSelected
                    ? '#1677ff'
                    : isToday
                      ? 'rgba(22,119,255,0.08)'
                      : undefined,
                  ...(isSelected ? { color: '#fff' } : {}),
                  fontWeight: isSelected ? 600 : undefined,
                }}
              >
                {cell.text}
              </div>
            );
          })}
        </div>
      </div>
      {/* 右：时间列（antd 原生时间面板同款：顶部 HH:mm + 时/分双列） */}
      <div style={{ width: 132, paddingTop: 4 }}>
        <div
          style={{
            height: 40,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 16,
            fontWeight: 600,
            color: value ? 'rgba(0,0,0,0.88)' : 'rgba(0,0,0,0.25)',
          }}
          data-lunar-time-label="1"
        >
          {value ? `${pad2(hour)}:${pad2(minute)}` : '--:--'}
        </div>
        <div style={{ display: 'flex' }}>
          <TimeColumn
            values={Array.from({ length: 24 }, (_, i) => i)}
            current={hour}
            onSelect={(h) => setTime(h, minute)}
            testId="hour"
          />
          <div style={{ width: 8 }} />
          <TimeColumn
            values={Array.from({ length: 60 }, (_, i) => i)}
            current={minute}
            onSelect={(m) => setTime(hour, m)}
            testId="minute"
          />
        </div>
      </div>
      {/* 底部：此刻 / 确定（横跨整宽，同公历布局） */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '5px 12px',
          borderTop: '1px solid #f0f0f0',
          background: '#fff',
        }}
      >
        <Button size="small" type="text" onClick={() => onChange?.(dayjs())}>
          此刻
        </Button>
        <Button size="small" type="primary" onClick={onClose}>
          确定
        </Button>
      </div>
    </div>
  );
};

export default LunarPanel;
