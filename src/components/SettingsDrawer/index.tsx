/**
 * 界面设置抽屉（自绘，替代 pro-components SettingDrawer）。
 *
 * 迁移原因：SettingDrawer 的悬浮触发齿轮固定贴屏幕右缘垂直居中，视觉突兀，
 * 且其开合是组件内部 state 无法受控（collapse 仅回调）。
 * 现改为：顶栏「设置」按钮（app.tsx actionsRender）调用 openSettingsDrawer()
 * 打开本抽屉；settings/onSettingChange 契约与原 SettingDrawer 一致
 * （navTheme 写回 initialState.settings → ProLayout 深色侧栏）。
 */
import type { ProSettings } from '@ant-design/pro-components';
import { Drawer, Radio, Space, Typography } from 'antd';
import React, { useEffect, useState } from 'react';

/** 顶栏按钮 → 抽屉打开 的桥接（单实例组件注册） */
let openSink: ((open: boolean) => void) | null = null;

/** 打开界面设置抽屉（供 app.tsx 顶栏按钮调用） */
export function openSettingsDrawer(): void {
  openSink?.(true);
}

interface SettingsDrawerProps {
  settings?: Partial<ProSettings>;
  onSettingChange: (settings: Partial<ProSettings>) => void;
}

const SettingsDrawer: React.FC<SettingsDrawerProps> = ({
  settings,
  onSettingChange,
}) => {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    openSink = setOpen;
    return () => {
      openSink = null;
    };
  }, []);

  return (
    <Drawer
      title="界面设置"
      width={300}
      open={open}
      onClose={() => setOpen(false)}
      getContainer={false}
      style={{ zIndex: 1000 }}
    >
      <Space direction="vertical" size={12}>
        <Typography.Text type="secondary">界面风格</Typography.Text>
        <Radio.Group
          value={settings?.navTheme === 'realDark' ? 'realDark' : 'light'}
          onChange={(e) => {
            onSettingChange({
              ...(settings ?? {}),
              navTheme: e.target.value as 'light' | 'realDark',
            });
          }}
          optionType="button"
          buttonStyle="solid"
          options={[
            { label: '亮色', value: 'light' },
            { label: '暗色', value: 'realDark' },
          ]}
        />
      </Space>
    </Drawer>
  );
};

export default SettingsDrawer;
