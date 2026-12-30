/**
 * 用户管理（ProTable 重写）。
 * 对齐旧版 src/views/system/user/index.vue 的全部行为：
 * - 查询：用户名称 / 手机号码 / 状态 / 创建时间范围(params.beginTime/endTime)
 * - 列表：userId / userName / nickName / phonenumber / status(开关+标签) / createTime
 * - 新增/修改：昵称、角色、手机号、邮箱、用户名+密码(仅新增)、性别、状态、备注
 * - 操作：修改 / 删除 / 重置密码（权限码为路径形式，<Access> 控制显隐）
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
  Modal,
  message,
  Popconfirm,
  Radio,
  Select,
  Space,
  Switch,
} from 'antd';
import React, { useCallback, useRef, useState } from 'react';

import { PERMS, SEX_DICTS, STATUS_DICTS } from '@/constants/dicts';
import {
  addUser,
  changeUserStatus,
  delUser,
  getRoleOptions,
  getUser,
  listUser,
  resetUserPwd,
  updateUser,
} from '@/services/system/user';
import type { RoleOption, SysUser, UserQuery } from '@/services/typings';

const defaultQuery: UserQuery = { pageNum: 1, pageSize: 10 };

interface UserFormValues extends Partial<SysUser> {
  roleIds?: number[];
}

const UserPage: React.FC = () => {
  const access = useAccess();
  const actionRef = useRef<ActionType>(null);
  const [form] = Form.useForm<UserFormValues>();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('添加用户');
  const [saving, setSaving] = useState(false);
  /** 当前编辑的用户 ID（undefined = 新增）。userId 不是表单字段，
   * validateFields 不会返回它 —— 必须独立跟踪，否则编辑会误走新增分支 */
  const [editingId, setEditingId] = useState<number | undefined>(undefined);
  const [roleOptions, setRoleOptions] = useState<RoleOption[]>([]);

  /** 打开新增表单（旧版默认密码 123456） */
  const handleAdd = useCallback(async () => {
    const roles = await getRoleOptions().catch(() => [] as RoleOption[]);
    setRoleOptions(roles);
    form.resetFields();
    form.setFieldsValue({ status: '0', password: '123456' });
    setEditingId(undefined);
    setTitle('添加用户');
    setOpen(true);
  }, [form]);

  /** 打开修改表单（详情返回 {user, roles, roleIds}） */
  const handleUpdate = useCallback(
    async (row: SysUser) => {
      const detail = await getUser(row.userId);
      setRoleOptions(detail.roles ?? []);
      form.resetFields();
      form.setFieldsValue({ ...detail.user, roleIds: detail.roleIds ?? [] });
      setEditingId(detail.user.userId);
      setTitle('修改用户');
      setOpen(true);
    },
    [form],
  );

  /** 提交（userName/password 仅新增时提交，与旧版 v-if 一致） */
  const handleSubmit = useCallback(async () => {
    const values = await form.validateFields();
    setSaving(true);
    try {
      if (editingId !== undefined) {
        // 后端要求 edit 必须携带 userName（实测缺失返回 400）；
        // userName 仅新增时渲染为 Form.Item，编辑态从表单 store 读取
        await updateUser({
          ...values,
          userId: editingId,
          userName: form.getFieldValue('userName'),
        });
        message.success('修改成功');
      } else {
        await addUser(values);
        message.success('新增成功');
      }
      setOpen(false);
      actionRef.current?.reload();
    } catch {
      // 业务错误（含表单校验）已由 unwrap/antd 提示
    } finally {
      setSaving(false);
    }
  }, [editingId, form]);

  /** 状态切换（确认后提交，取消/失败还原开关） */
  const handleStatusChange = useCallback(
    async (row: SysUser, checked: boolean) => {
      const nextStatus = checked ? '0' : '1';
      const text = checked ? '启用' : '停用';
      Modal.confirm({
        title: 'Warning',
        content: `确认要"${text}""${row.userName}"用户吗？`,
        okText: '确认',
        cancelText: '取消',
        onOk: async () => {
          await changeUserStatus(row.userId, nextStatus);
          message.success(`${text}成功`);
          actionRef.current?.reload();
        },
      });
    },
    [],
  );

  /** 重置密码（弹窗输入 5-20 位） */
  const handleResetPwd = useCallback((row: SysUser) => {
    let value = '';
    Modal.confirm({
      title: '提示',
      content: (
        <div style={{ marginTop: 12 }}>
          <div>{`请输入"${row.userName}"的新密码（5-20 位）`}</div>
          <Input.Password
            style={{ marginTop: 8 }}
            onChange={(e) => {
              value = e.target.value;
            }}
          />
        </div>
      ),
      okText: '确定',
      cancelText: '取消',
      onOk: async () => {
        if (value.length < 5 || value.length > 20) {
          message.error('用户密码长度必须介于 5 和 20 之间');
          return Promise.reject(new Error('invalid'));
        }
        await resetUserPwd(row.userId, value);
        message.success('修改成功');
      },
    });
  }, []);

  const handleDelete = useCallback(async (row: SysUser) => {
    await delUser(row.userId);
    message.success('删除成功');
    // 对齐旧版：删除后回到第一页重新查询
    actionRef.current?.reloadAndRest?.();
  }, []);

  const columns: ProColumns<SysUser>[] = [
    { title: '用户编号', dataIndex: 'userId', width: 100, search: false },
    { title: '用户名称', dataIndex: 'userName', ellipsis: true },
    { title: '用户昵称', dataIndex: 'nickName', ellipsis: true, search: false },
    { title: '手机号码', dataIndex: 'phonenumber', width: 140, search: false },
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
          checkedChildren="启用"
          unCheckedChildren="停用"
          onChange={(checked) => handleStatusChange(row, checked)}
        />
      ),
    },
    {
      title: '创建时间',
      dataIndex: 'createTime',
      valueType: 'dateTime',
      width: 180,
      search: false,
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
      title: '操作',
      key: 'option',
      fixed: 'right',
      width: 220,
      search: false,
      render: (_, row) => (
        <Space split={<Divider type="vertical" />} size={0} wrap={false}>
          <Access accessible={access.hasPerm(PERMS.user.edit)}>
            <a onClick={() => handleUpdate(row)}>修改</a>
          </Access>
          <Access accessible={access.hasPerm(PERMS.user.resetPwd)}>
            <a onClick={() => handleResetPwd(row)}>重置密码</a>
          </Access>
          <Access accessible={access.hasPerm(PERMS.user.del)}>
            <Popconfirm
              title={`是否确认删除用户编号为"${row.userId}"的数据项？`}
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
      <ProTable<SysUser, UserQuery>
        actionRef={actionRef}
        rowKey="userId"
        columns={columns}
        scroll={{ x: 1200 }}
        request={async (params) => {
          const raw = params as Record<string, unknown>;
          const next: UserQuery = {
            pageNum: params.current ?? 1,
            pageSize: params.pageSize ?? 10,
            userName: (params.userName as string) || undefined,
            phonenumber: (params.phonenumber as string) || undefined,
            status: (params.status as string) || undefined,
            // 创建时间范围 → RuoYi 风格 params.beginTime/endTime（对齐旧版 addDateRangeRuoyi）
            params:
              raw.beginTime || raw.endTime
                ? {
                    beginTime: raw.beginTime as string,
                    endTime: raw.endTime as string,
                  }
                : undefined,
          };
          const res = await listUser(next);
          return {
            data: res.records ?? [],
            total: res.total ?? 0,
            success: true,
          };
        }}
        toolBarRender={() => [
          <Access key="add" accessible={access.hasPerm(PERMS.user.add)}>
            <Button type="primary" icon={<PlusOutlined />} onClick={handleAdd}>
              新增
            </Button>
          </Access>,
        ]}
        // 查询条件默认全部展开（产品要求 2026-12，右上角仍可收起）
        search={{ labelWidth: 'auto', defaultCollapsed: false }}
        pagination={{
          defaultPageSize: defaultQuery.pageSize,
          showSizeChanger: true,
        }}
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
        <Form<UserFormValues>
          form={form}
          labelCol={{ span: 5 }}
          initialValues={{ status: '0' }}
        >
          <Form.Item
            name="nickName"
            label="用户昵称"
            rules={[{ required: true, message: '用户昵称不能为空' }]}
          >
            <Input placeholder="请输入用户昵称" maxLength={30} />
          </Form.Item>
          <Form.Item name="roleIds" label="角色">
            <Select
              mode="multiple"
              placeholder="请选择角色"
              options={roleOptions.map((r) => ({
                label: r.roleName,
                value: r.roleId,
              }))}
            />
          </Form.Item>
          <Form.Item
            name="phonenumber"
            label="手机号码"
            rules={[
              { pattern: /^1[3-9]\d{9}$/, message: '请输入正确的手机号码' },
            ]}
          >
            <Input placeholder="请输入手机号码" maxLength={11} />
          </Form.Item>
          <Form.Item
            name="email"
            label="邮箱"
            rules={[{ type: 'email', message: '请输入正确的邮箱地址' }]}
          >
            <Input placeholder="请输入邮箱" maxLength={50} />
          </Form.Item>
          <Form.Item
            noStyle
            shouldUpdate={(prev, cur) => prev.userId !== cur.userId}
          >
            {({ getFieldValue }) =>
              getFieldValue('userId') === undefined ? (
                <>
                  <Form.Item
                    name="userName"
                    label="用户名称"
                    rules={[
                      { required: true, message: '用户名称不能为空' },
                      {
                        pattern: /^[-_a-zA-Z0-9]*$/,
                        message: '只可以输入字母、数字、下划线及中划线',
                      },
                      {
                        min: 2,
                        max: 20,
                        message: '用户名称长度必须介于 2 和 20 之间',
                      },
                    ]}
                  >
                    <Input placeholder="请输入用户名称" maxLength={30} />
                  </Form.Item>
                  <Form.Item
                    name="password"
                    label="用户密码"
                    rules={[
                      { required: true, message: '用户密码不能为空' },
                      {
                        pattern: /^(?=.*[a-z])(?=.*[A-Z])[A-Za-z\d@$!%*?&]*$/,
                        message: '必须包含大小写字母',
                      },
                      {
                        min: 8,
                        max: 20,
                        message: '用户密码长度必须介于 8 和 20 之间',
                      },
                    ]}
                  >
                    <Input.Password
                      placeholder="请输入用户密码"
                      maxLength={20}
                    />
                  </Form.Item>
                </>
              ) : null
            }
          </Form.Item>
          <Form.Item name="sex" label="用户性别">
            <Select
              placeholder="请选择性别"
              options={SEX_DICTS.map((d) => ({
                label: d.label,
                value: d.value,
              }))}
            />
          </Form.Item>
          <Form.Item name="status" label="状态">
            <Radio.Group
              options={STATUS_DICTS.map((d) => ({
                label: d.label,
                value: d.value,
              }))}
            />
          </Form.Item>
          <Form.Item name="remark" label="备注">
            <Input.TextArea placeholder="请输入内容" rows={3} />
          </Form.Item>
        </Form>
      </Modal>
    </PageContainer>
  );
};

export default UserPage;
