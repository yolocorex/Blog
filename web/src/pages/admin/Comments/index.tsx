/*
 * @Description: 后台「评论管理」页面（检索、状态隐藏/恢复、一级评论置顶与删除，适配 PC 与 H5）
 */

import { useCallback, useEffect, useState } from 'react';
import {
  Button,
  Input,
  Popconfirm,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  Typography,
  message
} from 'antd';
import type { TableColumnsType } from 'antd';
import { DeleteOutlined, PushpinFilled, PushpinOutlined, ReloadOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import api from '@/api';
import type { AdminCommentItem } from '@/api/services/comment';
import { useResponsive } from '@/hooks/useResponsive';

const { Paragraph } = Typography;

const Comments = () => {
  const { isMobile } = useResponsive();
  const [list, setList] = useState<AdminCommentItem[]>([]);
  const [total, setTotal] = useState(0);
  const [pageNum, setPageNum] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [keyword, setKeyword] = useState('');
  const [statusFilter, setStatusFilter] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(false);

  const loadData = useCallback(
    async (page = pageNum, size = pageSize, kw = keyword, st = statusFilter) => {
      setLoading(true);
      try {
        const res = await api.commentApi.getAdminComments({
          pageNum: page,
          pageSize: size,
          keyword: kw.trim() || undefined,
          status: st
        });
        setList(res.data.list || []);
        setTotal(res.data.total || 0);
      } finally {
        setLoading(false);
      }
    },
    [pageNum, pageSize, keyword, statusFilter]
  );

  useEffect(() => {
    void loadData(1, pageSize, keyword, statusFilter);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleToggleStatus = async (record: AdminCommentItem, checked: boolean) => {
    const res = await api.commentApi.updateAdminCommentStatus(record.id, checked ? 1 : 0);
    message.success(res.message);
    await loadData(pageNum, pageSize, keyword, statusFilter);
  };

  const handleTogglePin = async (record: AdminCommentItem) => {
    const res = await api.commentApi.pinComment(record.id, !record.isTop);
    message.success(res.message);
    await loadData(pageNum, pageSize, keyword, statusFilter);
  };

  const handleDelete = async (record: AdminCommentItem) => {
    const res = await api.commentApi.deleteComment(record.id);
    message.success(res.message);
    await loadData(pageNum, pageSize, keyword, statusFilter);
  };

  const columns: TableColumnsType<AdminCommentItem> = [
    {
      title: '评论内容',
      dataIndex: 'content',
      width: 300,
      render: (val: string, record) => (
        <div>
          <Space size={4} style={{ marginBottom: 4 }}>
            <Tag color={record.level === 1 ? 'blue' : 'cyan'}>
              {record.level === 1 ? '一级主评' : '二级回复'}
            </Tag>
            {record.isTop && <Tag color="gold">置顶</Tag>}
          </Space>
          <Paragraph ellipsis={{ rows: 2, tooltip: val }} style={{ marginBottom: 0 }}>
            {val}
          </Paragraph>
        </div>
      )
    },
    {
      title: '所属文章',
      dataIndex: 'articleTitle',
      width: 200,
      ellipsis: true
    },
    {
      title: '评论用户',
      dataIndex: 'username',
      width: 120
    },
    {
      title: '点赞 / 回复',
      key: 'metrics',
      align: 'center',
      width: 110,
      render: (_, record) => `${record.likeCount} / ${record.replyCount}`
    },
    {
      title: '展示状态',
      dataIndex: 'status',
      align: 'center',
      width: 96,
      render: (val: number, record) => (
        <Switch
          size="small"
          checked={val === 1}
          checkedChildren="正常"
          unCheckedChildren="隐藏"
          onChange={(checked) => void handleToggleStatus(record, checked)}
        />
      )
    },
    {
      title: '发表时间',
      dataIndex: 'createdAt',
      width: 160,
      render: (val: string) => dayjs(val).format('YYYY-MM-DD HH:mm')
    },
    {
      title: '操作',
      key: 'actions',
      fixed: 'right',
      width: 170,
      render: (_, record) => (
        <Space size={4}>
          {record.level === 1 && (
            <Button
              type="link"
              size="small"
              icon={record.isTop ? <PushpinFilled /> : <PushpinOutlined />}
              onClick={() => void handleTogglePin(record)}
            >
              {record.isTop ? '取消置顶' : '置顶'}
            </Button>
          )}
          <Popconfirm
            title="确认删除该评论？"
            okText="删除"
            cancelText="取消"
            onConfirm={() => void handleDelete(record)}
          >
            <Button type="link" size="small" danger icon={<DeleteOutlined />}>
              删除
            </Button>
          </Popconfirm>
        </Space>
      )
    }
  ];

  return (
    <div className="article-management-main">
      <div className="article-function-buttons">
        <Input.Search
          allowClear
          placeholder="搜索评论内容..."
          style={{ width: isMobile ? '100%' : 240 }}
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          onSearch={(val) => {
            setPageNum(1);
            void loadData(1, pageSize, val, statusFilter);
          }}
        />
        <Select
          allowClear
          placeholder="全部状态"
          style={{ width: isMobile ? '100%' : 140 }}
          value={statusFilter}
          options={[
            { label: '正常展示', value: '1' },
            { label: '已隐藏', value: '0' }
          ]}
          onChange={(val) => {
            setStatusFilter(val);
            setPageNum(1);
            void loadData(1, pageSize, keyword, val);
          }}
        />
        <Button
          icon={<ReloadOutlined />}
          onClick={() => void loadData(pageNum, pageSize, keyword, statusFilter)}
        >
          刷新
        </Button>
      </div>

      <Table<AdminCommentItem>
        rowKey="id"
        columns={columns}
        dataSource={list}
        loading={loading}
        scroll={{ x: 'max-content' }}
        size={isMobile ? 'small' : 'middle'}
        pagination={{
          current: pageNum,
          pageSize,
          total,
          showSizeChanger: !isMobile,
          onChange: (nextPage, nextSize) => {
            setPageNum(nextPage);
            setPageSize(nextSize);
            void loadData(nextPage, nextSize, keyword, statusFilter);
          }
        }}
      />
    </div>
  );
};

export default Comments;
