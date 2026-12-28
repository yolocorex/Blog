/*
 * @Author: yolo
 * @Date: 2026-01-12 03:27:46
 * @LastEditors: yolo
 * @LastEditTime: 2026-12-19 22:58:00
 * @FilePath: /Blog/web/src/pages/admin/Categories/index.tsx
 * @Description: 分类管理页面（复用 useAdminTable 与 useCrudModal，解决 StrictMode 重复列与 loading 卡死）
 */

import { useCallback, useEffect, useMemo, useRef } from 'react';
import { App, Button, Modal, Table, Tooltip } from 'antd';
import { DeleteOutlined, EditOutlined, PlusOutlined } from '@ant-design/icons';
import type { TableColumnsType } from 'antd';
import AdvancedForm from '@/components/DynamicForm/AdvancedForm';
import BaseForm from '@/components/DynamicForm/BaseForm';
import type {
  AdvancedFormItem,
  BaseFormItem,
  DynamicFormRef
} from '@/components/DynamicForm/types';
import { useAdminTable } from '@/hooks/useAdminTable';
import { useCrudModal } from '@/hooks/useCrudModal';
import api from '@/api';
import { setPhase } from '@/store/modules/user';
import { useAppDispatch } from '@/store/hooks';

interface DataType {
  id: string;
  name: string;
  slug: string;
  icon: string;
  createdAt: string;
}

interface SearchFormValues {
  name?: string;
  createDate?: string[];
}

interface FormValues {
  name: string;
  slug: string;
  icon: string;
}

const SEARCH_OPTIONS: AdvancedFormItem[] = [
  {
    label: '分类名',
    name: 'name',
    type: 'input',
    labelCol: 6,
    wrapperCol: 18
  },
  {
    label: '创建时间',
    name: 'createDate',
    type: 'rangePicker',
    labelCol: 7,
    wrapperCol: 17
  }
];

const FORM_ITEMS: BaseFormItem[] = [
  {
    label: '分类名',
    name: 'name',
    type: 'input',
    required: true
  },
  {
    label: '路由标识',
    name: 'slug',
    type: 'input',
    required: true
  },
  {
    label: '分类图标',
    name: 'icon',
    type: 'input',
    required: false
  }
];

const Categories = () => {
  const { modal, message } = App.useApp();
  const dispatch = useAppDispatch();
  const isCategoryMutatedRef = useRef(false);
  const searchFormRef = useRef<DynamicFormRef<SearchFormValues>>(null);
  const formRef = useRef<DynamicFormRef<FormValues>>(null);

  const { open, editingRow, submitting, openCreate, openEdit, close, runWithSubmitting } =
    useCrudModal<DataType>();

  const fetcher = useCallback(
    async (values: Partial<SearchFormValues> & { pageNum: number; pageSize: number }) => {
      const { name, createDate, pageNum, pageSize } = values;
      const res = await api.categoryApi.getCategories({
        name,
        createDate: createDate ? createDate.join() : undefined,
        pageNum,
        pageSize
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

  // 分类与前台动态路由强联动：离开页面时若有增删改操作，触发重新初始化路由表
  useEffect(() => {
    return () => {
      if (isCategoryMutatedRef.current) {
        dispatch(setPhase({ phase: 'initializing' }));
      }
    };
  }, [dispatch]);

  const deleteCategories = useCallback(
    (ids: string[] | null) => {
      const targetIds = ids ?? selectedIds;
      if (!targetIds.length) return;

      modal.confirm({
        title: '系统提示',
        content: '您确定要删除该分类吗?',
        okText: '确认',
        cancelText: '取消',
        async onOk() {
          const res = await api.categoryApi.deleteCategory({ ids: targetIds });
          message.success(res.message);
          isCategoryMutatedRef.current = true;
          clearSelection();
          reload(true);
        }
      });
    },
    [modal, message, selectedIds, clearSelection, reload]
  );

  const columns = useMemo<TableColumnsType<DataType>>(
    () => [
      { title: '分类名', dataIndex: 'name', align: 'center' },
      { title: '路由标识', dataIndex: 'slug', align: 'center' },
      { title: '分类图标', dataIndex: 'icon', align: 'center' },
      { title: '创建时间', dataIndex: 'createdAt', align: 'center' },
      {
        title: '操作',
        dataIndex: 'action',
        align: 'center',
        fixed: 'right',
        width: 160,
        render: (_, record) => (
          <>
            <Tooltip placement="bottom" title="修改">
              <Button
                shape="circle"
                onClick={() => openEdit(record)}
                color="primary"
                variant="outlined"
                icon={<EditOutlined />}
                style={{ marginRight: '0.75rem' }}
              />
            </Tooltip>

            <Tooltip placement="bottom" title="删除">
              <Button
                shape="circle"
                onClick={() => deleteCategories([record.id])}
                danger
                icon={<DeleteOutlined />}
              />
            </Tooltip>
          </>
        )
      }
    ],
    [openEdit, deleteCategories]
  );

  const createOrUpdateCategory = () => {
    formRef.current?.validateForm().then(async (values) => {
      const { name = '', slug = '', icon = '' } = values;
      if (
        editingRow &&
        editingRow.name === name &&
        editingRow.slug === slug &&
        editingRow.icon === icon
      ) {
        message.warning('无修改项！！！');
        return;
      }

      await runWithSubmitting(async () => {
        if (editingRow) {
          const res = await api.categoryApi.updateCategory({
            id: editingRow.id,
            name,
            slug,
            icon
          });
          message.success(res.message);
        } else {
          const res = await api.categoryApi.createCategory({ name, slug, icon });
          message.success(res.message);
        }
        close();
        isCategoryMutatedRef.current = true;
        reload(true);
      });
    });
  };

  return (
    <div className="category-manage-container">
      <AdvancedForm<SearchFormValues>
        formItems={SEARCH_OPTIONS}
        handleSubmit={handleSearch}
        showFooter
        ref={searchFormRef}
      />

      <div className="category-management-main">
        <div className="category-function-buttons">
          <Button
            icon={<PlusOutlined />}
            color="primary"
            variant="solid"
            style={{ marginRight: '0.75rem' }}
            onClick={openCreate}
          >
            新增分类
          </Button>

          <Button
            danger
            icon={<DeleteOutlined />}
            disabled={!selectedIds.length}
            onClick={() => deleteCategories(null)}
          >
            批量删除
          </Button>
        </div>

        <Table<DataType>
          rowKey="id"
          rowSelection={rowSelection}
          columns={columns}
          dataSource={dataSource}
          scroll={{ x: 'max-content' }}
          loading={loading}
          pagination={tablePagination}
          onChange={handleTableChange}
        />
      </div>

      <Modal
        title={editingRow ? '修改分类' : '新增分类'}
        width="min(420px, calc(100vw - 24px))"
        classNames={{
          content: 'categories-modal',
          header: 'categories-modal-header',
          body: 'categories-modal-body'
        }}
        closable={{ 'aria-label': '新增/修改分类对话框按钮' }}
        maskClosable={false}
        open={open}
        confirmLoading={submitting}
        onCancel={close}
        afterOpenChange={(visible) => {
          if (visible && editingRow && formRef.current) {
            const { name, slug, icon } = editingRow;
            formRef.current.setFields({ name, slug, icon });
          }
        }}
        onOk={createOrUpdateCategory}
        destroyOnHidden
      >
        <BaseForm
          layout="horizontal"
          formItems={FORM_ITEMS}
          labelCol={6}
          wrapperCol={18}
          showFooter={false}
          ref={formRef}
        />
      </Modal>
    </div>
  );
};

export default Categories;
