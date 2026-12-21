/*
 * @Description: 超级管理员站内 API 接口文档页面（多维度组合搜索、模块分组/表格切换、OpenAPI 导出与在线调试）
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Button,
  Collapse,
  Empty,
  Input,
  Segmented,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  message
} from 'antd';
import type { TableColumnsType } from 'antd';
import {
  AppstoreOutlined,
  DownloadOutlined,
  ReloadOutlined,
  UnorderedListOutlined
} from '@ant-design/icons';
import api from '@/api';
import type { ApiAuthLevel, ApiEndpointDoc, ApiMethod, ApiModuleMeta } from '@/api/services/apiDoc';
import { useResponsive } from '@/hooks/useResponsive';
import ApiDetailDrawer from './components/ApiDetailDrawer';
import { AUTH_LEVEL_META, filterApiEndpoints, METHOD_COLOR } from './utils';
import styles from './index.module.scss';

const ALL_METHODS: ApiMethod[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];

const ApiDocs = () => {
  const { isMobile } = useResponsive();
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<ApiEndpointDoc[]>([]);
  const [modules, setModules] = useState<ApiModuleMeta[]>([]);

  const [keyword, setKeyword] = useState('');
  const [methods, setMethods] = useState<ApiMethod[]>([]);
  const [moduleFilter, setModuleFilter] = useState<string | undefined>(undefined);
  const [authFilter, setAuthFilter] = useState<ApiAuthLevel | undefined>(undefined);
  const [onlyAudit, setOnlyAudit] = useState(false);
  const [onlyRateLimited, setOnlyRateLimited] = useState(false);
  const [viewMode, setViewMode] = useState<'group' | 'table'>('group');

  const [activeDoc, setActiveDoc] = useState<ApiEndpointDoc | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.apiDocApi.getApiDocs();
      setItems(res.data?.items || []);
      setModules(res.data?.modules || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const filteredItems = useMemo(
    () =>
      filterApiEndpoints(items, {
        keyword,
        methods,
        module: moduleFilter,
        authLevel: authFilter,
        onlyAudit,
        onlyRateLimited
      }),
    [items, keyword, methods, moduleFilter, authFilter, onlyAudit, onlyRateLimited]
  );

  const stats = useMemo(() => {
    const publicCount = items.filter((i) => i.authLevel === 'public').length;
    const auditedCount = items.filter((i) => i.auditLogged).length;
    return {
      total: items.length,
      filtered: filteredItems.length,
      publicCount,
      auditedCount
    };
  }, [items, filteredItems]);

  const groupedItems = useMemo(() => {
    const map = new Map<string, { label: string; list: ApiEndpointDoc[] }>();
    for (const item of filteredItems) {
      if (!map.has(item.module)) {
        map.set(item.module, { label: item.moduleLabel, list: [] });
      }
      map.get(item.module)!.list.push(item);
    }
    return [...map.entries()];
  }, [filteredItems]);

  const toggleMethod = (m: ApiMethod) => {
    setMethods((prev) => (prev.includes(m) ? prev.filter((item) => item !== m) : [...prev, m]));
  };

  const resetFilters = () => {
    setKeyword('');
    setMethods([]);
    setModuleFilter(undefined);
    setAuthFilter(undefined);
    setOnlyAudit(false);
    setOnlyRateLimited(false);
  };

  const openDetail = useCallback((doc: ApiEndpointDoc) => {
    setActiveDoc(doc);
    setDrawerOpen(true);
  }, []);

  const handleExportOpenApi = async () => {
    const blob = await api.apiDocApi.downloadOpenApiSpec();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'yolo-blog-openapi.json';
    a.click();
    URL.revokeObjectURL(url);
    message.success('已导出 OpenAPI 3.0.3 JSON 文件');
  };

  const columns = useMemo<TableColumnsType<ApiEndpointDoc>>(
    () => [
      {
        title: '方法',
        dataIndex: 'method',
        width: 88,
        align: 'center',
        render: (val: ApiMethod) => <Tag color={METHOD_COLOR[val]}>{val}</Tag>
      },
      {
        title: '接口路径',
        dataIndex: 'path',
        render: (val: string) => <span className={styles.endpointPath}>{val}</span>
      },
      {
        title: '模块',
        dataIndex: 'moduleLabel',
        width: 100
      },
      {
        title: '说明',
        dataIndex: 'summary'
      },
      {
        title: '权限',
        dataIndex: 'authLevel',
        width: 96,
        align: 'center',
        render: (val: ApiAuthLevel) => (
          <Tag color={AUTH_LEVEL_META[val].color}>{AUTH_LEVEL_META[val].label}</Tag>
        )
      },
      {
        title: '治理标记',
        key: 'flags',
        width: 130,
        render: (_, record) => (
          <Space size={4} wrap>
            {record.auditLogged && <Tag color="purple">审计</Tag>}
            {record.rateLimited && <Tag color="orange">限流</Tag>}
          </Space>
        )
      },
      {
        title: '操作',
        key: 'action',
        fixed: 'right',
        width: 90,
        render: (_, record) => (
          <Button type="link" size="small" onClick={() => openDetail(record)}>
            详情/调试
          </Button>
        )
      }
    ],
    [openDetail]
  );

  return (
    <div className={styles.container}>
      <div className={styles.statsGrid}>
        <div className={styles.statCard}>
          <div className={styles.statLabel}>接口总数</div>
          <div className={styles.statValue}>{stats.total}</div>
        </div>
        <div className={styles.statCard}>
          <div className={styles.statLabel}>当前匹配</div>
          <div className={styles.statValue}>{stats.filtered}</div>
        </div>
        <div className={styles.statCard}>
          <div className={styles.statLabel}>公开接口</div>
          <div className={styles.statValue}>{stats.publicCount}</div>
        </div>
        <div className={styles.statCard}>
          <div className={styles.statLabel}>审计覆盖</div>
          <div className={styles.statValue}>{stats.auditedCount}</div>
        </div>
      </div>

      <div className={styles.card}>
        <div className={styles.filterRow}>
          <Input.Search
            allowClear
            className={styles.searchInput}
            placeholder="多维搜索：路径、标题、描述、参数名"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
          />
          <Select
            allowClear
            className={styles.filterSelect}
            placeholder="业务模块"
            value={moduleFilter}
            onChange={setModuleFilter}
            options={modules.map((m) => ({ label: `${m.label} (${m.count})`, value: m.code }))}
          />
          <Select
            allowClear
            className={styles.filterSelect}
            placeholder="访问权限"
            value={authFilter}
            onChange={setAuthFilter}
            options={(Object.keys(AUTH_LEVEL_META) as ApiAuthLevel[]).map((k) => ({
              label: AUTH_LEVEL_META[k].label,
              value: k
            }))}
          />
        </div>

        <div className={styles.methodRow}>
          <div className={styles.methodTags}>
            {ALL_METHODS.map((m) => {
              const active = methods.includes(m);
              return (
                <Tag
                  key={m}
                  className={styles.methodChip}
                  color={active ? METHOD_COLOR[m] : undefined}
                  onClick={() => toggleMethod(m)}
                >
                  {m}
                </Tag>
              );
            })}
            <Space size={6} style={{ marginLeft: 4 }}>
              <Switch size="small" checked={onlyAudit} onChange={setOnlyAudit} />
              <span style={{ fontSize: 12 }}>仅看审计</span>
            </Space>
            <Space size={6}>
              <Switch size="small" checked={onlyRateLimited} onChange={setOnlyRateLimited} />
              <span style={{ fontSize: 12 }}>仅看限流</span>
            </Space>
          </div>
          <Button size="small" onClick={resetFilters}>
            重置筛选
          </Button>
        </div>
      </div>

      <div className={styles.card}>
        <div className={styles.toolbar}>
          <Segmented
            value={viewMode}
            onChange={(v) => setViewMode(v as 'group' | 'table')}
            options={[
              { label: '按模块', value: 'group', icon: <AppstoreOutlined /> },
              { label: '表格视图', value: 'table', icon: <UnorderedListOutlined /> }
            ]}
          />
          <Space size={8} wrap>
            <Button icon={<ReloadOutlined />} onClick={() => void loadCatalog()}>
              刷新
            </Button>
            <Button
              type="primary"
              icon={<DownloadOutlined />}
              onClick={() => void handleExportOpenApi()}
            >
              导出 OpenAPI JSON
            </Button>
          </Space>
        </div>

        {filteredItems.length === 0 && !loading ? (
          <Empty description="未匹配到符合条件的 API 接口" />
        ) : viewMode === 'table' ? (
          <Table<ApiEndpointDoc>
            rowKey="id"
            loading={loading}
            columns={columns}
            dataSource={filteredItems}
            scroll={{ x: 'max-content' }}
            size={isMobile ? 'small' : 'middle'}
            pagination={{ pageSize: 15, simple: isMobile, hideOnSinglePage: true }}
          />
        ) : (
          <Collapse
            defaultActiveKey={groupedItems.map(([key]) => key)}
            items={groupedItems.map(([moduleKey, group]) => ({
              key: moduleKey,
              label: (
                <Space size={8}>
                  <strong>{group.label}</strong>
                  <Tag>{group.list.length}</Tag>
                </Space>
              ),
              children: group.list.map((doc) => (
                <div key={doc.id} className={styles.endpointRow} onClick={() => openDetail(doc)}>
                  <div className={styles.endpointMain}>
                    <Tag color={METHOD_COLOR[doc.method]}>{doc.method}</Tag>
                    <span className={styles.endpointPath}>{doc.path}</span>
                    <span className={styles.endpointSummary}>{doc.summary}</span>
                  </div>
                  <Space size={4} wrap>
                    <Tag color={AUTH_LEVEL_META[doc.authLevel].color}>
                      {AUTH_LEVEL_META[doc.authLevel].label}
                    </Tag>
                    {doc.auditLogged && <Tag color="purple">审计</Tag>}
                    {doc.rateLimited && <Tag color="orange">限流</Tag>}
                  </Space>
                </div>
              ))
            }))}
          />
        )}
      </div>

      <ApiDetailDrawer open={drawerOpen} doc={activeDoc} onClose={() => setDrawerOpen(false)} />
    </div>
  );
};

export default ApiDocs;
