/*
 * @Description: 历史操作审计日志归档清理弹窗（强制最小保留 30 天，二次确认防误操作）
 */

import { memo, useState } from 'react';
import { Alert, Button, InputNumber, Modal, Space, Typography, message } from 'antd';
import api from '@/api';
import { PRUNE_DAY_PRESETS } from '../constants';
import styles from '../index.module.scss';

interface PruneLogsModalProps {
  open: boolean;
  onCancel: () => void;
  onSuccess: () => void;
}

const PruneLogsModal = ({ open, onCancel, onSuccess }: PruneLogsModalProps) => {
  const [beforeDays, setBeforeDays] = useState<number>(90);
  const [submitting, setSubmitting] = useState(false);

  const handleConfirm = async () => {
    if (!Number.isInteger(beforeDays) || beforeDays < 30 || beforeDays > 3650) {
      message.warning('保留天数必须为 30 ~ 3650 之间的整数');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.operationLogApi.pruneOperationLogs({ beforeDays });
      message.success(
        `清理完成，共归档移除 ${res.data.deletedCount} 条 ${res.data.beforeDays} 天前的历史日志`
      );
      onSuccess();
    } catch {
      // HTTP 响应拦截器已统一提示错误文案
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title="归档清理历史操作日志"
      open={open}
      onCancel={onCancel}
      onOk={() => void handleConfirm()}
      okText="确认清理"
      cancelText="取消"
      okButtonProps={{ danger: true, loading: submitting }}
      destroyOnHidden
    >
      <div className={styles.pruneForm}>
        <Alert
          type="warning"
          showIcon
          message="高危操作提示"
          description="将永久删除早于指定保留天数的审计记录（系统强制至少保留最近 30 天），本次清理动作本身也将自动记入操作审计日志。"
        />

        <Space align="center">
          <Typography.Text>仅保留最近</Typography.Text>
          <InputNumber
            min={30}
            max={3650}
            precision={0}
            value={beforeDays}
            onChange={(value) => {
              if (typeof value === 'number') setBeforeDays(value);
            }}
            style={{ width: 120 }}
            aria-label="审计日志保留天数"
          />
          <Typography.Text>天内的操作日志（清理更早记录）</Typography.Text>
        </Space>

        <div className={styles.presetRow}>
          <span className={styles.presetLabel}>快捷选择：</span>
          {PRUNE_DAY_PRESETS.map((days) => (
            <Button
              key={days}
              size="small"
              type={beforeDays === days ? 'primary' : 'default'}
              onClick={() => setBeforeDays(days)}
            >
              {days} 天
            </Button>
          ))}
        </div>
      </div>
    </Modal>
  );
};

export default memo(PruneLogsModal);
