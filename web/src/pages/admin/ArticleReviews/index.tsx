/*
 * @Description: 后台独立「文章审核」工作台（待审核/已驳回/已发布分栏 + 全站发文审核开关 + 内置 Markdown 正文预览抽屉 + 一键通过/驳回）
 */

import { memo, useCallback, useEffect, useState } from 'react';
import {
  Button,
  Card,
  Drawer,
  Empty,
  Form,
  Input,
  Radio,
  Segmented,
  Space,
  Spin,
  Switch,
  Table,
  Tag,
  Tooltip,
  message
} from 'antd';
import type { TableColumnsType } from 'antd';
import { AuditOutlined, CheckCircleOutlined, ReloadOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import api from '@/api';
import SmartImage from '@/components/SmartImage';
import MarkdownViewer from '@/pages/client/ArticleDetail/components/MarkdownViewer';
import '@/assets/styles/markdown.scss';

interface ReviewArticleRow {
  id: string;
  title: string;
  summary: string;
  coverImage?: string;
  status: number;
  reviewRemark?: string | null;
  createdAt: string;
  user?: {
    id: string;
    username: string;
  };
  category?: {
    id: string;
    name: string;
  };
  tags?: { id: string; name: string }[];
}

type ReviewQueueStatus = 3 | 4 | 1;

const STATUS_META: Record<number, { label: string; color: string }> = {
  3: { label: '待审核', color: 'processing' },
  4: { label: '已驳回', color: 'error' },
  1: { label: '已发布', color: 'success' }
};

const ArticleReviews = () => {
  const [statusTab, setStatusTab] = useState<ReviewQueueStatus>(3);
  const [keyword, setKeyword] = useState('');
  const [appliedKeyword, setAppliedKeyword] = useState('');
  const [pageNum, setPageNum] = useState(1);
  const [loading, setLoading] = useState(false);
  const [list, setList] = useState<ReviewArticleRow[]>([]);
  const [total, setTotal] = useState(0);

  const [reviewEnabled, setReviewEnabled] = useState(true);
  const [toggleLoading, setToggleLoading] = useState(false);

  const [drawerArticle, setDrawerArticle] = useState<ReviewArticleRow | null>(null);
  const [sourceLoading, setSourceLoading] = useState(false);
  const [sourceContent, setSourceContent] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [reviewForm] = Form.useForm<{ action: 'approve' | 'reject'; remark?: string }>();

  useEffect(() => {
    api.userApi
      .getSiteConfig()
      .then((res) => {
        if (typeof res.data?.articleReviewEnabled === 'boolean') {
          setReviewEnabled(res.data.articleReviewEnabled);
        }
      })
      .catch(() => {});
  }, []);

  const fetchQueue = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.articleApi.getAllArticles({
        pageNum,
        pageSize: 10,
        status: statusTab,
        keyword: appliedKeyword || undefined
      });
      setList((res.data.list || []) as unknown as ReviewArticleRow[]);
      setTotal(res.data.total || 0);
    } finally {
      setLoading(false);
    }
  }, [pageNum, statusTab, appliedKeyword]);

  useEffect(() => {
    void fetchQueue();
  }, [fetchQueue]);

  const handleToggleReviewSwitch = async (checked: boolean) => {
    setToggleLoading(true);
    try {
      const res = await api.userApi.updateAdminSiteSettings({
        articleReviewEnabled: checked
      });
      setReviewEnabled(Boolean(res.data?.articleReviewEnabled ?? checked));
      message.success(
        checked ? '已开启全站发文先审后发机制' : '已关闭全站发文审核，投稿将直接发布'
      );
    } finally {
      setToggleLoading(false);
    }
  };

  const openReviewDrawer = useCallback(
    async (record: ReviewArticleRow) => {
      setDrawerArticle(record);
      setSourceContent('');
      setSourceLoading(true);
      reviewForm.setFieldsValue({
        action: 'approve',
        remark: record.reviewRemark || ''
      });
      try {
        const res = await api.articleApi.getAdminArticleSource(record.id);
        setSourceContent(res.data?.content || '');
      } finally {
        setSourceLoading(false);
      }
    },
    [reviewForm]
  );

  const handleSubmitReview = async () => {
    if (!drawerArticle) return;
    const values = await reviewForm.validateFields();
    setSubmitting(true);
    try {
      const res = await api.articleApi.reviewArticle(drawerArticle.id, {
        action: values.action,
        remark: values.remark?.trim() || undefined
      });
      message.success(res.message);
      setDrawerArticle(null);
      void fetchQueue();
    } finally {
      setSubmitting(false);
    }
  };

  const columns: TableColumnsType<ReviewArticleRow> = [
    {
      title: '文章标题',
      dataIndex: 'title',
      width: 260,
      render: (title: string, record) => (
        <div>
          <div style={{ fontWeight: 600 }}>{title}</div>
          <div
            style={{
              fontSize: 12,
              color: 'var(--yolo-text-secondary)',
              marginTop: 2,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              maxWidth: 240
            }}
            title={record.summary}
          >
            {record.summary}
          </div>
        </div>
      )
    },
    {
      title: '封面',
      dataIndex: 'coverImage',
      align: 'center',
      width: 110,
      render: (val?: string) =>
        val ? <SmartImage src={val} shape="square" width="84px" height="54px" alt="封面" /> : '-'
    },
    {
      title: '作者',
      dataIndex: 'user',
      align: 'center',
      width: 120,
      render: (user?: ReviewArticleRow['user']) => user?.username || '匿名'
    },
    {
      title: '分类 / 标签',
      key: 'taxonomy',
      width: 180,
      render: (_, record) => (
        <Space direction="vertical" size={4}>
          <span>{record.category?.name || '未分类'}</span>
          <Space size={4} wrap>
            {(record.tags || []).map((t) => (
              <Tag key={t.id} style={{ marginInlineEnd: 0 }}>
                {t.name}
              </Tag>
            ))}
          </Space>
        </Space>
      )
    },
    {
      title: '状态',
      dataIndex: 'status',
      align: 'center',
      width: 110,
      render: (status: number, record) => {
        const meta = STATUS_META[status] || { label: '未知', color: 'default' };
        const tag = (
          <Tag color={meta.color} style={{ marginInlineEnd: 0 }}>
            {meta.label}
          </Tag>
        );
        return record.reviewRemark ? (
          <Tooltip title={`审核备注：${record.reviewRemark}`}>{tag}</Tooltip>
        ) : (
          tag
        );
      }
    },
    {
      title: '提交时间',
      dataIndex: 'createdAt',
      align: 'center',
      width: 165,
      render: (val: string) => dayjs(val).format('YYYY-MM-DD HH:mm')
    },
    {
      title: '操作',
      key: 'action',
      align: 'center',
      fixed: 'right',
      width: 150,
      render: (_, record) => (
        <Button
          type={record.status === 3 ? 'primary' : 'default'}
          size="small"
          icon={record.status === 3 ? <AuditOutlined /> : <CheckCircleOutlined />}
          onClick={() => void openReviewDrawer(record)}
        >
          {record.status === 3 ? '预览并审核' : '查看 / 重审'}
        </Button>
      )
    }
  ];

  return (
    <Card
      title="文章审核中心"
      extra={
        <Space size={16} wrap>
          <Space size={8}>
            <span style={{ fontSize: 13, color: 'var(--yolo-text-secondary)' }}>
              全站发文先审后发
            </span>
            <Switch
              checked={reviewEnabled}
              loading={toggleLoading}
              checkedChildren="开启"
              unCheckedChildren="关闭"
              onChange={(checked) => void handleToggleReviewSwitch(checked)}
            />
          </Space>
          <Button icon={<ReloadOutlined />} onClick={() => void fetchQueue()}>
            刷新
          </Button>
        </Space>
      }
    >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          marginBottom: 16
        }}
      >
        <Segmented<ReviewQueueStatus>
          value={statusTab}
          onChange={(val) => {
            setStatusTab(val);
            setPageNum(1);
          }}
          options={[
            { label: '待审核队列', value: 3 },
            { label: '已驳回记录', value: 4 },
            { label: '已通过发布', value: 1 }
          ]}
        />

        <Input.Search
          allowClear
          placeholder="搜索文章标题或摘要"
          value={keyword}
          onChange={(e) => {
            setKeyword(e.target.value);
            if (!e.target.value.trim() && appliedKeyword) {
              setPageNum(1);
              setAppliedKeyword('');
            }
          }}
          onSearch={(val) => {
            setPageNum(1);
            setAppliedKeyword(val.trim());
          }}
          style={{ width: 260 }}
        />
      </div>

      <Table<ReviewArticleRow>
        rowKey="id"
        columns={columns}
        dataSource={list}
        loading={loading}
        scroll={{ x: 'max-content' }}
        locale={{
          emptyText: (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={statusTab === 3 ? '当前没有待审核的文章' : '暂无相关记录'}
            />
          )
        }}
        pagination={{
          current: pageNum,
          pageSize: 10,
          total,
          showTotal: (t) => `共 ${t} 篇`,
          onChange: (next) => setPageNum(next)
        }}
      />

      <Drawer
        title={drawerArticle ? `文章审核预览：${drawerArticle.title}` : '文章审核'}
        width="min(860px, 94vw)"
        open={Boolean(drawerArticle)}
        onClose={() => setDrawerArticle(null)}
        destroyOnHidden
        footer={
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <Button onClick={() => setDrawerArticle(null)}>取消</Button>
            <Button type="primary" loading={submitting} onClick={() => void handleSubmitReview()}>
              提交审核结论
            </Button>
          </div>
        }
      >
        {drawerArticle && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div
              style={{
                padding: '12px 16px',
                borderRadius: 12,
                background: 'var(--yolo-bg-elevated)',
                border: '1px solid var(--yolo-border-subtle)',
                fontSize: 13
              }}
            >
              <div style={{ marginBottom: 6 }}>
                <strong>作者：</strong>
                {drawerArticle.user?.username || '匿名'} &nbsp;|&nbsp;
                <strong>分类：</strong>
                {drawerArticle.category?.name || '未分类'} &nbsp;|&nbsp;
                <strong>提交时间：</strong>
                {dayjs(drawerArticle.createdAt).format('YYYY-MM-DD HH:mm')}
              </div>
              <div>
                <strong>摘要：</strong>
                {drawerArticle.summary}
              </div>
            </div>

            <div
              style={{
                padding: '16px 20px',
                borderRadius: 12,
                border: '1px solid var(--yolo-border-subtle)',
                maxHeight: '46vh',
                overflowY: 'auto'
              }}
            >
              <Spin spinning={sourceLoading}>
                {sourceContent ? (
                  <MarkdownViewer content={sourceContent} onTocChange={() => {}} />
                ) : (
                  <Empty description="暂无正文内容" image={Empty.PRESENTED_IMAGE_SIMPLE} />
                )}
              </Spin>
            </div>

            <Form form={reviewForm} layout="vertical">
              <Form.Item name="action" label="审核结论" rules={[{ required: true }]}>
                <Radio.Group>
                  <Radio value="approve">审核通过（正式发布至前台）</Radio>
                  <Radio value="reject">驳回修改（退回作者并通知）</Radio>
                </Radio.Group>
              </Form.Item>

              <Form.Item noStyle shouldUpdate={(prev, cur) => prev.action !== cur.action}>
                {({ getFieldValue }) => {
                  const isReject = getFieldValue('action') === 'reject';
                  return (
                    <Form.Item
                      name="remark"
                      label={
                        isReject ? '驳回原因（必填，将通过站内信发送给作者）' : '审核备注（可选）'
                      }
                      rules={
                        isReject
                          ? [
                              { required: true, message: '请填写驳回原因' },
                              { min: 2, message: '驳回原因至少 2 个字符' }
                            ]
                          : []
                      }
                    >
                      <Input.TextArea
                        rows={3}
                        maxLength={500}
                        showCount
                        placeholder={
                          isReject
                            ? '请写明驳回原因与修改建议...'
                            : '可选：给作者留一句审核通过备注'
                        }
                      />
                    </Form.Item>
                  );
                }}
              </Form.Item>
            </Form>
          </div>
        )}
      </Drawer>
    </Card>
  );
};

export default memo(ArticleReviews);
