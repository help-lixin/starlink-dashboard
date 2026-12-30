/**
 * 农历日期选择（年 / 月含闰月 / 日 三个下拉）。
 *
 * 对齐 app 端 wheel_picker_sheet 的公历/农历双轨语义：
 * - 范围 1900-2100（与 app 端 _minYear/_maxYear 一致）；
 * - 闰月支持：闰月以负数月值表达（6tail lunar 库语义，与 app dart 版同作者）；
 * - 换算完成/进行中始终回调公历 Dayjs（保持既有时分；日期滚轮只改年月日，
 *   与 app 端 _emit 语义一致），表单 birth 字段仍是公历 Dayjs，
 *   提交 / 存储 / app 同步链路零改动；
 * - 依赖 lunar-typescript（6tail，MIT，与 app 端 `lunar: ^1.7.8` 同一算法）。
 */
import { Select } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import { Lunar, LunarMonth, LunarYear } from 'lunar-typescript';
import React, { useMemo } from 'react';

export interface LunarDatePickerProps {
  value?: Dayjs;
  onChange?: (value: Dayjs | undefined) => void;
}

/** 与 app 端滚轮一致的可选年份范围 */
const MIN_YEAR = 1900;
const MAX_YEAR = 2100;

const YEAR_OPTIONS = Array.from({ length: MAX_YEAR - MIN_YEAR + 1 }, (_, i) => {
  const year = MIN_YEAR + i;
  return { label: `${year}`, value: year };
});

/** 农历月选项：1-12 月升序，闰月（负值）紧跟其常规月之后（镜像历法顺序） */
function monthOptions(year: number): { label: string; value: number }[] {
  const leap = LunarYear.fromYear(year).getLeapMonth();
  const out: { label: string; value: number }[] = [];
  for (let month = 1; month <= 12; month += 1) {
    out.push({ label: `${month}月`, value: month });
    if (leap === month) {
      out.push({ label: `闰${month}月`, value: -month });
    }
  }
  return out;
}

export const LunarDatePicker: React.FC<LunarDatePickerProps> = ({
  value,
  onChange,
}) => {
  // 展示态（农历年月日）。value 缺省时回退当天（镜像 app 滚轮初始定位）。
  const lunar = useMemo(() => {
    const solar = (value ?? dayjs()).toDate();
    return Lunar.fromDate(solar);
  }, [value]);

  const months = useMemo(() => monthOptions(lunar.getYear()), [lunar]);

  const days = useMemo(() => {
    const count =
      LunarMonth.fromYm(lunar.getYear(), lunar.getMonth())?.getDayCount() ?? 30;
    return Array.from({ length: count }, (_, i) => {
      const day = i + 1;
      return { label: `${day}日`, value: day };
    });
  }, [lunar]);

  /** 用户改任一下拉：以当前展示的农历三值换算公历（时分沿用现值），立即回调 */
  const emit = (year: number, month: number, day: number) => {
    // 农历月/日在该年可能非法（如 1月30 → 平月无 30 日），收敛到当月最后一天
    const monthMeta = LunarMonth.fromYm(year, month);
    const daysInMonth = monthMeta?.getDayCount() ?? 30;
    const safeDay = Math.min(Math.max(day, 1), daysInMonth);
    const solar = Lunar.fromYmdHms(
      year,
      month,
      safeDay,
      value?.hour() ?? 0,
      value?.minute() ?? 0,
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
  };

  /** 年份切换：闰月在新年不存在 → 降级同号常规月；常规月恒存在直接保留 */
  const handleYearChange = (year: number) => {
    const current = lunar.getMonth();
    const kept = monthOptions(year).find((m) => m.value === current);
    emit(
      year,
      kept ? kept.value : current < 0 ? -current : current,
      lunar.getDay(),
    );
  };

  const width = {
    year: 96,
    month: 112,
    day: 96,
  };

  return (
    <span style={{ display: 'inline-flex', gap: 8 }}>
      <Select
        style={{ width: width.year }}
        value={lunar.getYear()}
        options={YEAR_OPTIONS}
        showSearch
        optionFilterProp="label"
        onChange={handleYearChange}
      />
      <Select
        style={{ width: width.month }}
        value={lunar.getMonth()}
        options={months}
        showSearch
        optionFilterProp="label"
        onChange={(month: number) => emit(lunar.getYear(), month, 1)}
      />
      <Select
        style={{ width: width.day }}
        value={lunar.getDay()}
        options={days}
        showSearch
        optionFilterProp="label"
        onChange={(day: number) => emit(lunar.getYear(), lunar.getMonth(), day)}
      />
    </span>
  );
};

export default LunarDatePicker;
