/*
 * @Author: yolo
 * @Date: 2025-09-12 10:04:30
 * @LastEditors: yolo
 * @LastEditTime: 2026-12-19 22:58:00
 * @FilePath: /Blog/web/src/pages/admin/Tags/index.tsx
 * @Description: 标签管理页面（复用 useAdminTable 与 useCrudModal，补齐表单校验与防 loading 卡死）
 */

import { useCallback, useMemo, useRef } from 'react';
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
import { useAppSelector } from '@/store/hooks';

interface DataType {
  id: string;
  name: string;
  isBuiltin: boolean;
  createdAt: string;
}

interface SearchFormValues {
  name?: string;
  createDate?: string[];
  isBuiltin?: number;
}

interface FormValues {
  name: string;
}

const SEARCH_OPTIONS: AdvancedFormItem[] = [
  {
    label: '标签名',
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
  },
  {
    label: '是否内置',
    name: 'isBuiltin',
    type: 'select',
    options: [
      { label: '是', value: 1 },
      { label: '否', value: 0 }
    ],
    labelCol: 8,
    wrapperCol: 16
  }
];

const FORM_ITEMS: BaseFormItem[] = [
  {
    label: '标签名',
    name: 'name',
    type: 'input',
    required: true
  }
];

const Tags = () => {
  const { modal, message } = App.useApp();
  const { role } = useAppSelector((state) => state.userInfo);
  const searchFormRef = useRef<DynamicFormRef<SearchFormValues>>(null);
  const formRef = useRef<DynamicFormRef<FormValues>>(null);

  const { open, editingRow, submitting, openCreate, openEdit, close, runWithSubmitting } =
    useCrudModal<DataType>();

  const fetcher = useCallback(
    async (values: Partial<SearchFormValues> & { pageNum: number; pageSize: number }) => {
      const { name, createDate, isBuiltin, pageNum, pageSize } = values;
      const res = await api.tagApi.getTags({
        name,
        createDate: createDate ? createDate.join() : undefined,
        isBuiltin,
        pageNum,
        pageSize
      });
      return { list: res.data.list, total: res.data.total };
    },
    []
  );

  const getCheckboxProps = useCallback(
    (record: DataType) => ({
      disabled: role !== 1 && record.isBuiltin
    }),
    [role]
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
  } = useAdminTable<DataType, SearchFormValues>({ fetcher, getCheckboxProps });

  const deleteTags = useCallback(
    (ids: string[] | null) => {
      const targetIds = ids ?? selectedIds;
      if (!targetIds.length) return;

      modal.confirm({
        title: '系统提示',
        content: '您确定要删除该标签吗?',
        okText: '确认',
        cancelText: '取消',
        async onOk() {
          const res = await api.tagApi.deleteTag({ ids: targetIds });
          message.success(res.message);
          clearSelection();
          reload(true);
        }
      });
    },
    [modal, message, selectedIds, clearSelection, reload]
  );

  const columns = useMemo<TableColumnsType<DataType>>(
    () => [
      { title: '标签名', dataIndex: 'name', align: 'center' },
      { title: '创建时间', dataIndex: 'createdAt', align: 'center' },
      {
        title: '操作',
        dataIndex: 'action',
        align: 'center',
        fixed: 'right',
        width: 160,
        render: (_, record) => {
          const disabled = role !== 1 && record.isBuiltin;
          return (
            <>
              <Tooltip placement="bottom" title="修改">
                <Button
                  shape="circle"
                  onClick={() => openEdit(record)}
                  color="primary"
                  variant="outlined"
                  icon={<EditOutlined />}
                  disabled={disabled}
                  style={{ marginRight: '0.75rem' }}
                />
              </Tooltip>

              <Tooltip placement="bottom" title="删除">
                <Button
                  shape="circle"
                  onClick={() => deleteTags([record.id])}
                  danger
                  disabled={disabled}
                  icon={<DeleteOutlined />}
                />
              </Tooltip>
            </>
          );
        }
      }
    ],
    [role, openEdit, deleteTags]
  );

  // 严格执行表单必填校验后再提交，修复旧实现漏校验空字符串的缺陷
  const createOrUpdateTag = async () => {
    const values = await formRef.current?.validateForm();
    if (!values) return;

    const trimmedName = (values.name || '').trim();
    if (!trimmedName) {
      message.warning('标签名不能为空');
      return;
    }
    if (editingRow && trimmedName === editingRow.name) {
      message.warning('无修改项！！！');
      return;
    }

    await runWithSubmitting(async () => {
      if (editingRow) {
        const res = await api.tagApi.updateTag({ id: editingRow.id, name: trimmedName });
        message.success(res.message);
      } else {
        const res = await api.tagApi.createTag({ name: trimmedName });
        message.success(res.message);
      }
      close();
      reload(true);
    });
  };

  return (
    <div className="tag-manage-container">
      <AdvancedForm<SearchFormValues>
        formItems={SEARCH_OPTIONS}
        handleSubmit={handleSearch}
        showFooter
        ref={searchFormRef}
      />

      <div className="tag-management-main">
        <div className="tag-function-buttons">
          <Button
            icon={<PlusOutlined />}
            color="primary"
            variant="solid"
            style={{ marginRight: '0.75rem' }}
            onClick={openCreate}
          >
            新增标签
          </Button>

          <Button
            danger
            icon={<DeleteOutlined />}
            disabled={!selectedIds.length}
            onClick={() => deleteTags(null)}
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
        title={editingRow ? '修改标签' : '新增标签'}
        width="min(420px, calc(100vw - 24px))"
        classNames={{
          content: 'tags-modal',
          header: 'tags-modal-header',
          body: 'tags-modal-body'
        }}
        closable={{ 'aria-label': '新增/修改标签对话框按钮' }}
        maskClosable={false}
        open={open}
        confirmLoading={submitting}
        onCancel={close}
        afterOpenChange={(visible) => {
          if (visible && editingRow && formRef.current) {
            formRef.current.setField('name', editingRow.name);
          }
        }}
        onOk={createOrUpdateTag}
        destroyOnHidden
      >
        <BaseForm
          layout="horizontal"
          formItems={FORM_ITEMS}
          labelCol={5}
          wrapperCol={19}
          showFooter={false}
          ref={formRef}
        />
      </Modal>
    </div>
  );
};

export default Tags;
