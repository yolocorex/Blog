/*
 * @Description: 超级管理员动态菜单与路由树管理页面（前后台均支持最多三级树结构、快捷添加子级、防越级 TreeSelect）
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Button,
  Drawer,
  Form,
  Input,
  InputNumber,
  Popconfirm,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  TreeSelect,
  message
} from 'antd';
import type { TableColumnsType } from 'antd';
import {
  ColumnHeightOutlined,
  DeleteOutlined,
  EditOutlined,
  FileOutlined,
  FolderOpenOutlined,
  PlusOutlined,
  ReloadOutlined,
  SubnodeOutlined
} from '@ant-design/icons';
import api from '@/api';
import type { RoutePayload } from '@/api/services/route';
import type { EntityId, RouteItem } from '@/types/app/common';
import { useAppDispatch } from '@/store/hooks';
import { setPhase } from '@/store/modules/user';
import { useResponsive } from '@/hooks/useResponsive';
import { analyzeSubtree, buildRouteTree, calcNodeDepthMap, MAX_MENU_DEPTH } from '@/utils/menuTree';
import styles from './index.module.scss';

const COMPONENT_OPTIONS = [
  { label: 'Directory（纯目录分组，不绑定页面）', value: 'Directory' },
  ...[
    'Dashboard',
    'Articles',
    'Categories',
    'Tags',
    'Users',
    'OperationLogs',
    'Roles',
    'Routes',
    'Dictionaries',
    'ApiDocs',
    'ArticleExplorer',
    'Profile',
    'Favorites',
    'Notify',
    'LifeNotes'
  ].map((name) => ({ label: name, value: name }))
];

const ICON_OPTIONS = [
  'HomeOutlined',
  'DashboardOutlined',
  'UserOutlined',
  'FileOutlined',
  'TagOutlined',
  'FolderOpenOutlined',
  'AuditOutlined',
  'SafetyCertificateOutlined',
  'ApartmentOutlined',
  'BookOutlined',
  'ApiOutlined',
  'SettingOutlined',
  'AppstoreOutlined',
  'StarOutlined'
].map((name) => ({ label: name, value: name }));

const TYPE_OPTIONS = [
  { label: '后台菜单 (/admin)', value: 'admin' },
  { label: '前台顶栏导航', value: 'header' },
  { label: '前台普通页面', value: 'normal' },
  { label: '文章分类路由', value: 'category' }
];

const TYPE_COLOR: Record<string, string> = {
  admin: 'blue',
  category: 'cyan',
  header: 'purple',
  normal: 'default'
};

interface RouteFormValues {
  title: string;
  icon?: string;
  type: 'category' | 'header' | 'normal' | 'admin';
  path: string;
  name: string;
  component: string;
  permissionCode?: string;
  nodeType: 'directory' | 'menu' | 'page' | 'button';
  parentId?: EntityId | null;
  sortOrder: number;
  isEnabled: boolean;
}

interface ParentTreeOption {
  title: string;
  value: string;
  disabled?: boolean;
  children?: ParentTreeOption[];
}

function collectExpandableKeys(nodes: RouteItem[]): string[] {
  const keys: string[] = [];
  const walk = (list: RouteItem[]) => {
    for (const item of list) {
      if (item.children && item.children.length > 0) {
        keys.push(String(item.id));
        walk(item.children);
      }
    }
  };
  walk(nodes);
  return keys;
}

const Routes = () => {
  const dispatch = useAppDispatch();
  const { isMobile, drawerWidth } = useResponsive();

  const [routes, setRoutes] = useState<RouteItem[]>([]);
  const [flatRoutes, setFlatRoutes] = useState<RouteItem[]>([]);
  const [expandedRowKeys, setExpandedRowKeys] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [typeFilter, setTypeFilter] = useState<string | undefined>(undefined);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<RouteItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm<RouteFormValues>();
  const watchedType = Form.useWatch('type', form);
  const watchedNodeType = Form.useWatch('nodeType', form);

  const loadRoutes = useCallback(async (kw?: string, tp?: string) => {
    setLoading(true);
    try {
      const [treeRes, flatRes] = await Promise.all([
        api.routeApi.getAdminRoutes({
          keyword: (kw ?? '').trim() || undefined,
          type: tp || undefined,
          asTree: true
        }),
        api.routeApi.getAdminRoutes({})
      ]);
      const treeData = treeRes.data || [];
      setRoutes(treeData);
      setExpandedRowKeys(collectExpandableKeys(treeData));
      setFlatRoutes(flatRes.data || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRoutes('', undefined);
  }, [loadRoutes]);

  const allExpandableKeys = useMemo(() => collectExpandableKeys(routes), [routes]);
  const isAllExpanded =
    allExpandableKeys.length > 0 && expandedRowKeys.length >= allExpandableKeys.length;

  const handleToggleExpandAll = useCallback(() => {
    setExpandedRowKeys(isAllExpanded ? [] : allExpandableKeys);
  }, [isAllExpanded, allExpandableKeys]);

  const depthMap = useMemo(() => calcNodeDepthMap(flatRoutes), [flatRoutes]);

  const refreshAppNavigation = useCallback(() => {
    dispatch(setPhase({ phase: 'initializing' }));
  }, [dispatch]);

  const openCreate = useCallback(
    (parent?: RouteItem) => {
      setEditing(null);
      form.resetFields();
      form.setFieldsValue({
        type: parent?.meta?.type || 'admin',
        nodeType: 'menu',
        component: parent?.meta?.type === 'header' ? 'LifeNotes' : 'Dashboard',
        parentId: parent ? parent.id : undefined,
        sortOrder: 20,
        isEnabled: true
      });
      setDrawerOpen(true);
    },
    [form]
  );

  const openEdit = useCallback(
    (record: RouteItem) => {
      setEditing(record);
      form.setFieldsValue({
        title: record.meta?.title || '',
        icon: record.meta?.icon || undefined,
        type: record.meta?.type || 'admin',
        path: record.path,
        name: record.name,
        component: String(record.component || 'Dashboard'),
        permissionCode: record.permissionCode || undefined,
        nodeType: record.nodeType || 'menu',
        parentId: record.parentId || undefined,
        sortOrder: record.sortOrder ?? 0,
        isEnabled: record.isEnabled ?? true
      });
      setDrawerOpen(true);
    },
    [form]
  );

  const handleSave = async () => {
    const values = await form.validateFields();
    const isDir = values.nodeType === 'directory';
    const payload: RoutePayload = {
      path: values.path.trim(),
      name: values.name.trim(),
      component: isDir ? 'Directory' : values.component,
      permissionCode: values.permissionCode?.trim() || null,
      nodeType: values.nodeType,
      parentId: values.parentId || null,
      sortOrder: values.sortOrder ?? 0,
      isEnabled: values.isEnabled,
      meta: {
        title: values.title.trim(),
        icon: values.icon || '',
        type: values.type
      }
    };
    setSaving(true);
    try {
      if (editing) {
        const res = await api.routeApi.updateRoute(editing.id, payload);
        message.success(res.message);
      } else {
        const res = await api.routeApi.createRoute(payload);
        message.success(res.message);
      }
      setDrawerOpen(false);
      await loadRoutes(keyword, typeFilter);
      refreshAppNavigation();
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = useCallback(
    async (record: RouteItem, checked: boolean) => {
      const res = await api.routeApi.toggleRouteStatus(record.id, checked);
      message.success(res.message);
      await loadRoutes(keyword, typeFilter);
      refreshAppNavigation();
    },
    [keyword, typeFilter, loadRoutes, refreshAppNavigation]
  );

  const handleDelete = useCallback(
    async (id: EntityId) => {
      const res = await api.routeApi.deleteRoute(id);
      message.success(res.message);
      await loadRoutes(keyword, typeFilter);
      refreshAppNavigation();
    },
    [keyword, typeFilter, loadRoutes, refreshAppNavigation]
  );

  // 构建同类型父级 TreeSelect：自动置灰自身、子孙节点以及会导致总层级 > 3 的节点
  const parentTreeData = useMemo<ParentTreeOption[]>(() => {
    const activeType = watchedType || 'admin';
    const sameTypeFlat = flatRoutes.filter((r) => r.meta?.type === activeType);
    const { descendants, subtreeHeight } = analyzeSubtree(flatRoutes, editing?.id);
    const tree = buildRouteTree(sameTypeFlat, MAX_MENU_DEPTH);

    const mapNodes = (nodes: RouteItem[]): ParentTreeOption[] =>
      nodes.map((n) => {
        const id = String(n.id);
        const d = depthMap.get(id) ?? 1;
        const isSelfOrChild = Boolean(
          editing && (id === String(editing.id) || descendants.has(id))
        );
        const exceedsMax = d + subtreeHeight > MAX_MENU_DEPTH;
        const disabled = isSelfOrChild || exceedsMax;
        const suffix = isSelfOrChild
          ? '（自身/子级不可选）'
          : exceedsMax
            ? `（第 ${d} 级，已达三级上限）`
            : `（第 ${d} 级）`;

        return {
          title: `${n.meta?.title || n.name} ${suffix}`,
          value: id,
          disabled,
          children: n.children ? mapNodes(n.children) : undefined
        };
      });

    return mapNodes(tree);
  }, [flatRoutes, watchedType, editing, depthMap]);

  const columns = useMemo<TableColumnsType<RouteItem>>(
    () => [
      {
        title: '菜单标题（树形层级）',
        dataIndex: ['meta', 'title'],
        render: (val: string, record) => {
          const depth = depthMap.get(String(record.id)) ?? 1;
          const isDirectory =
            record.nodeType === 'directory' ||
            String(record.component) === 'Directory' ||
            Boolean(record.children && record.children.length > 0);
          const levelColor = depth === 1 ? 'blue' : depth === 2 ? 'geekblue' : 'purple';
          return (
            <Space size={6} wrap>
              {isDirectory ? (
                <FolderOpenOutlined style={{ color: 'var(--yolo-accent)' }} />
              ) : (
                <FileOutlined style={{ color: 'var(--yolo-text-secondary)' }} />
              )}
              <strong>{val}</strong>
              <Tag color={levelColor}>{isDirectory ? `${depth}级目录` : `${depth}级`}</Tag>
              {record.isBuiltin && <Tag color="gold">内置</Tag>}
              {record.categoryId && <Tag color="cyan">分类联动</Tag>}
            </Space>
          );
        }
      },
      {
        title: '路径',
        dataIndex: 'path',
        render: (val: string) => <Tag>{val}</Tag>
      },
      {
        title: '归属端',
        dataIndex: ['meta', 'type'],
        align: 'center',
        width: 100,
        render: (val: string) => <Tag color={TYPE_COLOR[val] || 'default'}>{val}</Tag>
      },
      {
        title: '映射组件',
        dataIndex: 'component',
        width: 140
      },
      {
        title: '权限编码',
        dataIndex: 'permissionCode',
        width: 150,
        render: (val?: string | null) => (val ? <Tag color="blue">{val}</Tag> : '-')
      },
      {
        title: '排序',
        dataIndex: 'sortOrder',
        align: 'center',
        width: 72
      },
      {
        title: '启用',
        dataIndex: 'isEnabled',
        align: 'center',
        width: 84,
        render: (val: boolean, record) => (
          <Switch
            size="small"
            checked={Boolean(val)}
            onChange={(checked) => void handleToggle(record, checked)}
          />
        )
      },
      {
        title: '操作',
        key: 'actions',
        fixed: 'right',
        width: 210,
        render: (_, record) => {
          const depth = depthMap.get(String(record.id)) ?? 1;
          return (
            <Space size={2} wrap>
              {depth < MAX_MENU_DEPTH && !record.categoryId && (
                <Button
                  type="link"
                  size="small"
                  icon={<SubnodeOutlined />}
                  onClick={() => openCreate(record)}
                >
                  子菜单
                </Button>
              )}
              <Button
                type="link"
                size="small"
                icon={<EditOutlined />}
                onClick={() => openEdit(record)}
              >
                编辑
              </Button>
              {!record.isBuiltin && !record.categoryId && (
                <Popconfirm
                  title="确认删除该菜单？"
                  okText="删除"
                  cancelText="取消"
                  onConfirm={() => void handleDelete(record.id)}
                >
                  <Button type="link" size="small" danger icon={<DeleteOutlined />}>
                    删除
                  </Button>
                </Popconfirm>
              )}
            </Space>
          );
        }
      }
    ],
    [depthMap, handleToggle, openCreate, openEdit, handleDelete]
  );

  return (
    <div className={styles.container}>
      <div className={styles.card}>
        <div className={styles.toolbar}>
          <div className={styles.toolbarLeft}>
            <Input.Search
              allowClear
              placeholder="搜索标题/路径/权限码"
              className={styles.searchInput}
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              onSearch={(val) => void loadRoutes(val, typeFilter)}
            />
            <Select
              allowClear
              placeholder="全部归属端"
              className={styles.filterControl}
              options={TYPE_OPTIONS}
              value={typeFilter}
              onChange={(val) => {
                setTypeFilter(val);
                void loadRoutes(keyword, val);
              }}
            />
            <Button icon={<ReloadOutlined />} onClick={() => void loadRoutes(keyword, typeFilter)}>
              刷新
            </Button>
            {allExpandableKeys.length > 0 && (
              <Button icon={<ColumnHeightOutlined />} onClick={handleToggleExpandAll}>
                {isAllExpanded ? '全部折叠' : '全部展开'}
              </Button>
            )}
          </div>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => openCreate()}>
            新增菜单路由
          </Button>
        </div>

        <Table<RouteItem>
          rowKey="id"
          columns={columns}
          dataSource={routes}
          loading={loading}
          scroll={{ x: 'max-content' }}
          size={isMobile ? 'small' : 'middle'}
          pagination={false}
          indentSize={24}
          expandable={{
            expandedRowKeys,
            onExpandedRowsChange: (keys) => setExpandedRowKeys(keys.map(String))
          }}
        />
      </div>

      <Drawer
        title={editing ? '编辑菜单路由' : '新增菜单路由（前后台通用，最多三级）'}
        open={drawerOpen}
        width={drawerWidth(540)}
        onClose={() => setDrawerOpen(false)}
        extra={
          <Button type="primary" loading={saving} onClick={() => void handleSave()}>
            保存
          </Button>
        }
        destroyOnHidden
      >
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message="支持前台与后台菜单树结构，层级最多 3 级（一级根菜单 → 二级子菜单 → 三级菜单）。"
        />
        <Form form={form} layout="vertical">
          <Form.Item label="归属端 / 菜单类型" name="type" rules={[{ required: true }]}>
            <Select
              options={TYPE_OPTIONS}
              onChange={() => {
                form.setFieldValue('parentId', undefined);
              }}
            />
          </Form.Item>

          <Form.Item label="父级菜单（留空为一级顶级菜单，仅可选第 1~2 级）" name="parentId">
            <TreeSelect
              allowClear
              treeDefaultExpandAll
              treeData={parentTreeData}
              placeholder="顶级菜单（第 1 级）"
            />
          </Form.Item>

          <Form.Item label="节点形态" name="nodeType">
            <Select
              options={[
                { label: '菜单页面（menu）', value: 'menu' },
                { label: '目录分组（directory，仅展开子菜单）', value: 'directory' },
                { label: '隐藏子页（page）', value: 'page' },
                { label: '按钮权限（button）', value: 'button' }
              ]}
              onChange={(val) => {
                if (val === 'directory') {
                  form.setFieldValue('component', 'Directory');
                }
              }}
            />
          </Form.Item>

          <Form.Item
            label="菜单标题"
            name="title"
            rules={[{ required: true, message: '请输入菜单标题' }]}
          >
            <Input placeholder="如 系统管理 / 角色权限" />
          </Form.Item>
          <Form.Item
            label="路由路径（path）"
            name="path"
            rules={[{ required: true, message: '请输入路径' }]}
          >
            <Input placeholder="如 system 或 system/roles" />
          </Form.Item>
          <Form.Item
            label="路由唯一标识（name）"
            name="name"
            rules={[{ required: true, message: '请输入唯一名称' }]}
          >
            <Input placeholder="如 systemGroup" />
          </Form.Item>

          {watchedNodeType !== 'directory' && (
            <Form.Item
              label="前端映射组件（componentMap）"
              name="component"
              rules={[{ required: true, message: '请选择映射组件' }]}
            >
              <Select showSearch options={COMPONENT_OPTIONS} />
            </Form.Item>
          )}

          <Form.Item label="权限编码（可选，全局唯一）" name="permissionCode">
            <Input placeholder="如 admin:system" />
          </Form.Item>
          <Form.Item label="图标" name="icon">
            <Select allowClear showSearch options={ICON_OPTIONS} placeholder="选择图标" />
          </Form.Item>
          <Form.Item label="排序权重（越小越靠前）" name="sortOrder">
            <InputNumber min={0} max={9999} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item label="是否启用" name="isEnabled" valuePropName="checked">
            <Switch checkedChildren="启用" unCheckedChildren="停用" />
          </Form.Item>
        </Form>
      </Drawer>
    </div>
  );
};

export default Routes;
