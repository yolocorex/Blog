/*
 * @Description: 后台「系统公告」企业级管理页面（定时生效 startsAt、运行态徽标、已读触达人数统计、Markdown 编辑与所见即所得预览）
 */

import { useCallback, useEffect, useState } from 'react';
import {
  Button,
  DatePicker,
  Drawer,
  Form,
  Input,
  Popconfirm,
  Select,
  Space,
  Switch,
  Table,
  Tabs,
  Tag,
  message
} from 'antd';
import type { TableColumnsType } from 'antd';
import {
  DeleteOutlined,
  EditOutlined,
  EyeOutlined,
  NotificationOutlined,
  PlusOutlined,
  ReloadOutlined,
  SendOutlined,
  StopOutlined
} from '@ant-design/icons';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeSanitize from 'rehype-sanitize';
import dayjs, { type Dayjs } from 'dayjs';
import api from '@/api';
import type {
  AnnouncementDisplayMode,
  AnnouncementItem,
  AnnouncementLevel,
  AnnouncementPayload
} from '@/api/services/announcement';
import { useResponsive } from '@/hooks/useResponsive';

interface AnnouncementFormValues {
  title: string;
  summary?: string;
  content: string;
  level: AnnouncementLevel;
  displayMode: AnnouncementDisplayMode;
  isPinned: boolean;
  status: 0 | 1 | 2;
  startsAt?: Dayjs | null;
  expiresAt?: Dayjs | null;
}

const LEVEL_MAP: Record<AnnouncementLevel, { label: string; color: string }> = {
  info: { label: '常规通知', color: 'blue' },
  warning: { label: '提醒预警', color: 'orange' },
  important: { label: '重要公告', color: 'red' }
};

const MODE_MAP: Record<AnnouncementDisplayMode, string> = {
  banner: '顶部横幅',
  modal: '首次弹窗',
  both: '横幅 + 弹窗'
};

function getRuntimeStatusMeta(record: AnnouncementItem): { label: string; color: string } {
  if (record.status === 0) return { label: '草稿', color: 'default' };
  if (record.status === 2) return { label: '已下线', color: 'volcano' };
  if (record.isScheduled) return { label: '待生效', color: 'processing' };
  if (record.isExpired) return { label: '已过期', color: 'default' };
  return { label: '生效中', color: 'green' };
}

const Announcements = () => {
  const { isMobile, drawerWidth } = useResponsive();
  const [list, setList] = useState<AnnouncementItem[]>([]);
  const [total, setTotal] = useState(0);
  const [pageNum, setPageNum] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [keyword, setKeyword] = useState('');
  const [statusFilter, setStatusFilter] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(false);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'edit' | 'preview'>('edit');
  const [editing, setEditing] = useState<AnnouncementItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [form] = Form.useForm<AnnouncementFormValues>();
  const watchedValues = Form.useWatch([], form);

  const loadData = useCallback(
    async (page = pageNum, size = pageSize, kw = keyword, st = statusFilter) => {
      setLoading(true);
      try {
        const res = await api.announcementApi.getAdminAnnouncements({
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

  const openCreate = () => {
    setEditing(null);
    setDrawerTab('edit');
    form.resetFields();
    form.setFieldsValue({
      level: 'info',
      displayMode: 'banner',
      isPinned: false,
      status: 1,
      startsAt: null,
      expiresAt: null
    });
    setDrawerOpen(true);
  };

  const openEdit = (record: AnnouncementItem) => {
    setEditing(record);
    setDrawerTab('edit');
    form.setFieldsValue({
      title: record.title,
      summary: record.summary,
      content: record.content,
      level: record.level,
      displayMode: record.displayMode,
      isPinned: record.isPinned,
      status: record.status,
      startsAt: record.startsAt ? dayjs(record.startsAt) : null,
      expiresAt: record.expiresAt ? dayjs(record.expiresAt) : null
    });
    setDrawerOpen(true);
  };

  const handleSave = async () => {
    const values = await form.validateFields();
    if (values.startsAt && values.expiresAt && values.expiresAt.isBefore(values.startsAt)) {
      message.warning('过期时间不能早于定时生效时间');
      return;
    }
    const payload: AnnouncementPayload = {
      title: values.title.trim(),
      summary: values.summary?.trim() || '',
      content: values.content.trim(),
      level: values.level,
      displayMode: values.displayMode,
      isPinned: Boolean(values.isPinned),
      status: values.status,
      startsAt: values.startsAt ? values.startsAt.toISOString() : null,
      expiresAt: values.expiresAt ? values.expiresAt.toISOString() : null
    };
    setSaving(true);
    try {
      if (editing) {
        const res = await api.announcementApi.updateAnnouncement(editing.id, payload);
        message.success(res.message);
      } else {
        const res = await api.announcementApi.createAnnouncement(payload);
        message.success(res.message);
      }
      setDrawerOpen(false);
      await loadData(pageNum, pageSize, keyword, statusFilter);
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (record: AnnouncementItem) => {
    const nextStatus: 1 | 2 = record.status === 1 ? 2 : 1;
    const res = await api.announcementApi.updateAnnouncementStatus(record.id, nextStatus);
    message.success(res.message);
    await loadData(pageNum, pageSize, keyword, statusFilter);
  };

  const handleDelete = async (record: AnnouncementItem) => {
    const res = await api.announcementApi.deleteAnnouncement(record.id);
    message.success(res.message);
    await loadData(pageNum, pageSize, keyword, statusFilter);
  };

  const columns: TableColumnsType<AnnouncementItem> = [
    {
      title: '公告标题',
      dataIndex: 'title',
      width: 240,
      render: (val: string, record) => (
        <Space size={6} wrap>
          {record.isPinned && <Tag color="blue">置顶</Tag>}
          <strong>{val}</strong>
        </Space>
      )
    },
    {
      title: '级别',
      dataIndex: 'level',
      align: 'center',
      width: 100,
      render: (val: AnnouncementLevel) => {
        const item = LEVEL_MAP[val] || LEVEL_MAP.info;
        return <Tag color={item.color}>{item.label}</Tag>;
      }
    },
    {
      title: '展示方式',
      dataIndex: 'displayMode',
      align: 'center',
      width: 110,
      render: (val: AnnouncementDisplayMode) => <Tag>{MODE_MAP[val] || val}</Tag>
    },
    {
      title: '运行态',
      key: 'runtimeStatus',
      align: 'center',
      width: 96,
      render: (_, record) => {
        const meta = getRuntimeStatusMeta(record);
        return <Tag color={meta.color}>{meta.label}</Tag>;
      }
    },
    {
      title: '已读人数',
      dataIndex: 'readCount',
      align: 'center',
      width: 96,
      render: (val?: number) => (
        <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>{val ?? 0}</span>
      )
    },
    {
      title: '生效窗口',
      key: 'window',
      width: 210,
      render: (_, record) => (
        <div style={{ fontSize: 12, color: 'var(--yolo-text-secondary)' }}>
          <div>
            起：{record.startsAt ? dayjs(record.startsAt).format('MM-DD HH:mm') : '发布即生效'}
          </div>
          <div>
            止：{record.expiresAt ? dayjs(record.expiresAt).format('MM-DD HH:mm') : '长期有效'}
          </div>
        </div>
      )
    },
    {
      title: '操作',
      key: 'actions',
      fixed: 'right',
      width: 210,
      render: (_, record) => (
        <Space size={4}>
          <Button
            type="link"
            size="small"
            icon={record.status === 1 ? <StopOutlined /> : <SendOutlined />}
            onClick={() => void handleTogglePublish(record)}
          >
            {record.status === 1 ? '下线' : '发布'}
          </Button>
          <Button type="link" size="small" icon={<EditOutlined />} onClick={() => openEdit(record)}>
            编辑
          </Button>
          <Popconfirm
            title="确认删除该公告？"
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

  const previewLevel = LEVEL_MAP[watchedValues?.level || 'info'] || LEVEL_MAP.info;

  return (
    <div className="article-management-main">
      <div className="article-function-buttons">
        <Input.Search
          allowClear
          placeholder="搜索公告标题/摘要..."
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
            { label: '草稿', value: '0' },
            { label: '已发布', value: '1' },
            { label: '已下线', value: '2' }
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
        <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
          新建系统公告
        </Button>
      </div>

      <Table<AnnouncementItem>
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

      <Drawer
        title={editing ? '编辑系统公告' : '新建系统公告'}
        open={drawerOpen}
        width={drawerWidth(620)}
        onClose={() => setDrawerOpen(false)}
        extra={
          <Button type="primary" loading={saving} onClick={() => void handleSave()}>
            保存
          </Button>
        }
        destroyOnHidden
      >
        <Tabs
          activeKey={drawerTab}
          onChange={(k) => setDrawerTab(k as 'edit' | 'preview')}
          items={[
            {
              key: 'edit',
              label: '编辑内容',
              children: (
                <Form form={form} layout="vertical">
                  <Form.Item
                    label="公告标题"
                    name="title"
                    rules={[{ required: true, message: '请输入公告标题' }]}
                  >
                    <Input maxLength={120} placeholder="例如：站点升级维护通知" />
                  </Form.Item>

                  <Form.Item label="顶部横幅摘要（可选）" name="summary">
                    <Input maxLength={255} placeholder="一句话摘要，留空将自动截取正文前 100 字" />
                  </Form.Item>

                  <Form.Item
                    label="公告正文（支持 Markdown 语法）"
                    name="content"
                    rules={[{ required: true, message: '请输入公告详细内容' }]}
                  >
                    <Input.TextArea
                      rows={6}
                      maxLength={10000}
                      showCount
                      placeholder="支持 **加粗**、列表、代码块、链接等 Markdown 语法"
                    />
                  </Form.Item>

                  <Space size={16} wrap style={{ width: '100%' }}>
                    <Form.Item label="公告级别" name="level" style={{ minWidth: 150 }}>
                      <Select
                        options={[
                          { label: '常规通知', value: 'info' },
                          { label: '提醒预警', value: 'warning' },
                          { label: '重要公告', value: 'important' }
                        ]}
                      />
                    </Form.Item>

                    <Form.Item label="前台展示形式" name="displayMode" style={{ minWidth: 160 }}>
                      <Select
                        options={[
                          { label: '顶部横幅', value: 'banner' },
                          { label: '首次访问弹窗', value: 'modal' },
                          { label: '横幅 + 首次弹窗', value: 'both' }
                        ]}
                      />
                    </Form.Item>

                    <Form.Item label="发布状态" name="status" style={{ minWidth: 130 }}>
                      <Select
                        options={[
                          { label: '存为草稿', value: 0 },
                          { label: '立即发布', value: 1 },
                          { label: '下线隐藏', value: 2 }
                        ]}
                      />
                    </Form.Item>
                  </Space>

                  <Space size={16} wrap>
                    <Form.Item label="定时生效时间（留空立即生效）" name="startsAt">
                      <DatePicker showTime placeholder="选择定时生效时间" />
                    </Form.Item>

                    <Form.Item label="过期时间（留空长期有效）" name="expiresAt">
                      <DatePicker showTime placeholder="选择过期时间" />
                    </Form.Item>

                    <Form.Item label="是否置顶" name="isPinned" valuePropName="checked">
                      <Switch />
                    </Form.Item>
                  </Space>
                </Form>
              )
            },
            {
              key: 'preview',
              label: (
                <span>
                  <EyeOutlined /> 前台效果预览
                </span>
              ),
              children: (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div>
                    <div
                      style={{
                        fontSize: 12,
                        color: 'var(--yolo-text-secondary)',
                        marginBottom: 6
                      }}
                    >
                      顶部横幅预览
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        padding: '10px 14px',
                        borderRadius: 10,
                        border: '1px solid var(--yolo-border-color)',
                        background: 'var(--yolo-accent-soft)'
                      }}
                    >
                      <NotificationOutlined style={{ color: 'var(--yolo-accent)' }} />
                      <Tag color={previewLevel.color} style={{ marginInlineEnd: 0 }}>
                        {previewLevel.label}
                      </Tag>
                      <strong>{watchedValues?.title || '（未填写标题）'}</strong>
                      <span style={{ color: 'var(--yolo-text-secondary)' }}>
                        {watchedValues?.summary
                          ? `— ${watchedValues.summary}`
                          : watchedValues?.content
                            ? `— ${watchedValues.content.slice(0, 60)}`
                            : ''}
                      </span>
                    </div>
                  </div>

                  <div>
                    <div
                      style={{
                        fontSize: 12,
                        color: 'var(--yolo-text-secondary)',
                        marginBottom: 6
                      }}
                    >
                      弹窗正文（Markdown）预览
                    </div>
                    <div
                      style={{
                        padding: 16,
                        borderRadius: 12,
                        border: '1px solid var(--yolo-border-color)',
                        background: 'var(--yolo-card-bg)',
                        lineHeight: 1.7
                      }}
                    >
                      <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeSanitize]}>
                        {watchedValues?.content || '*暂无正文内容*'}
                      </ReactMarkdown>
                    </div>
                  </div>
                </div>
              )
            }
          ]}
        />
      </Drawer>
    </div>
  );
};

export default Announcements;
