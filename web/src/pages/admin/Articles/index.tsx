/*
 * @Author: yolo
 * @Date: 2025-09-12 10:02:24
 * @LastEditors: yolo
 * @LastEditTime: 2026-12-19 23:00:00
 * @FilePath: /Blog/web/src/pages/admin/Articles/index.tsx
 * @Description: 文章管理页面（复用 useAdminTable 与 useCrudModal，根治 StrictMode 重复列与重复作者筛选项）
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { App, Button, Form, Input, Modal, Radio, Table, Tag, Tooltip } from 'antd';
import type { TableColumnsType, UploadFile } from 'antd';
import {
  AuditOutlined,
  DeleteOutlined,
  DownloadOutlined,
  EditOutlined,
  EyeOutlined,
  SendOutlined,
  UploadOutlined
} from '@ant-design/icons';
import api from '@/api';
import { Utils } from '@/utils';
import { useAppSelector } from '@/store/hooks';
import { useAdminTable } from '@/hooks/useAdminTable';
import { useCrudModal } from '@/hooks/useCrudModal';
import BaseForm from '@/components/DynamicForm/BaseForm';
import AdvancedForm from '@/components/DynamicForm/AdvancedForm';
import type {
  AdvancedFormItem,
  BaseFormItem,
  DynamicFormRef
} from '@/components/DynamicForm/types';
import SmartImage from '@/components/SmartImage';
import ArticleBuilder from './ArticleBuilder';
import type { RowData } from './types';

interface DataType {
  id: string;
  user: {
    id: string;
    username: string;
    deletedAt?: string | null;
  };
  title: string;
  summary: string;
  coverImage: string;
  category: {
    id: string;
    name: string;
  };
  tags: {
    id: string;
    name: string;
  }[];
  viewCount: number;
  favoriteCount: number;
  status?: number;
  reviewRemark?: string | null;
  createdAt: string;
}

interface ImportFormValues {
  title: string;
  summary: string;
  categoryId: string;
  tagIds: string[];
  file: UploadFile[];
  image: UploadFile[];
}

interface SearchFormValues {
  keyword?: string;
  categoryId?: string;
  tagId?: string;
  status?: number;
  publishTimeRange?: string[];
  author?: string;
}

const ARTICLE_STATUS_META: Record<number, { label: string; color: string }> = {
  0: { label: '草稿', color: 'default' },
  1: { label: '已发布', color: 'success' },
  2: { label: '已归档', color: 'warning' },
  3: { label: '待审核', color: 'processing' },
  4: { label: '已驳回', color: 'error' }
};

interface OptionItem {
  label: string;
  value: string;
}

const TAG_COLORS = ['green', 'cyan', 'purple'];

const Articles = () => {
  const { modal, message } = App.useApp();
  const { categoryRoutes } = useAppSelector((state) => state.navigation);
  const { role } = useAppSelector((state) => state.userInfo);

  const importFormRef = useRef<DynamicFormRef<ImportFormValues>>(null);
  const searchFormRef = useRef<DynamicFormRef<SearchFormValues>>(null);

  const [allTagOptions, setAllTagOptions] = useState<OptionItem[]>([]);
  const [categoryTagOptions, setCategoryTagOptions] = useState<OptionItem[]>([]);
  const [tagFilterDisabled, setTagFilterDisabled] = useState(true);

  const [builderVisible, setBuilderVisible] = useState(false);
  const [builderIsEdit, setBuilderIsEdit] = useState(false);
  const [selectedRowData, setSelectedRowData] = useState<RowData | null>(null);
  const [reviewTarget, setReviewTarget] = useState<DataType | null>(null);
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewForm] = Form.useForm<{ action: 'approve' | 'reject'; remark?: string }>();

  const {
    open: importModalOpen,
    submitting: importSubmitting,
    openCreate: openImportModal,
    close: closeImportModal,
    runWithSubmitting: runImportSubmitting
  } = useCrudModal<null>();

  const fetcher = useCallback(
    async (values: Partial<SearchFormValues> & { pageNum: number; pageSize: number }) => {
      const { keyword, categoryId, tagId, author, status, publishTimeRange, pageNum, pageSize } =
        values;
      const res = await api.articleApi.getAllArticles({
        pageNum,
        pageSize,
        keyword,
        categoryId,
        tagId,
        author,
        status,
        publishTimeRange: publishTimeRange ? publishTimeRange.join() : undefined
      });
      return { list: res.data.list, total: res.data.total };
    },
    []
  );

  const {
    dataSource,
    loading,
    tablePagination,
    selectedIds,
    rowSelection,
    handleSearch,
    handleTableChange,
    reload,
    clearSelection
  } = useAdminTable<DataType, SearchFormValues>({ fetcher });

  // 初始化全量标签选项（供导入文章表单使用）
  useEffect(() => {
    api.tagApi.getTags({ pageNum: 1, pageSize: 100 }).then((res) => {
      const list = res.data.list || [];
      setAllTagOptions(list.map((item) => ({ label: item.name, value: item.id })));
    });
  }, []);

  const loadTagsByCategory = useCallback(async (categoryId: string) => {
    const res = await api.categoryApi.getTagsByCategory({ categoryId });
    const list = res.data || [];
    setCategoryTagOptions(list.map((item) => ({ label: item.name, value: item.id })));
    setTagFilterDisabled(false);
  }, []);

  const categoryOptions = useMemo(
    () =>
      categoryRoutes.map((item) => ({
        label: item.meta?.title || '未命名',
        value: item.meta.categoryId || ''
      })),
    [categoryRoutes]
  );

  const importFormItems = useMemo<BaseFormItem[]>(
    () => [
      {
        label: '标题',
        name: 'title',
        type: 'input',
        required: true,
        pattern: /^.{4,50}$/,
        tip: '文章标题长度应在4-50个字符之间!'
      },
      {
        label: '上传',
        name: 'file',
        type: 'uploadFile',
        required: true,
        accept: '.md',
        hint: '仅支持Markdown文件（.md）。严禁上传违禁文件。'
      },
      {
        label: '摘要',
        name: 'summary',
        type: 'textarea',
        required: true,
        pattern: /^.{16,150}$/,
        tip: '输入长度必须大于等于16字符小于等于150字符',
        rows: { minRows: 3 },
        maxLength: 150
      },
      {
        label: '分类',
        name: 'categoryId',
        type: 'select',
        required: true,
        options: categoryOptions
      },
      {
        label: '标签',
        name: 'tagIds',
        type: 'select',
        required: true,
        mode: 'multiple',
        maxCount: 3,
        options: allTagOptions
      },
      {
        label: '封面（≤ 3MB）',
        name: 'image',
        type: 'uploadImg',
        accept: 'image/png,image/jpeg,image/jpg,image/webp',
        maxSizeMB: 3,
        listType: 'picture-card'
      }
    ],
    [categoryOptions, allTagOptions]
  );

  // 通过 useMemo 按角色派生筛选项，杜绝 React.StrictMode 下重复追加作者字段
  const searchOptions = useMemo<AdvancedFormItem[]>(() => {
    const base: AdvancedFormItem[] = [
      {
        label: '关键词',
        name: 'keyword',
        type: 'input',
        labelCol: 6,
        wrapperCol: 18
      },
      {
        label: '分类',
        name: 'categoryId',
        type: 'select',
        width: 230,
        labelCol: 7,
        wrapperCol: 17,
        options: [...categoryOptions, { label: '未分类', value: '0' }],
        onChange: (value) => {
          searchFormRef.current?.resetForm(['tagId']);
          if (value && value !== '0') {
            void loadTagsByCategory(String(value));
          } else {
            setCategoryTagOptions([]);
            setTagFilterDisabled(true);
          }
        }
      },
      {
        label: '标签',
        name: 'tagId',
        type: 'select',
        disabled: tagFilterDisabled,
        maxCount: 3,
        labelCol: 6,
        wrapperCol: 18,
        options: categoryTagOptions
      },
      {
        label: '审核状态',
        name: 'status',
        type: 'select',
        width: 210,
        labelCol: 8,
        wrapperCol: 16,
        options: [
          { label: '待审核', value: 3 },
          { label: '已发布', value: 1 },
          { label: '已驳回', value: 4 },
          { label: '草稿', value: 0 },
          { label: '已归档', value: 2 }
        ]
      },
      {
        label: '发布起止时间',
        name: 'publishTimeRange',
        type: 'rangePicker',
        labelCol: 7,
        wrapperCol: 17
      }
    ];

    if (role === 1) {
      base.push({
        label: '文章作者',
        name: 'author',
        type: 'input',
        width: 240,
        labelCol: 8,
        wrapperCol: 16
      });
    }

    return base;
  }, [categoryOptions, categoryTagOptions, tagFilterDisabled, role, loadTagsByCategory]);

  const exportArticle = useCallback(
    async (type: 'single' | 'batch' | 'all', ids: string[] | null) => {
      let result = null;
      if (type === 'single' || type === 'batch') {
        const targetIds = ids ?? selectedIds;
        result = await api.articleApi.outputArticles(
          { ids: targetIds.join() },
          { responseType: 'blob' }
        );
        if (type === 'batch') clearSelection();
      } else {
        result = await api.articleApi.outputArticles({}, { responseType: 'blob' });
      }

      const disposition = result.headers['content-disposition'] as string;
      const encodedFilename = disposition && disposition.match(/filename=([^;]+)/)?.[1];
      if (encodedFilename) {
        Utils.downloadFile(decodeURIComponent(encodedFilename), result.data);
      }
    },
    [selectedIds, clearSelection]
  );

  // 列表接口已剔除 MEDIUMTEXT content，进入编辑时按需调用后台源文隔离接口拉取原始 Markdown
  const editArticle = useCallback(async (row: DataType) => {
    const res = await api.articleApi.getAdminArticleSource(row.id);
    const detail = res.data;
    const uid =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : String(Date.now());
    setSelectedRowData({
      id: detail.id,
      title: detail.title,
      content: detail.content,
      summary: detail.summary ?? row.summary,
      categoryId: detail.categoryId,
      tagIds: detail.tags.map((tag) => tag.id),
      image: row.coverImage
        ? [
            {
              uid: row.coverImage.match(/([^/]+)(?=\.[a-zA-Z0-9]+$)/)?.[0] || uid,
              name: row.coverImage.match(/([^/]+\.[a-zA-Z0-9]+)$/)?.[0] || `${uid}.jpg`,
              status: 'done',
              url: row.coverImage
            }
          ]
        : []
    });
    setBuilderIsEdit(true);
    setBuilderVisible(true);
  }, []);

  const deleteArticles = useCallback(
    (ids: string[] | null) => {
      const targetIds = ids ?? selectedIds;
      if (!targetIds.length) return;

      modal.confirm({
        title: '系统提示',
        content: '您确定要删除该文章吗?',
        okText: '确认',
        cancelText: '取消',
        async onOk() {
          const res = await api.articleApi.deleteArticles({ ids: targetIds });
          message.success(res.message);
          clearSelection();
          reload(true);
        }
      });
    },
    [modal, message, selectedIds, clearSelection, reload]
  );

  // 通过 useMemo 按角色派生列定义，杜绝 React.StrictMode 下重复追加作者列
  const columns = useMemo<TableColumnsType<DataType>>(() => {
    const cols: TableColumnsType<DataType> = [
      { title: '标题', dataIndex: 'title', align: 'center' },
      {
        title: '封面',
        dataIndex: 'coverImage',
        align: 'center',
        render: (value: string) =>
          value ? (
            <SmartImage src={value} shape="square" width="90px" height="60px" alt="文章封面" />
          ) : (
            ''
          )
      },
      {
        title: '分类',
        dataIndex: 'category',
        align: 'center',
        render: (value?: { id: string; name: string }) =>
          value ? value.name : <span style={{ color: '#d6d6d6' }}>未分类</span>
      },
      {
        title: '标签',
        dataIndex: 'tags',
        align: 'center',
        render: (value: { id: string; name: string }[]) => (
          <div>
            {value.map((tag, index) => (
              <Tag color={TAG_COLORS[index % TAG_COLORS.length]} key={tag.id}>
                {tag.name}
              </Tag>
            ))}
          </div>
        )
      },
      { title: '浏览量', dataIndex: 'viewCount', align: 'center' },
      { title: '收藏量', dataIndex: 'favoriteCount', align: 'center' },
      {
        title: '状态',
        dataIndex: 'status',
        align: 'center',
        width: 110,
        render: (status: number | undefined, record: DataType) => {
          const meta = ARTICLE_STATUS_META[status ?? 1] || ARTICLE_STATUS_META[1]!;
          const tag = (
            <Tag color={meta.color} style={{ marginInlineEnd: 0 }}>
              {meta.label}
            </Tag>
          );
          if ((status === 4 || status === 1) && record.reviewRemark) {
            return (
              <Tooltip title={`${status === 4 ? '驳回原因' : '审核备注'}：${record.reviewRemark}`}>
                {tag}
              </Tooltip>
            );
          }
          return tag;
        }
      },
      { title: '发布时间', dataIndex: 'createdAt', align: 'center' },
      {
        title: '操作',
        dataIndex: 'action',
        align: 'center',
        fixed: 'right',
        width: role === 1 ? 260 : 220,
        render: (_, record) => (
          <>
            <Tooltip placement="bottom" title="查看">
              <Link to={`/article/${record.id}`} style={{ marginRight: '10px' }}>
                <Button shape="circle" color="primary" variant="outlined" icon={<EyeOutlined />} />
              </Link>
            </Tooltip>

            {role === 1 && (record.status === 3 || record.status === 4) && (
              <Tooltip placement="bottom" title="审核文章">
                <Button
                  shape="circle"
                  type="primary"
                  onClick={() => {
                    setReviewTarget(record);
                    reviewForm.setFieldsValue({
                      action: 'approve',
                      remark: record.reviewRemark || ''
                    });
                  }}
                  icon={<AuditOutlined />}
                  style={{ marginRight: '10px' }}
                />
              </Tooltip>
            )}

            <Tooltip placement="bottom" title="导出">
              <Button
                shape="circle"
                color="primary"
                variant="outlined"
                onClick={() => void exportArticle('single', [record.id])}
                icon={<DownloadOutlined />}
                style={{ marginRight: '10px' }}
              />
            </Tooltip>

            <Tooltip placement="bottom" title="编辑">
              <Button
                shape="circle"
                color="primary"
                variant="outlined"
                onClick={() => void editArticle(record)}
                icon={<EditOutlined />}
                style={{ marginRight: '10px' }}
              />
            </Tooltip>

            <Tooltip placement="bottom" title="删除">
              <Button
                shape="circle"
                onClick={() => deleteArticles([record.id])}
                danger
                icon={<DeleteOutlined />}
              />
            </Tooltip>
          </>
        )
      }
    ];

    if (role === 1) {
      cols.unshift({
        title: '作者',
        dataIndex: 'user',
        align: 'center',
        render: (value?: DataType['user']) =>
          value?.deletedAt ? (
            <div>
              <span>{value.username}</span>
              <span style={{ color: 'red' }}>(账号已注销)</span>
            </div>
          ) : (
            value?.username || '匿名'
          )
      });
    }

    return cols;
  }, [role, exportArticle, editArticle, deleteArticles, reviewForm]);

  const openPublishBuilder = () => {
    setSelectedRowData(null);
    setBuilderIsEdit(false);
    setBuilderVisible(true);
  };

  const closeBuilder = (isRefresh?: boolean) => {
    setBuilderVisible(false);
    if (isRefresh) {
      reload();
    }
  };

  const handleImport = () => {
    importFormRef.current
      ?.validateForm()
      .then(async (values) => {
        const { title, summary, categoryId, tagIds, file, image } = values;
        const formData = new FormData();
        formData.append('title', title!);
        formData.append('summary', summary!);
        formData.append('categoryId', String(categoryId));
        formData.append('tagIds', JSON.stringify(tagIds));
        const mdFile = file?.[0]?.originFileObj;
        if (mdFile) formData.append('file', mdFile);
        const coverFile = image?.[0]?.originFileObj;
        if (coverFile) {
          if (coverFile.size > 3 * 1024 * 1024) {
            message.warning('文章封面图片大小不能超过 3MB');
            return;
          }
          formData.append('image', coverFile);
        }

        await runImportSubmitting(async () => {
          const res = await api.articleApi.uploadArticle(formData);
          message.success(res.message);
          closeImportModal();
          reload(true);
        });
      })
      .catch(() => {
        importFormRef.current?.scrollToFirstError();
      });
  };

  return (
    <div className="article-manage-container">
      <AdvancedForm<SearchFormValues>
        formItems={searchOptions}
        handleSubmit={handleSearch}
        showFooter
        ref={searchFormRef}
      />

      <div className="article-management-main">
        <div className="article-function-buttons">
          <Button
            type="primary"
            icon={<SendOutlined rotate={-45} style={{ verticalAlign: 'unset' }} />}
            onClick={openPublishBuilder}
          >
            文章发布
          </Button>

          <Button
            type="primary"
            icon={<DownloadOutlined />}
            onClick={() => void exportArticle('all', null)}
          >
            全部导出
          </Button>

          <Button
            type="primary"
            icon={<DownloadOutlined />}
            disabled={!selectedIds.length}
            onClick={() => void exportArticle('batch', null)}
          >
            批量导出
          </Button>

          <Button
            danger
            icon={<DeleteOutlined />}
            disabled={!selectedIds.length}
            onClick={() => deleteArticles(null)}
          >
            批量删除
          </Button>

          <Button onClick={openImportModal} icon={<UploadOutlined />}>
            文章导入
          </Button>
        </div>

        <Table<DataType>
          rowKey="id"
          rowSelection={rowSelection}
          columns={columns}
          dataSource={dataSource}
          loading={loading}
          scroll={{ x: 'max-content' }}
          pagination={tablePagination}
          onChange={handleTableChange}
        />
      </div>

      {builderVisible && (
        <ArticleBuilder isEdit={builderIsEdit} rowData={selectedRowData} cancel={closeBuilder} />
      )}

      <Modal
        title={reviewTarget ? `审核文章 - ${reviewTarget.title}` : '审核文章'}
        open={Boolean(reviewTarget)}
        confirmLoading={reviewSubmitting}
        onCancel={() => setReviewTarget(null)}
        onOk={async () => {
          if (!reviewTarget) return;
          const values = await reviewForm.validateFields();
          setReviewSubmitting(true);
          try {
            const res = await api.articleApi.reviewArticle(reviewTarget.id, {
              action: values.action,
              remark: values.remark?.trim() || undefined
            });
            message.success(res.message);
            setReviewTarget(null);
            reload();
          } finally {
            setReviewSubmitting(false);
          }
        }}
        destroyOnHidden
      >
        <Form form={reviewForm} layout="vertical">
          <Form.Item name="action" label="审核结论" rules={[{ required: true }]}>
            <Radio.Group>
              <Radio value="approve">审核通过（正式发布至前台）</Radio>
              <Radio value="reject">驳回修改（退回作者）</Radio>
            </Radio.Group>
          </Form.Item>
          <Form.Item noStyle shouldUpdate={(prev, cur) => prev.action !== cur.action}>
            {({ getFieldValue }) => {
              const isReject = getFieldValue('action') === 'reject';
              return (
                <Form.Item
                  name="remark"
                  label={isReject ? '驳回原因（必填，将通过站内信通知作者）' : '审核备注（可选）'}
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
                        ? '请说明驳回原因与修改建议...'
                        : '可选：给作者留一句审核通过鼓励或备注'
                    }
                  />
                </Form.Item>
              );
            }}
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="文章导入"
        width="min(580px, calc(100vw - 24px))"
        maskClosable={false}
        open={importModalOpen}
        onOk={handleImport}
        onCancel={closeImportModal}
        confirmLoading={importSubmitting}
        destroyOnHidden
      >
        <BaseForm
          layout="horizontal"
          formItems={importFormItems}
          labelCol={5}
          wrapperCol={19}
          showFooter={false}
          ref={importFormRef}
        />
      </Modal>
    </div>
  );
};

export default Articles;
