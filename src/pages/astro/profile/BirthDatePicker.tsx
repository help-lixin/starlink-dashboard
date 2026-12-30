/**
 * 出生时间双历法选择器（产品要求 2026-12：公历/农历 UI 完全一致）。
 *
 * 同一个 DatePicker 实例：输入框、占位、格式（YYYY-MM-DD HH:mm）、
 * showTime 时间输入完全一致；仅 panelRender 的面板主体按历法切换——
 * 公历 = antd 原生日历+时间面板（originPanel 原样透传）；
 * 农历 = LunarPanel 月历（初一~三十 + 闰月 + 底部时/分）。
 *
 * 历法切换 Segmented 固定在面板头部（两模式同位置），选择结果统一写回
 * 公历 Dayjs（提交 / 存储 / app 同步链路不变）。
 */
import { DatePicker, Segmented } from 'antd';
import type { Dayjs } from 'dayjs';
import React, { useState } from 'react';

import LunarPanel from './LunarPanel';

export interface BirthDatePickerProps {
  value?: Dayjs;
  onChange?: (value: Dayjs | undefined) => void;
}

const BirthDatePicker: React.FC<BirthDatePickerProps> = ({
  value,
  onChange,
}) => {
  const [open, setOpen] = useState(false);
  const [calendar, setCalendar] = useState<'solar' | 'lunar'>('solar');

  return (
    <DatePicker
      style={{ width: '100%' }}
      value={value}
      onChange={(date) => onChange?.(date ?? undefined)}
      showTime={{ format: 'HH:mm' }}
      format="YYYY-MM-DD HH:mm"
      open={open}
      onOpenChange={setOpen}
      panelRender={(originPanel) => (
        <div>
          {/* 面板头部：历法切换（公历/农历同位置，样式一致） */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'center',
              padding: '8px 8px 4px',
            }}
          >
            <Segmented
              size="small"
              value={calendar}
              onChange={(c) => setCalendar(c as 'solar' | 'lunar')}
              options={[
                { label: '公历', value: 'solar' },
                { label: '农历', value: 'lunar' },
              ]}
            />
          </div>
          {calendar === 'lunar' ? (
            <LunarPanel
              value={value}
              onChange={onChange}
              onClose={() => setOpen(false)}
            />
          ) : (
            originPanel
          )}
        </div>
      )}
    />
  );
};

export default BirthDatePicker;
