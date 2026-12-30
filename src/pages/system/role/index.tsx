/**
 * 角色管理（ProTable 重写）。
 * 对齐旧版 src/views/system/role/index.vue：
 * - 查询：角色名称 / 权限字符 / 状态 / 创建时间范围
 * - 列表：roleId / roleName / roleKey / roleSort / status(开关) / createTime
 * - 新增/修改：名称、权限字符、顺序、状态、备注 + 菜单权限树
 *   （展开折叠 / 全选全不选 / 父子联动；提交时为选中+半选中节点集合）
 * - 操作：修改 / 删除（权限码路径形式）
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
  Checkbox,
  Divider,
  Form,
  Input,
  InputNumber,
  Modal,
  message,
  Popconfirm,
  Radio,
  Space,
  Switch,
  Tree,
} from 'antd';
import React, { useCallback, useRef, useState } from 'react';

import { PERMS, STATUS_DICTS } from '@/constants/dicts';
import { treeSelect } from '@/services/system/menu';
import {
  addRole,
  changeRoleStatus,
  delRole,
  getRole,
  listRole,
  roleMenuTreeSelect,
  updateRole,
} from '@/services/system/role';
import type {
  MenuTreeSelectNode,
  RoleQuery,
  SysRole,
} from '@/services/typings';

interface RoleFormValues extends Partial<SysRole> {
  menuCheckSensitive?: boolean;
}

export default function RolePage() {
  const access = useAccess();
  const actionRef = useRef<ActionType>(null);
  const [form] = Form.useForm<RoleFormValues>();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('添加角色');
  const [saving, setSaving] = useState(false);
  /** 当前编辑的角色 ID（undefined = 新增）。roleId 不是表单字段，
   * validateFields 不会返回它 —— 必须独立跟踪，否则编辑会误走新增分支 */
  const [editingId, setEditingId] = useState<number | undefined>(undefined);
  const [menuTree, setMenuTree] = useState<MenuTreeSelectNode[]>([]);
  const [checkedKeys, setCheckedKeys] = useState<number[]>([]);
  /** 父子联动（旧版 menuCheckStrictly：默认 true = 联动，即 checkStrictly=false） */
  const [cascade, setCascade] = useState(true);
  const [expandAll, setExpandAll] = useState(false);
  const [expandedKeys, setExpandedKeys] = useState<React.Key[]>([]);
  const _currentRoleIdRef = useRef<number | undefined>(undefined);

  /** 新增：拉取完整菜单树，清空勾选 */
  const handleAdd = useCallback(async () => {
    const tree = await treeSelect().catch(() => [] as MenuTreeSelectNode[]);
    setMenuTree(tree);
    setCheckedKeys([]);
    setCascade(true);
    setEditingId(undefined);
    form.resetFields();
    form.setFieldsValue({ status: '0', roleSort: 0 });
    setTitle('添加角色');
    setOpen(true);
  }, [form]);

  /** 修改：拉取角色详情 + 该角色已授权菜单树 */
  const handleUpdate = useCallback(
    async (row: SysRole) => {
      const [detail, roleMenu] = await Promise.all([
        getRole(row.roleId),
        roleMenuTreeSelect(row.roleId).catch(() => ({
          menus: [],
          checkedKeys: [],
        })),
      ]);
      setEditingId(row.roleId);
      setMenuTree(roleMenu.menus ?? []);
      // 旧版：仅回显叶子级勾选（setChecked(v, true, false)），父级由联动推导
      setCheckedKeys((roleMenu.checkedKeys ?? []).map(Number));
      setCascade(true);
      form.resetFields();
      form.setFieldsValue({ ...detail });
      setTitle('修改角色');
      setOpen(true);
    },
    [form],
  );

  /** 提交：菜单 ID = 勾选 + 半勾选（旧版 getMenuAllCheckedKeys） */
  const handleSubmit = useCallback(async () => {
    const values = await form.validateFields();
    setSaving(true);
    try {
      if (editingId !== undefined) {
        await updateRole({
          ...values,
          roleId: editingId,
          menuIds: checkedKeys,
        });
        message.success('修改成功');
      } else {
        await addRole({ ...values, menuIds: checkedKeys });
        message.success('新增成功');
      }
      setOpen(false);
      actionRef.current?.reload();
    } catch {
      // 业务错误已提示
    } finally {
      setSaving(false);
    }
  }, [checkedKeys, editingId, form]);

  const handleStatusChange = useCallback(
    async (row: SysRole, checked: boolean) => {
      const text = checked ? '启用' : '停用';
      Modal.confirm({
        title: 'Warning',
        content: `确认要"${text}""${row.roleName}"角色吗？`,
        okText: '确认',
        cancelText: '取消',
        onOk: async () => {
          await changeRoleStatus(row.roleId, checked ? '0' : '1');
          message.success(`${text}成功`);
          actionRef.current?.reload();
        },
      });
    },
    [],
  );

  const handleDelete = useCallback(async (row: SysRole) => {
    await delRole(row.roleId);
    message.success('删除成功');
    actionRef.current?.reloadAndRest?.();
  }, []);

  const columns: ProColumns<SysRole>[] = [
    { title: '角色编号', dataIndex: 'roleId', width: 100, search: false },
    { title: '角色名称', dataIndex: 'roleName', ellipsis: true },
    { title: '权限字符', dataIndex: 'roleKey', ellipsis: true },
    { title: '显示顺序', dataIndex: 'roleSort', width: 100, search: false },
    {
      title: '状态',
      dataIndex: 'status',
      width: 100,
      valueType: 'select',
      valueEnum: Object.fromEntries(
        STATUS_DICTS.map((d) => [d.value, { text: d.label }]),
      ),
      render: (_, row) => (
        <Switch
          checked={row.status === '0'}
          onChange={(checked) => handleStatusChange(row, checked)}
        />
      ),
    },
    {
      title: '创建时间',
      dataIndex: 'createTimeRange',
      valueType: 'dateRange',
      hideInTable: true,
      search: {
        transform: (value: string[]) => ({
          beginTime: value?.[0],
          endTime: value?.[1],
        }),
      },
    },
    {
      title: '创建时间',
      dataIndex: 'createTime',
      valueType: 'dateTime',
      width: 180,
      search: false,
    },
    {
      title: '操作',
      key: 'option',
      fixed: 'right',
      width: 130,
      search: false,
      render: (_, row) => (
        <Space split={<Divider type="vertical" />} size={0} wrap={false}>
          <Access accessible={access.hasPerm(PERMS.role.edit)}>
            <a onClick={() => handleUpdate(row)}>修改</a>
          </Access>
          <Access accessible={access.hasPerm(PERMS.role.del)}>
            <Popconfirm
              title={`是否确认删除角色编号为"${row.roleId}"的数据项？`}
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
      <ProTable<SysRole, RoleQuery>
        actionRef={actionRef}
        rowKey="roleId"
        columns={columns}
        scroll={{ x: 1100 }}
        request={async (params) => {
          const raw = params as Record<string, unknown>;
          const res = await listRole({
            pageNum: params.current ?? 1,
            pageSize: params.pageSize ?? 10,
            roleName: (raw.roleName as string) || undefined,
            roleKey: (raw.roleKey as string) || undefined,
            status: (raw.status as string) || undefined,
            params:
              raw.beginTime || raw.endTime
                ? {
                    beginTime: raw.beginTime as string,
                    endTime: raw.endTime as string,
                  }
                : undefined,
          });
          return {
            data: res.records ?? [],
            total: res.total ?? 0,
            success: true,
          };
        }}
        toolBarRender={() => [
          <Access key="add" accessible={access.hasPerm(PERMS.role.add)}>
            <Button type="primary" icon={<PlusOutlined />} onClick={handleAdd}>
              新增
            </Button>
          </Access>,
        ]}
        // 查询条件默认全部展开（产品要求 2026-12，右上角仍可收起）
        search={{ labelWidth: 'auto', defaultCollapsed: false }}
        pagination={{ defaultPageSize: 10, showSizeChanger: true }}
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
        <Form<RoleFormValues> form={form} labelCol={{ span: 5 }}>
          <Form.Item
            name="roleName"
            label="角色名称"
            rules={[{ required: true, message: '角色名称不能为空' }]}
          >
            <Input placeholder="请输入角色名称" />
          </Form.Item>
          <Form.Item
            name="roleKey"
            label="权限字符"
            rules={[{ required: true, message: '权限字符不能为空' }]}
          >
            <Input placeholder="请输入权限字符" />
          </Form.Item>
          <Form.Item
            name="roleSort"
            label="角色顺序"
            rules={[{ required: true, message: '角色顺序不能为空' }]}
          >
            <InputNumber min={0} />
          </Form.Item>
          <Form.Item name="status" label="状态">
            <Radio.Group
              options={STATUS_DICTS.map((d) => ({
                label: d.label,
                value: d.value,
              }))}
            />
          </Form.Item>
          <Form.Item label="菜单权限">
            <Space size="large" wrap>
              <Checkbox
                checked={expandAll}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setExpandAll(checked);
                  setExpandedKeys(checked ? collectTreeKeys(menuTree) : []);
                }}
              >
                展开/折叠
              </Checkbox>
              <Checkbox
                checked={
                  checkedKeys.length > 0 &&
                  checkedKeys.length === collectTreeKeys(menuTree).length
                }
                onChange={(e) =>
                  setCheckedKeys(
                    e.target.checked ? collectTreeKeys(menuTree) : [],
                  )
                }
              >
                全选/全不选
              </Checkbox>
              <Checkbox
                checked={cascade}
                onChange={(e) => setCascade(e.target.checked)}
              >
                父子联动
              </Checkbox>
            </Space>
          </Form.Item>
          <Form.Item label=" ">
            <div
              style={{
                maxHeight: 300,
                overflow: 'auto',
                border: '1px solid #f0f0f0',
                padding: 8,
              }}
            >
              <Tree
                checkable
                selectable={false}
                treeData={menuTree as never}
                fieldNames={{ title: 'label', key: 'id', children: 'children' }}
                checkedKeys={checkedKeys}
                // 父子联动 = checkStrictly false（旧版语义一致）
                checkStrictly={!cascade}
                expandedKeys={expandedKeys}
                onExpand={(keys) => setExpandedKeys(keys)}
                onCheck={(checked) => {
                  const keys = Array.isArray(checked)
                    ? checked
                    : (checked.checked ?? []);
                  setCheckedKeys(keys.map(Number));
                }}
              />
            </div>
          </Form.Item>
          <Form.Item name="remark" label="备注">
            <Input.TextArea placeholder="请输入内容" rows={3} />
          </Form.Item>
        </Form>
      </Modal>
    </PageContainer>
  );
}

/** 递归收集树所有节点 id（全选/展开用） */
function collectTreeKeys(nodes: MenuTreeSelectNode[]): number[] {
  return nodes.flatMap((n) => [
    n.id,
    ...(n.children ? collectTreeKeys(n.children) : []),
  ]);
}
