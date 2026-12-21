/*
 * @Description: 超级管理员 RBAC 角色权限管理页面（角色 CRUD + 菜单路由树可视化勾选授权，兼容 H5）
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Button,
  Drawer,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  Tree,
  message
} from 'antd';
import type { DataNode } from 'antd/es/tree';
import type { TableColumnsType } from 'antd';
import {
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined
} from '@ant-design/icons';
import api from '@/api';
import type { RoleItem, RolePayload } from '@/api/services/role';
import type { EntityId, RouteItem } from '@/types/app/common';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { setPhase } from '@/store/modules/user';
import { useResponsive } from '@/hooks/useResponsive';
import { buildRouteTree } from '@/utils/menuTree';
import styles from './index.module.scss';

const TYPE_GROUP_LABEL: Record<string, string> = {
  admin: '后台管理菜单',
  header: '前台顶栏导航',
  normal: '前台个人页面',
  category: '文章分类路由'
};

function mapRoutesToDataNodes(nodes: RouteItem[]): DataNode[] {
  return nodes.map((route) => ({
    key: route.id,
    title: (
      <span className={styles.permNode}>
        <span>{route.meta?.title || route.name}</span>
        {route.nodeType === 'directory' && <Tag color="purple">目录</Tag>}
        {route.permissionCode && <Tag color="blue">{route.permissionCode}</Tag>}
        {!route.isEnabled && <Tag color="default">已停用</Tag>}
      </span>
    ),
    children: route.children ? mapRoutesToDataNodes(route.children) : undefined
  }));
}

function buildPermissionTree(routes: RouteItem[]): DataNode[] {
  const groups = new Map<string, RouteItem[]>();
  for (const r of routes) {
    const t = r.meta?.type || 'normal';
    if (!groups.has(t)) groups.set(t, []);
    groups.get(t)!.push(r);
  }

  return ['admin', 'header', 'normal', 'category']
    .filter((t) => groups.has(t))
    .map((typeKey) => {
      const nested = buildRouteTree(groups.get(typeKey) || []);
      return {
        key: `group:${typeKey}`,
        title: <strong>{TYPE_GROUP_LABEL[typeKey] || typeKey}</strong>,
        selectable: false,
        children: mapRoutesToDataNodes(nested)
      };
    });
}

const Roles = () => {
  const dispatch = useAppDispatch();
  const { roleId: currentRoleId } = useAppSelector((state) => state.userInfo);
  const { isMobile, modalWidth, drawerWidth } = useResponsive();

  const [roles, setRoles] = useState<RoleItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [keyword, setKeyword] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<RoleItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm<RolePayload>();

  const [permDrawerOpen, setPermDrawerOpen] = useState(false);
  const [permRole, setPermRole] = useState<RoleItem | null>(null);
  const [allRoutes, setAllRoutes] = useState<RouteItem[]>([]);
  const [checkedKeys, setCheckedKeys] = useState<string[]>([]);
  const [permLoading, setPermLoading] = useState(false);
  const [permSaving, setPermSaving] = useState(false);

  const loadRoles = useCallback(async (kw?: string) => {
    setLoading(true);
    try {
      const res = await api.roleApi.getRoles({
        keyword: (kw ?? '').trim() || undefined
      });
      setRoles(res.data || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRoles('');
  }, [loadRoles]);

  const treeData = useMemo(() => buildPermissionTree(allRoutes), [allRoutes]);
  const allLeafRouteIds = useMemo(() => allRoutes.map((r) => String(r.id)), [allRoutes]);

  const openCreate = () => {
    setEditingRole(null);
    form.resetFields();
    form.setFieldsValue({ dataScope: 'SELF', isEnabled: true, sortOrder: 10, level: 5 });
    setModalOpen(true);
  };

  const openEdit = useCallback(
    (record: RoleItem) => {
      setEditingRole(record);
      form.setFieldsValue({
        code: record.code,
        name: record.name,
        level: record.level,
        dataScope: record.dataScope,
        description: record.description,
        isEnabled: record.isEnabled,
        sortOrder: record.sortOrder
      });
      setModalOpen(true);
    },
    [form]
  );

  const handleSaveRole = async () => {
    const values = await form.validateFields();
    setSaving(true);
    try {
      if (editingRole) {
        const res = await api.roleApi.updateRole(editingRole.id, values);
        message.success(res.message);
      } else {
        const res = await api.roleApi.createRole(values);
        message.success(res.message);
      }
      setModalOpen(false);
      await loadRoles(keyword);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteRole = useCallback(
    async (id: EntityId) => {
      const res = await api.roleApi.deleteRole(id);
      message.success(res.message);
      await loadRoles(keyword);
    },
    [keyword, loadRoles]
  );

  const openPermDrawer = useCallback(async (record: RoleItem) => {
    setPermRole(record);
    setPermDrawerOpen(true);
    setPermLoading(true);
    try {
      const [routesRes, roleRoutesRes] = await Promise.all([
        api.routeApi.getAdminRoutes({}),
        api.roleApi.getRoleRoutes(record.id)
      ]);
      setAllRoutes(routesRes.data || []);
      setCheckedKeys((roleRoutesRes.data?.routeIds || []).map(String));
    } finally {
      setPermLoading(false);
    }
  }, []);

  const handleSavePermissions = async () => {
    if (!permRole) return;
    const pureRouteIds = checkedKeys.filter((k) => !k.startsWith('group:'));
    setPermSaving(true);
    try {
      const res = await api.roleApi.updateRoleRoutes(permRole.id, pureRouteIds);
      message.success(res.message);
      setPermDrawerOpen(false);
      await loadRoles(keyword);
      // 若调整了当前登录用户所属角色，立即刷新动态侧栏与路由树
      if (currentRoleId && String(permRole.id) === String(currentRoleId)) {
        dispatch(setPhase({ phase: 'initializing' }));
      }
    } finally {
      setPermSaving(false);
    }
  };

  const columns = useMemo<TableColumnsType<RoleItem>>(
    () => [
      {
        title: '角色名称',
        dataIndex: 'name',
        render: (val: string, record) => (
          <Space size={6} wrap>
            <strong>{val}</strong>
            {record.isBuiltin && <Tag color="gold">内置</Tag>}
          </Space>
        )
      },
      {
        title: '角色编码',
        dataIndex: 'code',
        render: (val: string) => <Tag>{val}</Tag>
      },
      {
        title: '等级',
        dataIndex: 'level',
        align: 'center',
        width: 80
      },
      {
        title: '数据范围',
        dataIndex: 'dataScope',
        align: 'center',
        width: 110,
        render: (val: string) =>
          val === 'ALL' ? <Tag color="red">全量数据</Tag> : <Tag color="blue">仅本人</Tag>
      },
      {
        title: '用户数',
        dataIndex: 'userCount',
        align: 'center',
        width: 88
      },
      {
        title: '菜单权限数',
        dataIndex: 'routeCount',
        align: 'center',
        width: 108
      },
      {
        title: '状态',
        dataIndex: 'isEnabled',
        align: 'center',
        width: 90,
        render: (val: boolean) =>
          val ? <Tag color="success">启用</Tag> : <Tag color="default">停用</Tag>
      },
      {
        title: '操作',
        key: 'actions',
        fixed: 'right',
        width: 210,
        render: (_, record) => (
          <Space size={4} wrap>
            <Button
              type="link"
              size="small"
              icon={<SafetyCertificateOutlined />}
              onClick={() => void openPermDrawer(record)}
            >
              配置权限
            </Button>
            <Button
              type="link"
              size="small"
              icon={<EditOutlined />}
              onClick={() => openEdit(record)}
            >
              编辑
            </Button>
            {!record.isBuiltin && (
              <Popconfirm
                title="确认删除该自定义角色？"
                okText="删除"
                cancelText="取消"
                onConfirm={() => void handleDeleteRole(record.id)}
              >
                <Button type="link" size="small" danger icon={<DeleteOutlined />}>
                  删除
                </Button>
              </Popconfirm>
            )}
          </Space>
        )
      }
    ],
    [openPermDrawer, openEdit, handleDeleteRole]
  );

  return (
    <div className={styles.container}>
      <div className={styles.card}>
        <div className={styles.toolbar}>
          <div className={styles.toolbarLeft}>
            <Input.Search
              allowClear
              placeholder="搜索角色名称或编码"
              className={styles.searchInput}
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              onSearch={(val) => void loadRoles(val)}
            />
            <Button icon={<ReloadOutlined />} onClick={() => void loadRoles(keyword)}>
              刷新
            </Button>
          </div>
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            新增角色
          </Button>
        </div>

        <Table<RoleItem>
          rowKey="id"
          columns={columns}
          dataSource={roles}
          loading={loading}
          scroll={{ x: 'max-content' }}
          size={isMobile ? 'small' : 'middle'}
          pagination={{ pageSize: 10, simple: isMobile, hideOnSinglePage: true }}
        />
      </div>

      <Modal
        title={editingRole ? '编辑角色' : '新增自定义角色'}
        open={modalOpen}
        width={modalWidth(520)}
        onCancel={() => setModalOpen(false)}
        onOk={() => void handleSaveRole()}
        confirmLoading={saving}
        destroyOnHidden
      >
        <Form form={form} layout="vertical" style={{ marginTop: 12 }}>
          <Form.Item
            label="角色编码"
            name="code"
            rules={[
              { required: true, message: '请输入角色编码' },
              { pattern: /^[a-z][a-z0-9_]{1,31}$/, message: '仅支持小写字母、数字和下划线' }
            ]}
          >
            <Input disabled={Boolean(editingRole?.isBuiltin)} placeholder="如 editor" />
          </Form.Item>
          <Form.Item
            label="角色名称"
            name="name"
            rules={[{ required: true, message: '请输入角色名称' }]}
          >
            <Input placeholder="如 专栏编辑" />
          </Form.Item>
          <Form.Item
            label="权限等级（数值越小权限越高，不可重复）"
            name="level"
            rules={[{ required: true, message: '请输入等级数值' }]}
          >
            <InputNumber
              min={1}
              max={99}
              style={{ width: '100%' }}
              disabled={Boolean(editingRole?.isBuiltin)}
            />
          </Form.Item>
          <Form.Item label="默认数据范围" name="dataScope">
            <Select
              options={[
                { label: '全量数据（ALL）', value: 'ALL' },
                { label: '仅本人数据（SELF）', value: 'SELF' }
              ]}
            />
          </Form.Item>
          <Form.Item label="排序权重" name="sortOrder">
            <InputNumber min={0} max={9999} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item label="描述说明" name="description">
            <Input.TextArea rows={2} maxLength={255} />
          </Form.Item>
          <Form.Item label="启用状态" name="isEnabled" valuePropName="checked">
            <Switch
              disabled={editingRole?.code === 'super_admin'}
              checkedChildren="启用"
              unCheckedChildren="停用"
            />
          </Form.Item>
        </Form>
      </Modal>

      <Drawer
        title={`配置权限：${permRole?.name || ''}`}
        open={permDrawerOpen}
        width={drawerWidth(560)}
        onClose={() => setPermDrawerOpen(false)}
        extra={
          <Button type="primary" loading={permSaving} onClick={() => void handleSavePermissions()}>
            保存授权
          </Button>
        }
        destroyOnHidden
      >
        <div className={styles.treeActions}>
          <Space size={8} wrap>
            <Button size="small" onClick={() => setCheckedKeys(allLeafRouteIds)}>
              全选
            </Button>
            <Button size="small" onClick={() => setCheckedKeys([])}>
              清空
            </Button>
          </Space>
          <span>已选 {checkedKeys.filter((k) => !k.startsWith('group:')).length} 项</span>
        </div>

        <div className={styles.treeBox}>
          {!permLoading && (
            <Tree
              checkable
              defaultExpandAll
              treeData={treeData}
              checkedKeys={checkedKeys}
              onCheck={(keys) => {
                const list = Array.isArray(keys) ? keys : keys.checked;
                setCheckedKeys(list.map(String));
              }}
            />
          )}
        </div>
      </Drawer>
    </div>
  );
};

export default Roles;
