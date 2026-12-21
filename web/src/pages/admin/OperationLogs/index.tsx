/*
 * @Description: 超级管理员操作审计日志查询与归档清理页面（复用 AdvancedForm + useAdminTable）
 */

import { useCallback, useMemo, useRef, useState } from 'react';
import { Button, Table, Tag, Tooltip } from 'antd';
import { ClearOutlined, EyeOutlined, ReloadOutlined } from '@ant-design/icons';
import type { TableColumnsType } from 'antd';
import AdvancedForm from '@/components/DynamicForm/AdvancedForm';
import type { AdvancedFormItem, DynamicFormRef } from '@/components/DynamicForm/types';
import { useAdminTable } from '@/hooks/useAdminTable';
import api from '@/api';
import type {
  OperationLogItem,
  OperationLogModule,
  OperationLogStatus
} from '@/api/services/operationLog/types';
import type { EntityId } from '@/types/app/common';
import {
  formatYmdToIsoDate,
  HTTP_METHOD_COLOR,
  MODULE_META,
  MODULE_OPTIONS,
  ROLE_META,
  STATUS_OPTIONS
} from './constants';
import OperationLogDetailDrawer from './components/OperationLogDetailDrawer';
import PruneLogsModal from './components/PruneLogsModal';
import styles from './index.module.scss';

interface SearchFormValues {
  keyword?: string;
  module?: string;
  status?: OperationLogStatus;
  requestId?: string;
  dateRange?: string[];
}

const SEARCH_OPTIONS: AdvancedFormItem[] = [
  {
    label: '关键词',
    name: 'keyword',
    type: 'input',
    labelCol: 6,
    wrapperCol: 18
  },
  {
    label: '业务模块',
    name: 'module',
    type: 'select',
    options: MODULE_OPTIONS,
    labelCol: 6,
    wrapperCol: 18
  },
  {
    label: '执行结果',
    name: 'status',
    type: 'select',
    options: STATUS_OPTIONS,
    labelCol: 6,
    wrapperCol: 18
  },
  {
    label: '链路 ID',
    name: 'requestId',
    type: 'input',
    labelCol: 6,
    wrapperCol: 18
  },
  {
    label: '操作时间',
    name: 'dateRange',
    type: 'rangePicker',
    labelCol: 6,
    wrapperCol: 18
  }
];

const OperationLogs = () => {
  const searchFormRef = useRef<DynamicFormRef<SearchFormValues>>(null);
  const [activeLogId, setActiveLogId] = useState<EntityId | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [pruneModalOpen, setPruneModalOpen] = useState(false);

  const fetcher = useCallback(
    async (values: Partial<SearchFormValues> & { pageNum: number; pageSize: number }) => {
      const { keyword, module, status, requestId, dateRange, pageNum, pageSize } = values;
      const startDate = formatYmdToIsoDate(dateRange?.[0]);
      const endDate = formatYmdToIsoDate(dateRange?.[1]);

      const res = await api.operationLogApi.getOperationLogs({
        keyword: keyword?.trim() || undefined,
        module: module || undefined,
        status,
        requestId: requestId?.trim() || undefined,
        startDate,
        endDate,
        pageNum,
        pageSize
      });

      return { list: res.data.list, total: res.data.total };
    },
    []
  );

  const { dataSource, loading, tablePagination, handleSearch, handleTableChange, reload } =
    useAdminTable<OperationLogItem, SearchFormValues>({
      fetcher,
      defaultPageSize: 20
    });

  const handleOpenDetail = useCallback((id: EntityId) => {
    setActiveLogId(id);
    setDrawerOpen(true);
  }, []);

  const handleCloseDetail = useCallback(() => {
    setDrawerOpen(false);
  }, []);

  const handlePruneSuccess = useCallback(() => {
    setPruneModalOpen(false);
    reload(true);
  }, [reload]);

  const columns = useMemo<TableColumnsType<OperationLogItem>>(
    () => [
      {
        title: '操作时间',
        dataIndex: 'createdAt',
        width: 170,
        align: 'center'
      },
      {
        title: '操作人',
        dataIndex: 'operatorName',
        width: 160,
        align: 'center',
        render: (name: string, record) => {
          const roleMeta = record.operatorRole !== null ? ROLE_META[record.operatorRole] : null;
          return (
            <span className={styles.operatorCell}>
              <span>{name}</span>
              {roleMeta && <Tag color={roleMeta.color}>{roleMeta.label}</Tag>}
            </span>
          );
        }
      },
      {
        title: '业务模块',
        dataIndex: 'module',
        width: 110,
        align: 'center',
        render: (mod: string) => {
          const meta = MODULE_META[mod as OperationLogModule];
          return <Tag color={meta?.color || 'default'}>{meta?.label || mod}</Tag>;
        }
      },
      {
        title: '操作内容',
        dataIndex: 'description',
        width: 200,
        render: (desc: string, record) => (
          <div className={styles.actionMeta}>
            <span>{desc || '-'}</span>
            <span className={styles.actionCode}>{record.action}</span>
          </div>
        )
      },
      {
        title: '请求接口',
        dataIndex: 'requestPath',
        width: 260,
        render: (path: string, record) => (
          <Tooltip title={`${record.httpMethod} ${path}`}>
            <span className={styles.pathCell}>
              <Tag color={HTTP_METHOD_COLOR[record.httpMethod] || 'default'}>
                {record.httpMethod}
              </Tag>
              <span className={styles.monoText}>{path}</span>
            </span>
          </Tooltip>
        )
      },
      {
        title: '执行结果',
        dataIndex: 'status',
        width: 130,
        align: 'center',
        render: (status: OperationLogStatus, record) =>
          status === 1 ? (
            <Tag color="success">成功</Tag>
          ) : (
            <Tooltip title={record.errorMessage || '执行失败'}>
              <Tag color="error">失败 {record.errorCode ? `(${record.errorCode})` : ''}</Tag>
            </Tooltip>
          )
      },
      {
        title: '耗时',
        dataIndex: 'durationMs',
        width: 90,
        align: 'center',
        render: (ms: number) => (
          <span className={ms >= 500 ? styles.durationSlow : undefined}>{ms} ms</span>
        )
      },
      {
        title: '客户端 IP',
        dataIndex: 'ip',
        width: 140,
        align: 'center',
        render: (ip: string) => <span className={styles.monoText}>{ip || '-'}</span>
      },
      {
        title: '操作',
        dataIndex: 'actionBtn',
        width: 90,
        align: 'center',
        fixed: 'right',
        render: (_, record) => (
          <Tooltip title="查看脱敏入参与完整链路详情">
            <Button
              type="link"
              size="small"
              icon={<EyeOutlined />}
              onClick={() => handleOpenDetail(record.id)}
            >
              详情
            </Button>
          </Tooltip>
        )
      }
    ],
    [handleOpenDetail]
  );

  return (
    <div className={styles.container}>
      <AdvancedForm<SearchFormValues>
        formItems={SEARCH_OPTIONS}
        handleSubmit={handleSearch}
        showFooter
        ref={searchFormRef}
      />

      <div className={styles.tableCard}>
        <div className={styles.toolbar}>
          <span className={styles.toolbarTitle}>操作审计日志列表</span>
          <div className={styles.toolbarActions}>
            <Button icon={<ReloadOutlined />} onClick={() => reload(false)}>
              刷新列表
            </Button>
            <Button danger icon={<ClearOutlined />} onClick={() => setPruneModalOpen(true)}>
              归档清理
            </Button>
          </div>
        </div>

        <Table<OperationLogItem>
          rowKey="id"
          columns={columns}
          dataSource={dataSource}
          scroll={{ x: 'max-content' }}
          loading={loading}
          pagination={tablePagination}
          onChange={handleTableChange}
        />
      </div>

      <OperationLogDetailDrawer open={drawerOpen} logId={activeLogId} onClose={handleCloseDetail} />

      <PruneLogsModal
        open={pruneModalOpen}
        onCancel={() => setPruneModalOpen(false)}
        onSuccess={handlePruneSuccess}
      />
    </div>
  );
};

export default OperationLogs;
