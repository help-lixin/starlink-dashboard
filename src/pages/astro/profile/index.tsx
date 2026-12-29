/**
 * 档案管理（资料列表，astro-service）。
 *
 * 与 app 端「资料列表」共库共语义（t_profile_folder / t_profile_document，
 * tenant_id = 当前登录人）：本页增删改直接落库，app 端经既有云同步
 * （启动 / 手动 / 本地变更防抖）自动采纳 —— 干净行服务端权威（updated_at）、
 * 删除走墓碑 delete-wins。
 *
 * 对齐 app 端字段语义（profile_list feature）：
 * - gender: 0 其他 / 1 男 / 2 女；
 * - gmtLabel: `UTC +8` 式标签，目录与 app 端 GmtOffsetCatalog 一致（37 项，
 *   −12:00 ~ +14:00 含 5:30/5:45/9:30 等半/45 分时区）；勾选夏令时时区 ±1h
 *   并钳制在目录端点（镜像 app ProfileEditViewModel 行为）；
 * - birthMillis: 出生墙钟按 UTC+8 解释的 epoch（app 端设备时区语义），
 *   展示/提交互为逆变换；
 * - 经纬度为 `112°E33'` / `27°N59'` 度分标签（镜像 app GeoCoordinate：
 *   分 ≤59、提交前归一化大写半球与两位分），额外限制经度 ≤180 / 纬度 ≤90。
 *
 * 权限：按钮级 <Access>（PERMS.astroProfile，URL 路径形式，见菜单管理）。
 * 分页：单租户资料量级小，服务端一次全量返回，request 内本地过滤 + 切片；
 * 后续量大再升级为服务端分页。
 */
import { FolderOutlined, PlusOutlined } from '@ant-design/icons';
import {
  type ActionType,
  PageContainer,
  type ProColumns,
  ProTable,
} from '@ant-design/pro-components';
import { Access, useAccess } from '@umijs/max';
import {
  Button,
  DatePicker,
  Divider,
  Form,
  Input,
  List,
  Modal,
  message,
  Popconfirm,
  Radio,
  Select,
  Space,
  Switch,
} from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import React, { useCallback, useMemo, useRef, useState } from 'react';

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

// ---------------------------------------------------------------------------
// 页面
// ---------------------------------------------------------------------------

/** 搜索表单里「根目录」的哨兵值（空串会被表单丢弃，哨兵避免歧义） */
const ROOT_FOLDER = '__root__';

interface ProfileFormValues {
  name: string;
  gender: number;
  birth?: Dayjs;
  gmtLabel: string;
  isDst?: boolean;
  place: string;
  lonLabel: string;
  latLabel: string;
  /** '' = 根目录 */
  folderId?: string;
}

const AstroProfilePage: React.FC = () => {
  const access = useAccess();
  const actionRef = useRef<ActionType>(null);
  const [form] = Form.useForm<ProfileFormValues>();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('新增资料');
  const [saving, setSaving] = useState(false);
  /** 当前编辑的资料 id（undefined = 新增） */
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  /** 文件夹（表格列展示 + 搜索/表单下拉；request 内刷新） */
  const [folders, setFolders] = useState<AstroProfileFolder[]>([]);
  const [docCounts, setDocCounts] = useState<Record<string, number>>({});

  // -- 资料夹管理弹窗 -------------------------------------------------------
  const [folderOpen, setFolderOpen] = useState(false);
  const [folderName, setFolderName] = useState('');
  const [folderEditing, setFolderEditing] = useState<AstroProfileFolder | null>(
    null,
  );
  const [folderSaving, setFolderSaving] = useState(false);

  const folderMap = useMemo(
    () => new Map(folders.map((f) => [f.id, f])),
    [folders],
  );
  const searchFolderOptions = useMemo(
    () => [
      { label: '根目录', value: ROOT_FOLDER },
      ...folders.map((f) => ({ label: f.name, value: f.id })),
    ],
    [folders],
  );

  const handleAdd = useCallback(() => {
    form.resetFields();
    form.setFieldsValue({
      gender: 0,
      gmtLabel: formatGmtLabel(DEFAULT_GMT_MINUTES),
      isDst: false,
      folderId: '',
    });
    setEditingId(undefined);
    setTitle('新增资料');
    setOpen(true);
  }, [form]);

  const handleUpdate = useCallback(
    (row: AstroProfileDocument) => {
      form.resetFields();
      form.setFieldsValue({
        name: row.name,
        gender: row.gender,
        birth: millisToWall(row.birthMillis),
        gmtLabel: row.gmtLabel,
        isDst: row.isDst,
        place: row.place,
        lonLabel: row.lonLabel,
        latLabel: row.latLabel,
        folderId: row.folderId ?? '',
      });
      setEditingId(row.id);
      setTitle('修改资料');
      setOpen(true);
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

  /** 提交（rules 已校验格式，此处再做一次解析以生成规范化标签） */
  const handleSubmit = useCallback(async () => {
    const values = await form.validateFields();
    const lon = parseCoordinate(values.lonLabel, LON_PATTERN, 180);
    const lat = parseCoordinate(values.latLabel, LAT_PATTERN, 90);
    if (!lon || !lat) {
      message.error('经纬度格式不正确');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        id: editingId,
        folderId: values.folderId || null,
        name: values.name.trim(),
        gender: values.gender,
        birthMillis: wallToMillis(values.birth as Dayjs),
        gmtLabel: values.gmtLabel,
        isDst: Boolean(values.isDst),
        place: values.place.trim(),
        lonLabel: formatCoordinate(lon),
        latLabel: formatCoordinate(lat),
      };
      if (editingId) {
        await updateProfile(payload);
        message.success('修改成功');
      } else {
        await addProfile(payload);
        message.success('新增成功');
      }
      setOpen(false);
      actionRef.current?.reload();
    } catch {
      // 业务错误（重名/孤儿/表单校验）已由 unwrap/antd 提示
    } finally {
      setSaving(false);
    }
  }, [editingId, form]);

  const handleDelete = useCallback(async (row: AstroProfileDocument) => {
    await delProfile(row.id);
    message.success('删除成功');
    // 对齐既有页面：删除后回到第一页重新查询
    actionRef.current?.reloadAndRest?.();
  }, []);

  // -- 资料夹管理 -----------------------------------------------------------
  const openFolderModal = useCallback(() => {
    setFolderEditing(null);
    setFolderName('');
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
      actionRef.current?.reload();
    } catch {
      // 重名 4001 等已由 unwrap 提示
    } finally {
      setFolderSaving(false);
    }
  }, [folderEditing, folderName]);

  const handleDeleteFolder = useCallback(async (folder: AstroProfileFolder) => {
    await delFolder(folder.id);
    message.success('删除成功');
    actionRef.current?.reload();
  }, []);

  const columns: ProColumns<AstroProfileDocument>[] = [
    { title: '名称', dataIndex: 'name', ellipsis: true },
    {
      title: '性别',
      dataIndex: 'gender',
      width: 90,
      valueType: 'select',
      valueEnum: Object.fromEntries(
        ASTRO_GENDER_DICTS.map((d) => [d.value, { text: d.label }]),
      ),
      render: (_, row) => (
        <>
          {ASTRO_GENDER_DICTS.find((d) => d.value === String(row.gender))
            ?.label ?? row.gender}
        </>
      ),
    },
    {
      title: '出生时间',
      dataIndex: 'birthMillis',
      width: 230,
      search: false,
      render: (_, row) => (
        <>
          {formatBirth(row.birthMillis)}
          <span style={{ color: '#999' }}>
            {`（${row.gmtLabel}${row.isDst ? ' · 夏令时' : ''}）`}
          </span>
        </>
      ),
    },
    { title: '地点', dataIndex: 'place', ellipsis: true, search: false },
    {
      title: '经纬度',
      dataIndex: 'lonLabel',
      width: 170,
      search: false,
      render: (_, row) => <>{`${row.lonLabel} ${row.latLabel}`}</>,
    },
    {
      title: '所属文件夹',
      dataIndex: 'folderName',
      search: false,
      ellipsis: true,
      render: (_, row) => (
        <>
          {row.folderId
            ? (folderMap.get(row.folderId)?.name ?? row.folderId)
            : '根目录'}
        </>
      ),
    },
    {
      title: '所属文件夹',
      dataIndex: 'folderId',
      hideInTable: true,
      valueType: 'select',
      fieldProps: { options: searchFolderOptions, allowClear: true },
    },
    {
      title: '更新时间',
      dataIndex: 'updatedAtMillis',
      width: 160,
      search: false,
      render: (_, row) => (
        <>
          {row.updatedAtMillis
            ? dayjs(row.updatedAtMillis).format('YYYY-MM-DD HH:mm')
            : '-'}
        </>
      ),
    },
    {
      title: '操作',
      key: 'option',
      fixed: 'right',
      width: 130,
      search: false,
      render: (_, row) => (
        <Space split={<Divider type="vertical" />} size={0} wrap={false}>
          <Access accessible={access.hasPerm(PERMS.astroProfile.edit)}>
            <a onClick={() => handleUpdate(row)}>修改</a>
          </Access>
          <Access accessible={access.hasPerm(PERMS.astroProfile.del)}>
            <Popconfirm
              title={`是否确认删除资料"${row.name}"？其关联的 app 端将在下次同步时删除。`}
              okText="确认"
              cancelText="取消"
              onConfirm={() => handleDelete(row)}
            >
              <a style={{ color: '#ff4d4f' }}>删除</a>
            </Popconfirm>
          </Access>
        </Space>
      ),
    },
  ];

  return (
    <PageContainer>
      <ProTable<AstroProfileDocument>
        actionRef={actionRef}
        rowKey="id"
        columns={columns}
        scroll={{ x: 1200 }}
        request={async (params) => {
          const list = await listProfiles();
          const nextFolders = list.folders ?? [];
          setFolders(nextFolders);
          // 各文件夹资料条数（资料夹管理弹窗展示用）
          const counts: Record<string, number> = {};
          for (const doc of list.documents ?? []) {
            const key = doc.folderId ?? '';
            counts[key] = (counts[key] ?? 0) + 1;
          }
          setDocCounts(counts);
          // 本地过滤（单租户量级小，服务端一次全量返回）
          const kw = ((params.name as string) || '').trim();
          const gender = params.gender;
          const folderId = params.folderId as string | undefined;
          let docs = list.documents ?? [];
          if (kw) docs = docs.filter((d) => d.name.includes(kw));
          if (gender !== undefined && gender !== null && gender !== '') {
            docs = docs.filter((d) => String(d.gender) === String(gender));
          }
          if (folderId !== undefined && folderId !== null && folderId !== '') {
            docs = docs.filter((d) =>
              folderId === ROOT_FOLDER ? !d.folderId : d.folderId === folderId,
            );
          }
          docs = [...docs].sort(
            (a, b) => (b.updatedAtMillis ?? 0) - (a.updatedAtMillis ?? 0),
          );
          const current = params.current ?? 1;
          const pageSize = params.pageSize ?? 10;
          return {
            data: docs.slice((current - 1) * pageSize, current * pageSize),
            total: docs.length,
            success: true,
          };
        }}
        toolBarRender={() => [
          <Access
            key="folder"
            accessible={access.hasPerm(PERMS.astroProfile.folderSave)}
          >
            <Button icon={<FolderOutlined />} onClick={openFolderModal}>
              资料夹
            </Button>
          </Access>,
          <Access key="add" accessible={access.hasPerm(PERMS.astroProfile.add)}>
            <Button type="primary" icon={<PlusOutlined />} onClick={handleAdd}>
              新增资料
            </Button>
          </Access>,
        ]}
        search={{ labelWidth: 'auto' }}
        pagination={{ defaultPageSize: 10, showSizeChanger: true }}
      />

      <Modal
        title={title}
        open={open}
        width={640}
        onCancel={() => setOpen(false)}
        onOk={handleSubmit}
        confirmLoading={saving}
        destroyOnHidden
      >
        <Form<ProfileFormValues> form={form} labelCol={{ span: 6 }}>
          <Form.Item
            name="name"
            label="名称"
            rules={[{ required: true, message: '名称不能为空' }]}
          >
            <Input placeholder="请输入资料名称" maxLength={64} />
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
          <Form.Item
            name="birth"
            label="出生日期时间"
            rules={[{ required: true, message: '请选择出生日期时间' }]}
          >
            <DatePicker
              showTime={{ format: 'HH:mm' }}
              format="YYYY-MM-DD HH:mm"
            />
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
          <Form.Item
            name="place"
            label="地点"
            rules={[{ required: true, message: '地点不能为空' }]}
          >
            <Input placeholder="请输入出生地点（城市名）" maxLength={128} />
          </Form.Item>
          <Form.Item
            name="lonLabel"
            label="经度"
            rules={[
              { required: true, message: '经度不能为空' },
              {
                validator: (_, value: string) => {
                  if (!value || !parseCoordinate(value, LON_PATTERN, 180)) {
                    return Promise.reject(
                      new Error("格式须为 112°E33'（度 0~180，分 0~59）"),
                    );
                  }
                  return Promise.resolve();
                },
              },
            ]}
          >
            <Input placeholder="如 112°E33'" maxLength={16} />
          </Form.Item>
          <Form.Item
            name="latLabel"
            label="纬度"
            rules={[
              { required: true, message: '纬度不能为空' },
              {
                validator: (_, value: string) => {
                  if (!value || !parseCoordinate(value, LAT_PATTERN, 90)) {
                    return Promise.reject(
                      new Error("格式须为 27°N59'（度 0~90，分 0~59）"),
                    );
                  }
                  return Promise.resolve();
                },
              },
            ]}
          >
            <Input placeholder="如 27°N59'" maxLength={16} />
          </Form.Item>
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
        </Form>
      </Modal>

      <Modal
        title="资料夹管理"
        open={folderOpen}
        width={520}
        footer={null}
        onCancel={() => setFolderOpen(false)}
        destroyOnHidden
      >
        <Space.Compact style={{ width: '100%', marginBottom: 12 }}>
          <Input
            value={folderName}
            maxLength={64}
            placeholder={
              folderEditing
                ? `重命名「${folderEditing.name}」`
                : '输入新资料夹名称'
            }
            onChange={(e) => setFolderName(e.target.value)}
            onPressEnter={submitFolder}
          />
          <Access accessible={access.hasPerm(PERMS.astroProfile.folderSave)}>
            <Button
              type="primary"
              loading={folderSaving}
              disabled={!folderName.trim()}
              onClick={submitFolder}
            >
              {folderEditing ? '保存' : '新建'}
            </Button>
          </Access>
        </Space.Compact>
        {folderEditing && (
          <Button
            type="link"
            size="small"
            style={{ padding: 0, marginBottom: 8 }}
            onClick={() => {
              setFolderEditing(null);
              setFolderName('');
            }}
          >
            取消重命名
          </Button>
        )}
        <List
          dataSource={folders}
          locale={{ emptyText: '暂无资料夹，新建资料默认在根目录' }}
          renderItem={(folder) => (
            <List.Item
              actions={[
                <Access
                  key="rename"
                  accessible={access.hasPerm(PERMS.astroProfile.folderSave)}
                >
                  <a
                    onClick={() => {
                      setFolderEditing(folder);
                      setFolderName(folder.name);
                    }}
                  >
                    重命名
                  </a>
                </Access>,
                <Access
                  key="del"
                  accessible={access.hasPerm(PERMS.astroProfile.folderDel)}
                >
                  <Popconfirm
                    title={`删除"${folder.name}"将同时删除其下全部资料（app 端同步删除），确认？`}
                    okText="确认"
                    cancelText="取消"
                    onConfirm={() => handleDeleteFolder(folder)}
                  >
                    <a style={{ color: '#ff4d4f' }}>删除</a>
                  </Popconfirm>
                </Access>,
              ]}
            >
              <List.Item.Meta
                title={folder.name}
                description={`资料 ${docCounts[folder.id] ?? 0} 条`}
              />
            </List.Item>
          )}
        />
      </Modal>
    </PageContainer>
  );
};

export default AstroProfilePage;
