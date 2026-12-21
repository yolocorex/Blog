/*
 * @Description: 评论区 @用户 提及搜索选择弹窗（复用 dmApi.searchUsers，支持防抖实时搜索并插入 @用户名）
 */

import { memo, useEffect, useState } from 'react';
import { Avatar, Empty, Input, Popover, Spin } from 'antd';
import { SearchOutlined, UserOutlined } from '@ant-design/icons';
import api from '@/api';

interface MentionCandidate {
  id: string;
  username: string;
  avatar: string;
  bio?: string;
}

interface MentionPickerPopoverProps {
  onSelect: (username: string) => void;
  buttonClassName?: string;
  requireAuth?: () => boolean;
}

const MentionPickerPopover = ({
  onSelect,
  buttonClassName,
  requireAuth
}: MentionPickerPopoverProps) => {
  const [open, setOpen] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [loading, setLoading] = useState(false);
  const [users, setUsers] = useState<MentionCandidate[]>([]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setLoading(true);
      api.dmApi
        .searchDmUsers(keyword.trim(), 8)
        .then((res) => {
          if (!cancelled) {
            setUsers((res.data || []) as MentionCandidate[]);
          }
        })
        .catch(() => {
          if (!cancelled) setUsers([]);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 200);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, keyword]);

  const content = (
    <div style={{ width: 256 }}>
      <Input
        size="small"
        allowClear
        autoFocus
        prefix={<SearchOutlined />}
        placeholder="搜索要 @ 的用户名..."
        value={keyword}
        onChange={(e) => setKeyword(e.target.value)}
        style={{ marginBottom: 8 }}
      />
      <Spin spinning={loading}>
        {users.length === 0 ? (
          <Empty
            image={Empty.PRESENTED_IMAGE_SIMPLE}
            description={keyword.trim() ? '未找到匹配用户' : '暂无可提及用户'}
            style={{ margin: '12px 0' }}
          />
        ) : (
          <div
            style={{
              maxHeight: 220,
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: 4
            }}
          >
            {users.map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => {
                  onSelect(u.username);
                  setOpen(false);
                  setKeyword('');
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  width: '100%',
                  padding: '6px 8px',
                  textAlign: 'left',
                  background: 'transparent',
                  border: 'none',
                  borderRadius: 8,
                  cursor: 'pointer'
                }}
              >
                <Avatar
                  size={26}
                  src={u.avatar || undefined}
                  icon={<UserOutlined />}
                  style={{ flexShrink: 0, background: 'var(--yolo-accent)' }}
                />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div
                    style={{
                      fontSize: 13,
                      fontWeight: 600,
                      color: 'var(--yolo-text-primary)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    @{u.username}
                  </div>
                  {u.bio && (
                    <div
                      style={{
                        fontSize: 11,
                        color: 'var(--yolo-text-secondary)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap'
                      }}
                    >
                      {u.bio}
                    </div>
                  )}
                </div>
              </button>
            ))}
          </div>
        )}
      </Spin>
    </div>
  );

  return (
    <Popover
      content={content}
      trigger="click"
      open={open}
      onOpenChange={(nextOpen) => {
        if (nextOpen && requireAuth && !requireAuth()) return;
        setOpen(nextOpen);
      }}
      placement="topLeft"
      destroyOnHidden
    >
      <button type="button" className={buttonClassName} title="提及用户 (@)" aria-label="提及用户">
        <span style={{ fontWeight: 700, fontSize: 13 }}>@</span>
        <span>用户</span>
      </button>
    </Popover>
  );
};

export default memo(MentionPickerPopover);
