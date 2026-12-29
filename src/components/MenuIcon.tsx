/**
 * 菜单图标：后端 menuTree.icon 存的是图标名（旧版为 element-plus 组件名，
 * '#' 或空表示无图标）。映射到 @ant-design/icons，未知名称优雅降级为无图标。
 */

import {
  ApartmentOutlined,
  ApiOutlined,
  AppstoreOutlined,
  BarChartOutlined,
  BellOutlined,
  CloudOutlined,
  ControlOutlined,
  DashboardOutlined,
  DatabaseOutlined,
  DesktopOutlined,
  FileTextOutlined,
  FormOutlined,
  HomeOutlined,
  LinkOutlined,
  LockOutlined,
  MenuOutlined,
  MonitorOutlined,
  ProfileOutlined,
  SafetyCertificateOutlined,
  SettingOutlined,
  TeamOutlined,
  ToolOutlined,
  UserOutlined,
} from '@ant-design/icons';
import type { ReactNode } from 'react';

const ICONS: Record<string, ReactNode> = {
  home: <HomeOutlined />, // element-plus 名：Home
  house: <HomeOutlined />, // element-plus 名：House（后端 menuTree 实际使用）
  user: <UserOutlined />,
  users: <TeamOutlined />,
  team: <TeamOutlined />,
  peoples: <TeamOutlined />, // element-plus 名：Peoples（后端角色管理实际使用）
  menu: <MenuOutlined />,
  menus: <MenuOutlined />,
  'tree-table': <ApartmentOutlined />, // element-plus 名：TreeTable（后端菜单管理实际使用）
  setting: <SettingOutlined />,
  settings: <SettingOutlined />,
  system: <ControlOutlined />,
  role: <SafetyCertificateOutlined />,
  roles: <SafetyCertificateOutlined />,
  lock: <LockOutlined />,
  monitor: <MonitorOutlined />,
  dashboard: <DashboardOutlined />,
  database: <DatabaseOutlined />,
  db: <DatabaseOutlined />,
  api: <ApiOutlined />,
  plugin: <ApiOutlined />,
  plugins: <ApiOutlined />,
  app: <AppstoreOutlined />,
  appstore: <AppstoreOutlined />,
  tool: <ToolOutlined />,
  tools: <ToolOutlined />,
  form: <FormOutlined />,
  profile: <ProfileOutlined />,
  file: <FileTextOutlined />,
  chart: <BarChartOutlined />,
  desktop: <DesktopOutlined />,
  cloud: <CloudOutlined />,
  link: <LinkOutlined />,
  bell: <BellOutlined />,
};

/** 后端 icon 名 → antd 图标节点；'#'、空、未知 → undefined（无图标） */
export function renderIcon(name?: string): ReactNode {
  if (!name || name === '#') return undefined;
  return ICONS[name.toLowerCase()];
}
