/**
 * 档案管理（资料列表，astro-service）— 树形表格（对齐菜单管理）。
 *
 * 与 app 端「资料列表」共库共语义（t_profile_folder / t_profile_document，
 * tenant_id = 当前登录人）：本页增删改直接落库，app 端经既有云同步
 * （启动 / 手动 / 本地变更防抖）自动采纳 —— 干净行服务端权威（updated_at）、
 * 删除走墓碑 delete-wins。
 *
 * 树形结构（对齐菜单管理的呈现）：
 * - 根目录行 = 纯前端合成（仅当存在 folderId 为空的散落资料时出现，不落库）；
 * - 资料夹行 = 活文件夹，子行 = 夹下资料；资料行永远是叶子（不挂 children 键，
 *   rc-table 对无键行渲染缩进占位符而非展开图标）；
 * - expandable 受控展开，默认收起，工具栏「展开/折叠」一键切换；
 * - 行内操作行内化（原「资料夹管理」弹窗移除）：夹行=修改(重命名)/新增资料/
 *   删除(级联警示)；资料行=修改/删除；根目录行=新增资料。
 *
 * 对齐 app 端字段语义（profile_list feature）：
 * - gender: 0 其他 / 1 男 / 2 女；
 * - gmtLabel: `UTC +8` 式标签，目录与 app 端 GmtOffsetCatalog 一致（37 项）；
 *   勾选夏令时时区 ±1h 并钳制在目录端点（镜像 app ProfileEditViewModel）；
 * - birthMillis: 出生墙钟按 UTC+8 解释的 epoch，展示/提交互为逆变换；
 * - 经纬度输入对齐 app 三列滚轮的字段拆分：度 + 半球(E/W、N/S) + 分 三个控件，
 *   提交时组装回 `112°E33'` / `27°N59'` 度分标签（镜像 app GeoCoordinate：
 *   分 ≤59、两位补零），服务端存储与校验不变；半球无值默认 E/N；
 * - 地图选点：MapPicker 弹窗（腾讯 JS API GL + WebServiceAPI JSONP），
 *   key 来自 /list 响应 mapKey（未下发时隐藏地图行）；Select 回填地点 +
 *   度/半球/分（decimalToParts 镜像 app GeoCoordinate.format 进位语义）。
 *
 * 权限：按钮级 <Access>（PERMS.astroProfile，URL 路径形式，见菜单管理）。
 * 分页：单租户资料量级小，服务端一次全量返回，树形呈现不分页。
 */
import {
  EnvironmentOutlined,
  FolderOutlined,
  PlusOutlined,
} from '@ant-design/icons';
import {
  type ActionType,
  PageContainer,
  type ProColumns,
  ProTable,
} from '@ant-design/pro-components';
import { Access, useAccess } from '@umijs/max';
import {
  Button,
  Col,
  DatePicker,
  Divider,
  Form,
  Input,
  InputNumber,
  Modal,
  message,
  Popconfirm,
  Radio,
  Row,
  Segmented,
  Select,
  Space,
  Switch,
} from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import React, { useCallback, useRef, useState } from 'react';

import { ASTRO_GENDER_DICTS, PERMS } from '@/constants/dicts';
import {
  addProfile,
  delFolder,
  delProfile,
  listProfiles,
  saveFolder,
  updateProfile,
} from '@/services/astro/profile';
import type {
  AstroProfileDocument,
  AstroProfileFolder,
} from '@/services/typings';

import LunarDatePicker from './LunarDatePicker';
import MapPicker, { type MapPickResult } from './MapPicker';

// ---------------------------------------------------------------------------
// 时区目录与标签（镜像 app 端 GmtOffsetCatalog）
// ---------------------------------------------------------------------------

/** 全部真实世界标准偏移（分钟），−12:00 → +14:00 升序 */
const GMT_OFFSET_MINUTES: number[] = [
  -720, -660, -600, -570, -540, -480, -420, -360, -300, -240, -210, -180, -120,
  -60, 0, 60, 120, 180, 210, 240, 300, 330, 345, 360, 390, 420, 480, 525, 540,
  570, 600, 630, 660, 720, 765, 780, 840,
];

/** 默认偏移：与 app 新建资料默认标签 `UTC +8` 一致 */
const DEFAULT_GMT_MINUTES = 480;

/** `480` → `UTC +8`；`0` → `UTC 0`；`330` → `UTC +5:30` */
function formatGmtLabel(minutes: number): string {
  if (minutes === 0) return 'UTC 0';
  const sign = minutes < 0 ? '-' : '+';
  const magnitude = Math.abs(minutes);
  const hours = Math.floor(magnitude / 60);
  const mins = magnitude % 60;
  if (mins === 0) return `UTC ${sign}${hours}`;
  return `UTC ${sign}${hours}:${String(mins).padStart(2, '0')}`;
}

/** 解析 `UTC +8` / `UTC -5` / `UTC 0` / `UTC +5:30`；无法解析返回 null */
function parseGmtLabel(text: string): number | null {
  const match = /^UTC ?([+-]?\d{1,2})(?::(\d{2}))?$/.exec(text.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const mins = match[2] ? Number(match[2]) : 0;
  const sign = hours < 0 || text.trim().includes('-') ? -1 : 1;
  return sign * (Math.abs(hours) * 60 + mins);
}

/** 加偏移并钳制在目录范围内（夏令时 ±1h 用，镜像 app shift） */
function shiftGmt(minutes: number, delta: number): number {
  const shifted = minutes + delta;
  if (shifted < GMT_OFFSET_MINUTES[0]) return GMT_OFFSET_MINUTES[0];
  const last = GMT_OFFSET_MINUTES[GMT_OFFSET_MINUTES.length - 1];
  if (shifted > last) return last;
  return shifted;
}

const GMT_OPTIONS = GMT_OFFSET_MINUTES.map((m) => {
  const label = formatGmtLabel(m);
  return { label, value: label };
});

// ---------------------------------------------------------------------------
// 出生时间换算（墙钟按 UTC+8 解释，与 app 端存储语义一致）
// ---------------------------------------------------------------------------

const TZ_SHIFT_MS = 8 * 60 * 60 * 1000;

/** 表单墙钟（用户所见的 +8 墙钟）→ epoch 毫秒 */
function wallToMillis(value: Dayjs): number {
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
function millisToWall(ms: number): Dayjs {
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
function formatBirth(ms: number): string {
  const wall = new Date(ms + TZ_SHIFT_MS);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${wall.getUTCFullYear()}-${pad(wall.getUTCMonth() + 1)}-${pad(
    wall.getUTCDate(),
  )} ${pad(wall.getUTCHours())}:${pad(wall.getUTCMinutes())}`;
}

// ---------------------------------------------------------------------------
// 经纬度度分标签（镜像 app 端 GeoCoordinate）
// ---------------------------------------------------------------------------

const LON_PATTERN = /^(\d{1,3})°([EW])(\d{1,2})'$/;
const LAT_PATTERN = /^(\d{1,3})°([NS])(\d{1,2})'$/;

interface Coordinate {
  deg: number;
  h: string;
  min: number;
}

/** 解析并校验：格式不符 / 分 >59 / 度超半球范围返回 null（半球字母宽容大写） */
function parseCoordinate(
  label: string,
  pattern: RegExp,
  maxDegrees: number,
): Coordinate | null {
  const match = pattern.exec(label.trim().toUpperCase());
  if (!match) return null;
  const deg = Number(match[1]);
  const min = Number(match[3]);
  if (min > 59 || deg > maxDegrees) return null;
  return { deg, h: match[2], min };
}

/** 规范化输出：分两位补零（`112°e33'` → `112°E33'`） */
function formatCoordinate(coordinate: Coordinate): string {
  return `${coordinate.deg}°${coordinate.h}${String(coordinate.min).padStart(2, '0')}'`;
}

/** 十进制 → 度/半球/分（地图选点回填；分四舍五入 60 进位，镜像 app format） */
function decimalToParts(
  value: number,
  maxDegrees: number,
  positive: string,
  negative: string,
): Coordinate | null {
  if (!Number.isFinite(value)) return null;
  const hemisphere = value < 0 ? negative : positive;
  const abs = Math.abs(value);
  let deg = Math.floor(abs);
  let min = Math.round((abs - deg) * 60);
  if (min >= 60) {
    deg += 1;
    min = 0;
  }
  if (deg > maxDegrees) return null;
  return { deg, h: hemisphere, min };
}

// ---------------------------------------------------------------------------
// 树行模型（根目录行为纯前端合成，不落库）
// ---------------------------------------------------------------------------

interface RootRow {
  rowType: 'root';
  id: string;
  name: string;
  /** 根目录合成行无业务更新时间（列展示 '—'） */
  updatedAtMillis?: undefined;
  children?: TreeRow[];
}

interface FolderRow extends AstroProfileFolder {
  rowType: 'folder';
  children?: TreeRow[];
}

interface DocRow extends AstroProfileDocument {
  rowType: 'doc';
  /** 叶子节点不挂 children 键（rc-table 对空数组也渲染展开图标） */
  children?: undefined;
}

type TreeRow = RootRow | FolderRow | DocRow;

/** 根目录合成行 id（资料/文件夹 id 由服务端生成，不会冲突） */
const ROOT_ROW_ID = '__root__';

interface ProfileFormValues {
  name: string;
  gender: number;
  birth?: Dayjs;
  gmtLabel: string;
  isDst?: boolean;
  place: string;
  lonDeg?: number;
  lonHemi?: 'E' | 'W';
  lonMin?: number;
  latDeg?: number;
  latHemi?: 'N' | 'S';
  latMin?: number;
  /** '' = 根目录 */
  folderId?: string;
}

/** 度/分校验规则（required + 范围，与半球无值默认 E/N 一起镜像 app 滚轮语义） */
function coordRules(
  requiredMessage: string,
  rangeMessage: string,
  max: number,
): React.ComponentProps<typeof Form.Item>['rules'] {
  return [
    { required: true, message: requiredMessage },
    {
      validator: (_rule: unknown, value?: number) =>
        value == null || (value >= 0 && value <= max)
          ? Promise.resolve()
          : Promise.reject(new Error(rangeMessage)),
    },
  ];
}

const HEMI_LON_OPTIONS = [
  { label: 'E', value: 'E' },
  { label: 'W', value: 'W' },
];
const HEMI_LAT_OPTIONS = [
  { label: 'N', value: 'N' },
  { label: 'S', value: 'S' },
];

// ---------------------------------------------------------------------------
// 页面
// ---------------------------------------------------------------------------

const AstroProfilePage: React.FC = () => {
  const access = useAccess();
  const actionRef = useRef<ActionType>(null);
  const [form] = Form.useForm<ProfileFormValues>();

  const [docOpen, setDocOpen] = useState(false);
  const [title, setTitle] = useState('新增资料');
  const [saving, setSaving] = useState(false);
  /** 当前编辑的资料（null = 新增） */
  const [editingDoc, setEditingDoc] = useState<AstroProfileDocument | null>(
    null,
  );

  /** 文件夹（表单下拉 + 行渲染；request 内刷新） */
  const [folders, setFolders] = useState<AstroProfileFolder[]>([]);
  /** 各文件夹（含根目录 ''）资料条数（级联删除警示文案用） */
  const [docCounts, setDocCounts] = useState<Record<string, number>>({});
  /** 地图选点 key（/list 下发；未配置时隐藏地图行） */
  const [mapKey, setMapKey] = useState('');

  // -- 资料夹弹窗 -----------------------------------------------------------
  const [folderOpen, setFolderOpen] = useState(false);
  const [folderName, setFolderName] = useState('');
  const [folderEditing, setFolderEditing] = useState<AstroProfileFolder | null>(
    null,
  );
  const [folderSaving, setFolderSaving] = useState(false);

  // -- 受控展开（默认收起，工具栏一键切换） -----------------------------------
  const [expandedRowKeys, setExpandedRowKeys] = useState<React.Key[]>([]);
  const allParentKeysRef = useRef<React.Key[]>([]);

  // -- 地图选点弹窗 ----------------------------------------------------------
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerInitial, setPickerInitial] = useState({
    name: '',
    latitude: 0,
    longitude: 0,
  });

  // -- 新增 / 修改资料 -------------------------------------------------------

  /** 出生时间历法切换（公历/农历，对齐 app 端双轨滚轮）；打开弹窗时回公历 */
  const [calendarType, setCalendarType] = useState<'solar' | 'lunar'>('solar');

  const handleAddDoc = useCallback(
    (folder?: FolderRow) => {
      form.resetFields();
      form.setFieldsValue({
        // 产品要求 2026-12：默认选中「男」（value 1，存库语义不变）
        gender: 1,
        gmtLabel: formatGmtLabel(DEFAULT_GMT_MINUTES),
        isDst: false,
        folderId: folder ? folder.id : '',
        // 半球无值默认 E/N（镜像 app 滚轮语义）
        lonHemi: 'E',
        latHemi: 'N',
      });
      setCalendarType('solar');
      setEditingDoc(null);
      setTitle('新增资料');
      setDocOpen(true);
    },
    [form],
  );

  const handleUpdateDoc = useCallback(
    (row: DocRow) => {
      const lon = parseCoordinate(row.lonLabel, LON_PATTERN, 180);
      const lat = parseCoordinate(row.latLabel, LAT_PATTERN, 90);
      form.resetFields();
      form.setFieldsValue({
        name: row.name,
        gender: row.gender,
        birth: millisToWall(row.birthMillis),
        gmtLabel: row.gmtLabel,
        isDst: row.isDst,
        place: row.place,
        lonDeg: lon?.deg,
        lonHemi: (lon?.h as 'E' | 'W') ?? 'E',
        lonMin: lon?.min,
        latDeg: lat?.deg,
        latHemi: (lat?.h as 'N' | 'S') ?? 'N',
        latMin: lat?.min,
        folderId: row.folderId ?? '',
      });
      setCalendarType('solar');
      setEditingDoc(row);
      setTitle('修改资料');
      setDocOpen(true);
    },
    [form],
  );

  /** 夏令时切换联动时区 ±1h（镜像 app 端：标签解析失败回退默认时区） */
  const handleDstChange = useCallback(
    (checked: boolean) => {
      const current =
        parseGmtLabel(form.getFieldValue('gmtLabel') ?? '') ??
        DEFAULT_GMT_MINUTES;
      form.setFieldValue(
        'gmtLabel',
        formatGmtLabel(shiftGmt(current, checked ? 60 : -60)),
      );
    },
    [form],
  );

  /** 提交：度/半球/分 → 组装度分标签（分两位补零）原样提交服务端 */
  const handleSubmitDoc = useCallback(async () => {
    let values: ProfileFormValues;
    try {
      values = await form.validateFields();
    } catch {
      // 校验失败：antd 已在字段旁提示，留在弹窗（吞掉 rejection 防 unhandled）
      return;
    }
    const lonLabel = formatCoordinate({
      deg: values.lonDeg ?? 0,
      h: values.lonHemi ?? 'E',
      min: values.lonMin ?? 0,
    });
    const latLabel = formatCoordinate({
      deg: values.latDeg ?? 0,
      h: values.latHemi ?? 'N',
      min: values.latMin ?? 0,
    });
    const lon = parseCoordinate(lonLabel, LON_PATTERN, 180);
    const lat = parseCoordinate(latLabel, LAT_PATTERN, 90);
    if (!lon || !lat || !values.birth) {
      message.error('经纬度格式不正确');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        id: editingDoc?.id,
        folderId: values.folderId || null,
        name: values.name.trim(),
        gender: values.gender,
        birthMillis: wallToMillis(values.birth),
        gmtLabel: values.gmtLabel,
        isDst: Boolean(values.isDst),
        place: values.place.trim(),
        lonLabel: formatCoordinate(lon),
        latLabel: formatCoordinate(lat),
      };
      if (editingDoc) {
        await updateProfile(payload);
        message.success('修改成功');
      } else {
        await addProfile(payload);
        message.success('新增成功');
      }
      setDocOpen(false);
      actionRef.current?.reload();
    } catch {
      // 业务错误（重名/孤儿/表单校验）已由 unwrap/antd 提示
    } finally {
      setSaving(false);
    }
  }, [editingDoc, form]);

  const handleDeleteDoc = useCallback(async (row: DocRow) => {
    await delProfile(row.id);
    message.success('删除成功');
    actionRef.current?.reload();
  }, []);

  // -- 资料夹（行内操作，原独立弹窗移除） ------------------------------------

  const handleAddFolder = useCallback(() => {
    setFolderEditing(null);
    setFolderName('');
    setFolderOpen(true);
  }, []);

  const handleRenameFolder = useCallback((row: FolderRow) => {
    setFolderEditing(row);
    setFolderName(row.name);
    setFolderOpen(true);
  }, []);

  const submitFolder = useCallback(async () => {
    const name = folderName.trim();
    if (!name) return;
    setFolderSaving(true);
    try {
      await saveFolder({ id: folderEditing?.id, name });
      message.success(folderEditing ? '重命名成功' : '新建成功');
      setFolderEditing(null);
      setFolderName('');
      setFolderOpen(false);
      actionRef.current?.reload();
    } catch {
      // 重名 4001 等已由 unwrap 提示
    } finally {
      setFolderSaving(false);
    }
  }, [folderEditing, folderName]);

  const handleDeleteFolder = useCallback(async (row: FolderRow) => {
    await delFolder(row.id);
    message.success('删除成功');
    actionRef.current?.reload();
  }, []);

  // -- 展开 / 折叠 -----------------------------------------------------------

  // 与菜单管理一致的切换语义：有展开行 → 全部折叠；全收起 → 全部展开
  const toggleExpand = useCallback(() => {
    setExpandedRowKeys((prev) =>
      prev.length > 0 ? [] : [...allParentKeysRef.current],
    );
  }, []);

  // -- 地图选点 --------------------------------------------------------------

  /** 表单当前度/半球/分 → 十进制（供地图初始中心；空值由弹窗回退北京） */
  const fieldsToDecimal = useCallback(
    (axis: 'lon' | 'lat'): number => {
      const deg = form.getFieldValue(`${axis}Deg`) as number | undefined;
      const hemi = form.getFieldValue(`${axis}Hemi`) as string | undefined;
      const min = form.getFieldValue(`${axis}Min`) as number | undefined;
      if (deg == null && min == null) return 0;
      const value = (deg ?? 0) + (min ?? 0) / 60;
      return hemi === 'W' || hemi === 'S' ? -value : value;
    },
    [form],
  );

  const openPicker = useCallback(() => {
    setPickerInitial({
      name: (form.getFieldValue('place') as string) ?? '',
      latitude: fieldsToDecimal('lat'),
      longitude: fieldsToDecimal('lon'),
    });
    setPickerOpen(true);
  }, [fieldsToDecimal, form]);

  /** Select 回填：地点 + 度/半球/分（decimalToParts 镜像 app format 语义） */
  const applyMapPick = useCallback(
    (result: MapPickResult) => {
      const lon = decimalToParts(result.longitude, 180, 'E', 'W');
      const lat = decimalToParts(result.latitude, 90, 'N', 'S');
      if (!lon || !lat) {
        message.error('所选地点坐标超出可录入范围');
        return;
      }
      form.setFieldsValue({
        place: result.name,
        lonDeg: lon.deg,
        lonHemi: lon.h as 'E' | 'W',
        lonMin: lon.min,
        latDeg: lat.deg,
        latHemi: lat.h as 'N' | 'S',
        latMin: lat.min,
      });
      setPickerOpen(false);
      message.success('已回填地点与经纬度');
    },
    [form],
  );

  // -- 列定义 ----------------------------------------------------------------

  const columns: ProColumns<TreeRow>[] = [
    {
      title: '姓名',
      dataIndex: 'name',
      ellipsis: true,
      render: (_, row) =>
        row.rowType === 'doc' ? (
          row.name
        ) : (
          <span>
            <FolderOutlined style={{ color: '#1677ff', marginRight: 6 }} />
            {row.name}
          </span>
        ),
    },
    {
      title: '性别',
      width: 90,
      valueType: 'select',
      valueEnum: Object.fromEntries(
        ASTRO_GENDER_DICTS.map((d) => [d.value, { text: d.label }]),
      ),
      render: (_, row) => (
        <>
          {row.rowType === 'doc'
            ? (ASTRO_GENDER_DICTS.find((d) => d.value === String(row.gender))
                ?.label ?? row.gender)
            : '—'}
        </>
      ),
    },
    {
      title: '出生时间',
      width: 230,
      search: false,
      render: (_, row) => (
        <>
          {row.rowType === 'doc' ? (
            <>
              {formatBirth(row.birthMillis)}
              <span style={{ color: '#999' }}>
                {`（${row.gmtLabel}${row.isDst ? ' · 夏令时' : ''}）`}
              </span>
            </>
          ) : (
            '—'
          )}
        </>
      ),
    },
    {
      title: '地点',
      dataIndex: 'place',
      ellipsis: true,
      search: false,
      render: (_, row) => <>{row.rowType === 'doc' ? row.place : '—'}</>,
    },
    {
      title: '经纬度',
      width: 170,
      search: false,
      render: (_, row) => (
        <>{row.rowType === 'doc' ? `${row.lonLabel} ${row.latLabel}` : '—'}</>
      ),
    },
    {
      title: '更新时间',
      width: 160,
      search: false,
      render: (_, row) => (
        <>
          {row.updatedAtMillis
            ? dayjs(row.updatedAtMillis).format('YYYY-MM-DD HH:mm')
            : '—'}
        </>
      ),
    },
    {
      title: '操作',
      key: 'option',
      fixed: 'right',
      width: 190,
      search: false,
      render: (_, row) => {
        if (row.rowType === 'root') {
          return (
            <Access accessible={access.hasPerm(PERMS.astroProfile.add)}>
              <a onClick={() => handleAddDoc()}>新增资料</a>
            </Access>
          );
        }
        if (row.rowType === 'folder') {
          return (
            <Space split={<Divider type="vertical" />} size={0} wrap={false}>
              <Access
                accessible={access.hasPerm(PERMS.astroProfile.folderSave)}
              >
                <a onClick={() => handleRenameFolder(row)}>修改</a>
              </Access>
              <Access accessible={access.hasPerm(PERMS.astroProfile.add)}>
                <a onClick={() => handleAddDoc(row)}>新增资料</a>
              </Access>
              <Access accessible={access.hasPerm(PERMS.astroProfile.folderDel)}>
                <Popconfirm
                  title={`删除资料夹"${row.name}"将一并删除其下 ${
                    docCounts[row.id] ?? 0
                  } 条资料（app 端同步删除），确认？`}
                  okText="确认"
                  cancelText="取消"
                  onConfirm={() => handleDeleteFolder(row)}
                >
                  <a style={{ color: '#ff4d4f' }}>删除</a>
                </Popconfirm>
              </Access>
            </Space>
          );
        }
        return (
          <Space split={<Divider type="vertical" />} size={0} wrap={false}>
            <Access accessible={access.hasPerm(PERMS.astroProfile.edit)}>
              <a onClick={() => handleUpdateDoc(row)}>修改</a>
            </Access>
            <Access accessible={access.hasPerm(PERMS.astroProfile.del)}>
              <Popconfirm
                title={`是否确认删除资料"${row.name}"？其关联的 app 端将在下次同步时删除。`}
                okText="确认"
                cancelText="取消"
                onConfirm={() => handleDeleteDoc(row)}
              >
                <a style={{ color: '#ff4d4f' }}>删除</a>
              </Popconfirm>
            </Access>
          </Space>
        );
      },
    },
  ];

  return (
    <PageContainer>
      <ProTable<TreeRow>
        actionRef={actionRef}
        rowKey="id"
        columns={columns}
        scroll={{ x: 1200 }}
        // 树形表格：展开/折叠受控（按钮切换 / 手动展开都同步）
        expandable={{
          expandedRowKeys,
          onExpandedRowsChange: (keys) => {
            setExpandedRowKeys([...keys]);
          },
        }}
        request={async (params) => {
          const list = await listProfiles();
          const nextFolders = list.folders ?? [];
          const rawDocs = list.documents ?? [];
          setFolders(nextFolders);
          setMapKey(list.mapKey ?? '');
          const counts: Record<string, number> = {};
          for (const doc of rawDocs) {
            const key = doc.folderId ?? '';
            counts[key] = (counts[key] ?? 0) + 1;
          }
          setDocCounts(counts);

          // 本地过滤（单租户量级小）：资料按名称关键字 + 性别；
          // 资料夹按「名称命中 或 存在命中资料」保留（父子链不丢行）
          const kw = ((params.name as string) || '').trim();
          const gender = params.gender;
          let docs = rawDocs;
          if (kw) {
            docs = docs.filter((d) => d.name.includes(kw));
          }
          if (gender !== undefined && gender !== null && gender !== '') {
            docs = docs.filter((d) => String(d.gender) === String(gender));
          }
          docs = [...docs].sort(
            (a, b) => (b.updatedAtMillis ?? 0) - (a.updatedAtMillis ?? 0),
          );
          const byFolder = new Map<string, AstroProfileDocument[]>();
          for (const doc of docs) {
            const key = doc.folderId ?? '';
            const arr = byFolder.get(key);
            if (arr) {
              arr.push(doc);
            } else {
              byFolder.set(key, [doc]);
            }
          }
          const toDocRows = (
            arr: AstroProfileDocument[] | undefined,
          ): TreeRow[] | undefined => {
            if (!arr || arr.length === 0) return undefined;
            return arr.map((d) => ({ ...d, rowType: 'doc' as const }));
          };

          // 组树：根目录合成行（仅散落资料时出现，不落库）+ 资料夹行
          const tree: TreeRow[] = [];
          const rootChildren = toDocRows(byFolder.get(''));
          if (rootChildren) {
            tree.push({
              rowType: 'root',
              id: ROOT_ROW_ID,
              name: '根目录',
              children: rootChildren,
            });
          }
          for (const folder of nextFolders) {
            const children = toDocRows(byFolder.get(folder.id));
            if (kw && !folder.name.includes(kw) && !children) continue;
            const row: FolderRow = {
              ...folder,
              rowType: 'folder',
              ...(children ? { children } : {}),
            };
            tree.push(row);
          }

          // 受控展开：默认收起（产品要求 2026-12），工具栏「展开/折叠」一键切换
          allParentKeysRef.current = tree
            .filter((row) => row.children && row.children.length > 0)
            .map((row) => row.id);
          return { data: tree, success: true };
        }}
        toolBarRender={() => [
          <Access
            key="folderAdd"
            accessible={access.hasPerm(PERMS.astroProfile.folderSave)}
          >
            <Button icon={<FolderOutlined />} onClick={handleAddFolder}>
              新增资料夹
            </Button>
          </Access>,
          <Access
            key="docAdd"
            accessible={access.hasPerm(PERMS.astroProfile.add)}
          >
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => handleAddDoc()}
            >
              新增资料
            </Button>
          </Access>,
          <Button key="toggle" onClick={toggleExpand}>
            展开/折叠
          </Button>,
        ]}
        // 查询条件默认全部展开（产品要求 2026-12，右上角仍可收起）
        search={{ labelWidth: 'auto', defaultCollapsed: false }}
        pagination={false}
      />

      {/* 新增 / 修改资料 */}
      <Modal
        title={title}
        open={docOpen}
        width={640}
        onCancel={() => setDocOpen(false)}
        onOk={handleSubmitDoc}
        confirmLoading={saving}
        destroyOnHidden
      >
        <Form<ProfileFormValues> form={form} labelCol={{ span: 6 }}>
          {/* 所属文件夹（产品要求 2026-12：移到姓名前面） */}
          <Form.Item name="folderId" label="所属文件夹">
            <Select
              options={[
                { label: '根目录', value: '' },
                ...folders.map((f) => ({ label: f.name, value: f.id })),
              ]}
              allowClear
              placeholder="根目录"
            />
          </Form.Item>
          <Form.Item
            name="name"
            label="姓名"
            rules={[{ required: true, message: '姓名不能为空' }]}
          >
            <Input placeholder="请输入姓名" maxLength={64} />
          </Form.Item>
          <Form.Item
            name="gender"
            label="性别"
            rules={[{ required: true, message: '请选择性别' }]}
          >
            <Radio.Group
              options={ASTRO_GENDER_DICTS.map((d) => ({
                label: d.label,
                value: Number(d.value),
              }))}
            />
          </Form.Item>
          <Form.Item label="出生时间" required style={{ marginBottom: 0 }}>
            {/* 公历/农历切换（对齐 app 端双轨滚轮）：农历三下拉换算公历写回 birth */}
            <Segmented
              style={{ marginBottom: 8 }}
              value={calendarType}
              onChange={(type) => setCalendarType(type as 'solar' | 'lunar')}
              options={[
                { label: '公历', value: 'solar' },
                { label: '农历', value: 'lunar' },
              ]}
            />
            <Form.Item
              name="birth"
              rules={[{ required: true, message: '请选择出生时间' }]}
              style={{ marginBottom: 8 }}
            >
              {calendarType === 'lunar' ? (
                <LunarDatePicker />
              ) : (
                <DatePicker
                  showTime={{ format: 'HH:mm' }}
                  format="YYYY-MM-DD HH:mm"
                />
              )}
            </Form.Item>
          </Form.Item>
          <Form.Item
            name="gmtLabel"
            label="时区"
            rules={[{ required: true, message: '请选择时区' }]}
          >
            <Select
              options={GMT_OPTIONS}
              showSearch
              optionFilterProp="label"
              placeholder="请选择时区"
            />
          </Form.Item>
          <Form.Item
            name="isDst"
            label="日光节约时间"
            valuePropName="checked"
            tooltip="勾选时时区自动 +1 小时，取消时 -1（与 app 端联动一致）"
          >
            <Switch
              checkedChildren="是"
              unCheckedChildren="否"
              onChange={handleDstChange}
            />
          </Form.Item>
          {mapKey && (
            <Form.Item label="地图">
              <Button icon={<EnvironmentOutlined />} onClick={openPicker}>
                选择地点
              </Button>
            </Form.Item>
          )}
          <Form.Item
            name="place"
            label="地点"
            rules={[{ required: true, message: '地点不能为空' }]}
          >
            <Input placeholder="请输入出生地点（城市名）" maxLength={128} />
          </Form.Item>
          {/* 经度：度 + 半球(E/W) + 分（对齐 app 三列滚轮拆分） */}
          <Form.Item label="经度" required style={{ marginBottom: 8 }}>
            <Row gutter={8}>
              <Col span={9}>
                <Form.Item
                  name="lonDeg"
                  rules={coordRules('请输入度数', '度数需在 0~180', 180)}
                  style={{ marginBottom: 8 }}
                >
                  <InputNumber
                    min={0}
                    max={180}
                    precision={0}
                    placeholder="度"
                    style={{ width: '100%' }}
                  />
                </Form.Item>
              </Col>
              <Col span={6}>
                <Form.Item
                  name="lonHemi"
                  rules={[{ required: true, message: '选择半球' }]}
                  style={{ marginBottom: 8 }}
                >
                  <Select options={HEMI_LON_OPTIONS} placeholder="半球" />
                </Form.Item>
              </Col>
              <Col span={9}>
                <Form.Item
                  name="lonMin"
                  rules={coordRules('请输入分数', '分数需在 0~59', 59)}
                  style={{ marginBottom: 8 }}
                >
                  <InputNumber
                    min={0}
                    max={59}
                    precision={0}
                    placeholder="分"
                    style={{ width: '100%' }}
                  />
                </Form.Item>
              </Col>
            </Row>
          </Form.Item>
          {/* 纬度：度 + 半球(N/S) + 分 */}
          <Form.Item label="纬度" required style={{ marginBottom: 8 }}>
            <Row gutter={8}>
              <Col span={9}>
                <Form.Item
                  name="latDeg"
                  rules={coordRules('请输入度数', '度数需在 0~90', 90)}
                  style={{ marginBottom: 8 }}
                >
                  <InputNumber
                    min={0}
                    max={90}
                    precision={0}
                    placeholder="度"
                    style={{ width: '100%' }}
                  />
                </Form.Item>
              </Col>
              <Col span={6}>
                <Form.Item
                  name="latHemi"
                  rules={[{ required: true, message: '选择半球' }]}
                  style={{ marginBottom: 8 }}
                >
                  <Select options={HEMI_LAT_OPTIONS} placeholder="半球" />
                </Form.Item>
              </Col>
              <Col span={9}>
                <Form.Item
                  name="latMin"
                  rules={coordRules('请输入分数', '分数需在 0~59', 59)}
                  style={{ marginBottom: 8 }}
                >
                  <InputNumber
                    min={0}
                    max={59}
                    precision={0}
                    placeholder="分"
                    style={{ width: '100%' }}
                  />
                </Form.Item>
              </Col>
            </Row>
          </Form.Item>
        </Form>
      </Modal>

      {/* 资料夹新建 / 重命名（行内操作的承载弹窗） */}
      <Modal
        title={
          folderEditing ? `重命名资料夹「${folderEditing.name}」` : '新建资料夹'
        }
        open={folderOpen}
        width={480}
        onCancel={() => setFolderOpen(false)}
        onOk={submitFolder}
        okText={folderEditing ? '保存' : '新建'}
        okButtonProps={{ disabled: !folderName.trim() }}
        confirmLoading={folderSaving}
        destroyOnHidden
      >
        <Input
          value={folderName}
          maxLength={64}
          placeholder="输入资料夹名称"
          onChange={(e) => setFolderName(e.target.value)}
          onPressEnter={submitFolder}
        />
      </Modal>

      {/* 地图选点（key 来自 /list；未下发时不渲染入口与弹窗） */}
      {mapKey && (
        <MapPicker
          open={pickerOpen}
          mapKey={mapKey}
          initialName={pickerInitial.name}
          initialLatitude={pickerInitial.latitude}
          initialLongitude={pickerInitial.longitude}
          onCancel={() => setPickerOpen(false)}
          onSelect={applyMapPick}
        />
      )}
    </PageContainer>
  );
};

export default AstroProfilePage;
