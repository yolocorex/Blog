/*
 * @Description: 单条操作审计日志详情抽屉（展示全量追踪元数据与脱敏请求入参 JSON 快照）
 */

import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { Button, Descriptions, Drawer, Empty, Spin, Tag, Typography, message } from 'antd';
import { CopyOutlined } from '@ant-design/icons';
import api from '@/api';
import type { OperationLogItem, OperationLogModule } from '@/api/services/operationLog/types';
import type { EntityId } from '@/types/app/common';
import { HTTP_METHOD_COLOR, MODULE_META, ROLE_META } from '../constants';
import styles from '../index.module.scss';

interface OperationLogDetailDrawerProps {
  open: boolean;
  logId: EntityId | null;
  onClose: () => void;
}

const OperationLogDetailDrawer = ({ open, logId, onClose }: OperationLogDetailDrawerProps) => {
  const [loading, setLoading] = useState(false);
  const [detail, setDetail] = useState<OperationLogItem | null>(null);

  useEffect(() => {
    if (!open || !logId) {
      setDetail(null);
      return;
    }

    let cancelled = false;
    setLoading(true);

    api.operationLogApi
      .getOperationLogById(logId)
      .then((res) => {
        if (!cancelled) {
          setDetail(res.data);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setDetail(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [open, logId]);

  const formattedParams = useMemo(() => {
    if (!detail?.requestParams) return '';
    try {
      return JSON.stringify(detail.requestParams, null, 2);
    } catch {
      return String(detail.requestParams);
    }
  }, [detail]);

  const copyText = useCallback(async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      message.success(`已复制${label}`);
    } catch {
      message.warning('当前环境不支持自动复制，请手动选择复制');
    }
  }, []);

  const moduleMeta = detail ? MODULE_META[detail.module as OperationLogModule] : undefined;
  const roleMeta =
    detail && detail.operatorRole !== null ? ROLE_META[detail.operatorRole] : undefined;

  return (
    <Drawer
      title="操作审计日志详情"
      open={open}
      onClose={onClose}
      width="min(680px, 100vw)"
      destroyOnHidden
    >
      <Spin spinning={loading}>
        {detail ? (
          <div className={styles.drawerBody}>
            <Descriptions bordered size="small" column={{ xs: 1, sm: 2 }}>
              <Descriptions.Item label="日志 ID" span={2}>
                <span className={styles.copyableId}>
                  <Typography.Text code>{detail.id}</Typography.Text>
                  <Button
                    type="text"
                    size="small"
                    icon={<CopyOutlined />}
                    aria-label="复制日志 ID"
                    onClick={() => void copyText(detail.id, '日志 ID')}
                  />
                </span>
              </Descriptions.Item>

              <Descriptions.Item label="链路 RequestId" span={2}>
                <span className={styles.copyableId}>
                  <Typography.Text code>{detail.requestId || '-'}</Typography.Text>
                  {detail.requestId && (
                    <Button
                      type="text"
                      size="small"
                      icon={<CopyOutlined />}
                      aria-label="复制 RequestId"
                      onClick={() => void copyText(detail.requestId, 'RequestId')}
                    />
                  )}
                </span>
              </Descriptions.Item>

              <Descriptions.Item label="操作人">
                <span>{detail.operatorName}</span>{' '}
                {roleMeta && <Tag color={roleMeta.color}>{roleMeta.label}</Tag>}
              </Descriptions.Item>

              <Descriptions.Item label="操作人 ID">
                {detail.operatorId ? (
                  <Typography.Text code>{detail.operatorId}</Typography.Text>
                ) : (
                  '-'
                )}
              </Descriptions.Item>

              <Descriptions.Item label="业务模块">
                <Tag color={moduleMeta?.color || 'default'}>
                  {moduleMeta?.label || detail.module}
                </Tag>
              </Descriptions.Item>

              <Descriptions.Item label="动作标识">
                <Typography.Text code>{detail.action}</Typography.Text>
              </Descriptions.Item>

              <Descriptions.Item label="操作描述" span={2}>
                {detail.description || '-'}
              </Descriptions.Item>

              <Descriptions.Item label="目标资源类型">{detail.targetType || '-'}</Descriptions.Item>

              <Descriptions.Item label="目标资源 ID">
                {detail.targetId ? <Typography.Text code>{detail.targetId}</Typography.Text> : '-'}
              </Descriptions.Item>

              <Descriptions.Item label="请求接口" span={2}>
                <Tag color={HTTP_METHOD_COLOR[detail.httpMethod] || 'default'}>
                  {detail.httpMethod}
                </Tag>
                <Typography.Text code>{detail.requestPath}</Typography.Text>
              </Descriptions.Item>

              <Descriptions.Item label="执行状态">
                {detail.status === 1 ? (
                  <Tag color="success">成功</Tag>
                ) : (
                  <Tag color="error">失败 {detail.errorCode ? `(${detail.errorCode})` : ''}</Tag>
                )}
              </Descriptions.Item>

              <Descriptions.Item label="耗时">
                <span className={detail.durationMs >= 500 ? styles.durationSlow : undefined}>
                  {detail.durationMs} ms
                </span>
              </Descriptions.Item>

              {detail.status === 0 && (
                <Descriptions.Item label="失败原因" span={2}>
                  <Typography.Text type="danger">{detail.errorMessage || '-'}</Typography.Text>
                </Descriptions.Item>
              )}

              <Descriptions.Item label="客户端 IP">{detail.ip || '-'}</Descriptions.Item>

              <Descriptions.Item label="操作时间">{detail.createdAt}</Descriptions.Item>

              <Descriptions.Item label="User-Agent" span={2}>
                <Typography.Text style={{ wordBreak: 'break-all' }}>
                  {detail.userAgent || '-'}
                </Typography.Text>
              </Descriptions.Item>
            </Descriptions>

            <div>
              <div className={styles.drawerSectionHeader}>
                <span>请求入参快照（已自动脱敏）</span>
                {formattedParams && (
                  <Button
                    size="small"
                    icon={<CopyOutlined />}
                    onClick={() => void copyText(formattedParams, '入参 JSON')}
                  >
                    复制 JSON
                  </Button>
                )}
              </div>

              {formattedParams ? (
                <pre className={styles.jsonBlock}>{formattedParams}</pre>
              ) : (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="本次请求无附加参数" />
              )}
            </div>
          </div>
        ) : (
          !loading && <Empty description="未找到该条操作日志" />
        )}
      </Spin>
    </Drawer>
  );
};

export default memo(OperationLogDetailDrawer);
