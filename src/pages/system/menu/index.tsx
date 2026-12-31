/**
 * 菜单管理（ProTable 树形表格重写）。
 * 对齐旧版 src/views/system/menu/index.vue：
 * - 查询：菜单名称 / 状态（POST /system/menu/list 返回平铺列表，前端 handleTree 组树）
 * - 表格：menuName / perms / component / status / createTime，树形展开
 * - 新增/修改：上级菜单(TreeSelect)、菜单类型(M目录/C菜单/F按钮)、名称、排序、
 *   组件路径(仅C)、权限字符(非M)、显示状态(非F)、菜单状态(非F)
 * - 操作：修改 / 新增子级 / 删除（权限码路径形式）
 */
import { PlusOutlined } from '@ant-design/icons';
import {
  type ActionType,
  PageContainer,
  type ProColumns,
  ProTable,
} from '@ant-design/pro-components';
import { Access, useAccess } from '@umijs/max';
import {
  Button,
  Divider,
  Form,
  Input,
  InputNumber,
  Modal,
  message,
  Popconfirm,
  Radio,
  Select,
  Space,
  TreeSelect,
} from 'antd';
import React, { useCallback, useRef, useState } from 'react';

import {
  MENU_TYPE_DICTS,
  PERMS,
  STATUS_DICTS,
  VISIBLE_DICTS,
} from '@/constants/dicts';
import {
  addMenu,
  delMenu,
  getMenu,
  queryMenuList,
  updateMenu,
} from '@/services/system/menu';
import type { MenuRequest, SysMenuItem } from '@/services/typings';
import { handleTree, type TreeSelectNode, toTree } from '@/utils/tree';

const initialForm: MenuRequest = {
  parentId: 0,
  menuName: '',
  menuType: 'M',
  orderNum: 0,
  isFrame: '1',
  isCache: '0',
  visible: '0',
  status: '0',
};

export default function MenuPage() {
  const access = useAccess();
  const actionRef = useRef<ActionType>(null);
  const [form] = Form.useForm<MenuRequest>();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('添加菜单');
  const [saving, setSaving] = useState(false);
  /** 当前编辑的菜单 ID（undefined = 新增）。menuId 不是表单字段，
   * validateFields 不会返回它 —— 必须独立跟踪，否则编辑会误走新增分支 */
  const [editingId, setEditingId] = useState<number | undefined>(undefined);
  const [parentOptions, setParentOptions] = useState<TreeSelectNode[]>([]);
  /** 受控展开行（单一数据源；toolbar 切换与手动展开都写这里） */
  const [expandedRowKeys, setExpandedRowKeys] = useState<React.Key[]>([]);
  /** 当前数据的顶级行 key（request 里同步；toolbar 全选展开用） */
  const [topKeys, setTopKeys] = useState<React.Key[]>([]);

  /** 行点击展开/折叠：仅对存在子节点的行生效，叶子行忽略 */
  const toggleRowExpand = useCallback((row: SysMenuItem) => {
    if (!row.children || row.children.length === 0) return;
    setExpandedRowKeys((prev) =>
      prev.includes(row.menuId)
        ? prev.filter((k) => k !== row.menuId)
        : [...prev, row.menuId],
    );
  }, []);

  /** 上级菜单下拉树（旧版 getTreeselect：全量菜单 + 虚拟根「主类目」） */
  const loadParentOptions = useCallback(async () => {
    const list = await queryMenuList({});
    const flat = (list ?? []) as unknown as {
      menuId: number;
      parentId: number;
      menuName: string;
    }[];
    setParentOptions([
      { value: 0, label: '主类目', children: toTree(flat, 0) },
    ]);
  }, []);

  const handleAdd = useCallback(
    async (row?: SysMenuItem) => {
      await loadParentOptions();
      form.resetFields();
      form.setFieldsValue({ ...initialForm, parentId: row?.menuId ?? 0 });
      setTitle('添加菜单');
      setOpen(true);
    },
    [form, loadParentOptions],
  );

  const handleUpdate = useCallback(
    async (row: SysMenuItem) => {
      const [detail] = await Promise.all([
        getMenu(row.menuId),
        loadParentOptions(),
      ]);
      form.resetFields();
      form.setFieldsValue({ ...initialForm, ...detail });
      setEditingId(detail.menuId);
      setTitle('修改菜单');
      setOpen(true);
    },
    [form, loadParentOptions],
  );

  const handleSubmit = useCallback(async () => {
    const values = await form.validateFields();
    setSaving(true);
    try {
      if (editingId !== undefined) {
        await updateMenu({ ...values, menuId: editingId });
        message.success('修改菜单成功');
      } else {
        await addMenu(values);
        message.success('添加菜单成功');
      }
      setOpen(false);
      actionRef.current?.reload();
    } catch {
      // 业务错误已提示
    } finally {
      setSaving(false);
    }
  }, [editingId, form]);

  const handleDelete = useCallback(async (row: SysMenuItem) => {
    await delMenu(row.menuId);
    message.success('删除成功');
    actionRef.current?.reload();
  }, []);

  const columns: ProColumns<SysMenuItem>[] = [
    { title: '菜单名称', dataIndex: 'menuName', width: 200, ellipsis: true },
    {
      title: '权限标识',
      dataIndex: 'perms',
      width: 180,
      ellipsis: true,
      search: false,
    },
    {
      title: '组件路径',
      dataIndex: 'component',
      width: 180,
      ellipsis: true,
      search: false,
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 90,
      valueType: 'select',
      valueEnum: Object.fromEntries(
        STATUS_DICTS.map((d) => [d.value, { text: d.label }]),
      ),
      render: (_, row) => (
        <span style={{ color: row.status === '0' ? undefined : '#999' }}>
          {row.status === '0' ? '正常' : '停用'}
        </span>
      ),
    },
    {
      title: '创建时间',
      dataIndex: 'createTime',
      valueType: 'dateTime',
      width: 170,
      search: false,
    },
    {
      title: '操作',
      key: 'option',
      fixed: 'right',
      width: 210,
      search: false,
      // 阻止操作列点击冒泡到行点击（避免点修改/新增/删除时误展开折叠）
      onCell: () => ({ onClick: (e) => e.stopPropagation() }),
      render: (_, row) => (
        <Space split={<Divider type="vertical" />} size={0} wrap={false}>
          <a onClick={() => handleUpdate(row)}>修改</a>
          <Access accessible={access.hasPerm(PERMS.menu.add)}>
            <a onClick={() => handleAdd(row)}>新增</a>
          </Access>
          <Access accessible={access.hasPerm(PERMS.menu.del)}>
            <Popconfirm
              title={`是否确认删除名称为"${row.menuName}"的数据项？`}
              okText="确定"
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
      <ProTable<SysMenuItem, { menuName?: string; status?: string }>
        actionRef={actionRef}
        rowKey="menuId"
        columns={columns}
        scroll={{ x: 1100 }}
        // 树形表格：展开/折叠受控（按钮切换 / 手动展开都同步）
        expandable={{
          expandedRowKeys,
          onExpandedRowsChange: (keys) => {
            setExpandedRowKeys([...keys]);
          },
        }}
        onRow={(row) => ({
          onClick: () => toggleRowExpand(row),
          style: row.children?.length ? { cursor: 'pointer' } : undefined,
        })}
        request={async (params) => {
          const list = await queryMenuList({
            menuName: params.menuName || undefined,
            status: params.status || undefined,
          });
          // 平铺列表 → 树（旧版 handleTree；树形表格不需要前端分页）
          const tree = handleTree(
            (list ?? []) as unknown as Record<string, unknown>[],
            'menuId',
          );
          const treeRows = tree as unknown as SysMenuItem[];
          // 记录顶级行 key（受控展开用）
          setTopKeys(treeRows.map((t) => t.menuId));
          return {
            data: treeRows,
            success: true,
            total: treeRows.length,
          };
        }}
        pagination={false}
        // 查询条件默认全部展开（产品要求 2026-12，右上角仍可收起）
        search={{ labelWidth: 'auto', defaultCollapsed: false }}
        toolBarRender={() => [
          <Access key="add" accessible={access.hasPerm(PERMS.menu.add)}>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => handleAdd()}
            >
              新增
            </Button>
          </Access>,
          <Access key="expand" accessible={access.hasPerm(PERMS.menu.add)}>
            <Button
              key="toggle"
              onClick={() => {
                // 已有展开行 → 全部折叠；否则展开所有顶级行
                setExpandedRowKeys((prev) => (prev.length > 0 ? [] : topKeys));
              }}
            >
              展开/折叠
            </Button>
          </Access>,
        ]}
      />

      <Modal
        title={title}
        open={open}
        width={720}
        onCancel={() => setOpen(false)}
        onOk={handleSubmit}
        confirmLoading={saving}
        destroyOnHidden
      >
        <Form<MenuRequest>
          form={form}
          labelCol={{ span: 5 }}
          initialValues={initialForm}
        >
          <Form.Item
            name="parentId"
            label="上级菜单"
            rules={[{ required: true, message: '上级菜单不能为空' }]}
          >
            <TreeSelect
              treeData={parentOptions}
              fieldNames={{
                label: 'label',
                value: 'value',
                children: 'children',
              }}
              treeDefaultExpandAll
              placeholder="选择上级菜单"
            />
          </Form.Item>
          <Form.Item
            name="menuType"
            label="菜单类型"
            rules={[{ required: true }]}
          >
            <Radio.Group
              options={MENU_TYPE_DICTS.map((d) => ({
                label: d.label,
                value: d.value,
              }))}
            />
          </Form.Item>
          <Form.Item
            name="menuName"
            label="菜单名称"
            rules={[{ required: true, message: '菜单名称不能为空' }]}
          >
            <Input placeholder="请输入菜单名称" />
          </Form.Item>
          <Form.Item
            name="orderNum"
            label="显示排序"
            rules={[{ required: true, message: '菜单顺序不能为空' }]}
          >
            <InputNumber min={0} />
          </Form.Item>
          <Form.Item
            noStyle
            shouldUpdate={(prev, cur) => prev.menuType !== cur.menuType}
          >
            {({ getFieldValue }) => {
              const menuType = getFieldValue('menuType');
              return (
                <>
                  {menuType === 'C' && (
                    <Form.Item
                      name="component"
                      label="组件路径"
                      tooltip="访问的组件路径，如 system/user/index"
                    >
                      <Input placeholder="请输入组件路径" />
                    </Form.Item>
                  )}
                  {menuType !== 'M' && (
                    <Form.Item
                      name="perms"
                      label="权限字符"
                      tooltip="控制器中定义的权限字符，如 /system/user/add"
                    >
                      <Input placeholder="请输入权限标识" maxLength={100} />
                    </Form.Item>
                  )}
                  {menuType !== 'F' && (
                    <Form.Item
                      name="visible"
                      label="显示状态"
                      tooltip="隐藏则不出现在侧边栏，但仍可访问"
                    >
                      <Radio.Group
                        options={VISIBLE_DICTS.map((d) => ({
                          label: d.label,
                          value: d.value,
                        }))}
                      />
                    </Form.Item>
                  )}
                  {menuType !== 'F' && (
                    <Form.Item
                      name="status"
                      label="菜单状态"
                      tooltip="停用则不出现在侧边栏，也不能访问"
                    >
                      <Radio.Group
                        options={STATUS_DICTS.map((d) => ({
                          label: d.label,
                          value: d.value,
                        }))}
                      />
                    </Form.Item>
                  )}
                  {menuType === 'M' && (
                    <Form.Item name="component" label="路由路径">
                      <Input placeholder="目录下的路由路径（可选）" />
                    </Form.Item>
                  )}
                </>
              );
            }}
          </Form.Item>
          <Form.Item name="icon" label="图标">
            <Select
              allowClear
              placeholder="选择图标（可选）"
              options={[
                'system',
                'user',
                'role',
                'menu',
                'plugin',
                'setting',
                'monitor',
                'database',
                'app',
                'form',
                'chart',
                '#',
              ].map((v) => ({ label: v, value: v }))}
            />
          </Form.Item>
        </Form>
      </Modal>
    </PageContainer>
  );
}
