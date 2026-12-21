/*
 * @Description: 超级管理员数据字典管理页面（PC 左右主从分栏 / 移动端 Tabs 切换，含 Redis 缓存即时失效）
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Button,
  Empty,
  Form,
  Input,
  InputNumber,
  Modal,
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
import { DeleteOutlined, EditOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import api from '@/api';
import type { DictOptionItem, DictTypeItem } from '@/api/services/dict';
import { invalidateClientDictCache } from '@/hooks/useDict';
import { useResponsive } from '@/hooks/useResponsive';
import styles from './index.module.scss';

const TAG_COLOR_OPTIONS = [
  'default',
  'blue',
  'cyan',
  'geekblue',
  'purple',
  'magenta',
  'red',
  'volcano',
  'orange',
  'gold',
  'lime',
  'green',
  'success',
  'warning',
  'error'
].map((c) => ({ label: <Tag color={c}>{c}</Tag>, value: c }));

interface DictTypeForm {
  code: string;
  name: string;
  description?: string;
  sortOrder?: number;
  isEnabled?: boolean;
}

interface DictItemForm {
  label: string;
  value: string;
  color: string;
  isDefault: boolean;
  isEnabled: boolean;
  sortOrder: number;
  remark?: string;
}

const Dictionaries = () => {
  const { isMobile, isDesktop, modalWidth } = useResponsive();
  const [mobileTab, setMobileTab] = useState<'types' | 'items'>('types');

  const [types, setTypes] = useState<DictTypeItem[]>([]);
  const [typesLoading, setTypesLoading] = useState(false);
  const [typeKeyword, setTypeKeyword] = useState('');
  const [activeType, setActiveType] = useState<DictTypeItem | null>(null);

  const [items, setItems] = useState<DictOptionItem[]>([]);
  const [itemsLoading, setItemsLoading] = useState(false);

  const [typeModalOpen, setTypeModalOpen] = useState(false);
  const [editingType, setEditingType] = useState<DictTypeItem | null>(null);
  const [typeSaving, setTypeSaving] = useState(false);
  const [typeForm] = Form.useForm<DictTypeForm>();

  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<DictOptionItem | null>(null);
  const [itemSaving, setItemSaving] = useState(false);
  const [itemForm] = Form.useForm<DictItemForm>();

  const loadTypes = useCallback(async (kw?: string) => {
    setTypesLoading(true);
    try {
      const res = await api.dictApi.getDictTypes({ keyword: (kw ?? '').trim() || undefined });
      const list = res.data || [];
      setTypes(list);
      setActiveType((prev) => {
        if (!list.length) return null;
        if (prev) {
          const found = list.find((t) => String(t.id) === String(prev.id));
          if (found) return found;
        }
        return list[0] ?? null;
      });
    } finally {
      setTypesLoading(false);
    }
  }, []);

  const loadItems = useCallback(async (typeId?: string) => {
    if (!typeId) {
      setItems([]);
      return;
    }
    setItemsLoading(true);
    try {
      const res = await api.dictApi.getDictItems({ dictTypeId: typeId });
      setItems(res.data || []);
    } finally {
      setItemsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTypes('');
  }, [loadTypes]);

  useEffect(() => {
    void loadItems(activeType?.id);
  }, [activeType?.id, loadItems]);

  const openCreateType = () => {
    setEditingType(null);
    typeForm.resetFields();
    typeForm.setFieldsValue({ isEnabled: true, sortOrder: 10 });
    setTypeModalOpen(true);
  };

  const openEditType = (t: DictTypeItem) => {
    setEditingType(t);
    typeForm.setFieldsValue({
      code: t.code,
      name: t.name,
      description: t.description,
      sortOrder: t.sortOrder,
      isEnabled: t.isEnabled
    });
    setTypeModalOpen(true);
  };

  const handleSaveType = async () => {
    const values = await typeForm.validateFields();
    setTypeSaving(true);
    try {
      if (editingType) {
        const res = await api.dictApi.updateDictType(editingType.id, values);
        message.success(res.message);
        invalidateClientDictCache(editingType.code);
      } else {
        const res = await api.dictApi.createDictType(values);
        message.success(res.message);
      }
      setTypeModalOpen(false);
      await loadTypes(typeKeyword);
    } finally {
      setTypeSaving(false);
    }
  };

  const handleDeleteType = async (t: DictTypeItem) => {
    const res = await api.dictApi.deleteDictType(t.id);
    message.success(res.message);
    invalidateClientDictCache(t.code);
    await loadTypes(typeKeyword);
  };

  const openCreateItem = () => {
    if (!activeType) return;
    setEditingItem(null);
    itemForm.resetFields();
    itemForm.setFieldsValue({ color: 'default', isDefault: false, isEnabled: true, sortOrder: 10 });
    setItemModalOpen(true);
  };

  const openEditItem = useCallback(
    (item: DictOptionItem) => {
      setEditingItem(item);
      itemForm.setFieldsValue({
        label: item.label,
        value: item.value,
        color: item.color,
        isDefault: Boolean(item.isDefault),
        isEnabled: item.isEnabled ?? true,
        sortOrder: item.sortOrder ?? 0,
        remark: item.remark || ''
      });
      setItemModalOpen(true);
    },
    [itemForm]
  );

  const handleSaveItem = async () => {
    if (!activeType) return;
    const values = await itemForm.validateFields();
    setItemSaving(true);
    try {
      if (editingItem) {
        const res = await api.dictApi.updateDictItem(editingItem.id, values);
        message.success(res.message);
      } else {
        const res = await api.dictApi.createDictItem({
          dictTypeId: activeType.id,
          ...values
        });
        message.success(res.message);
      }
      invalidateClientDictCache(activeType.code);
      setItemModalOpen(false);
      await Promise.all([loadItems(activeType.id), loadTypes(typeKeyword)]);
    } finally {
      setItemSaving(false);
    }
  };

  const handleDeleteItem = useCallback(
    async (item: DictOptionItem) => {
      if (!activeType) return;
      const res = await api.dictApi.deleteDictItem(item.id);
      message.success(res.message);
      invalidateClientDictCache(activeType.code);
      await Promise.all([loadItems(activeType.id), loadTypes(typeKeyword)]);
    },
    [activeType, loadItems, loadTypes, typeKeyword]
  );

  const itemColumns = useMemo<TableColumnsType<DictOptionItem>>(
    () => [
      {
        title: '展示预览',
        dataIndex: 'label',
        render: (val: string, record) => <Tag color={record.color || 'default'}>{val}</Tag>
      },
      {
        title: '存储值',
        dataIndex: 'value',
        render: (val: string) => <code>{val}</code>
      },
      {
        title: '排序',
        dataIndex: 'sortOrder',
        align: 'center',
        width: 72
      },
      {
        title: '属性',
        key: 'flags',
        width: 120,
        render: (_, record) => (
          <Space size={4} wrap>
            {record.isDefault && <Tag color="blue">默认</Tag>}
            {record.isBuiltin && <Tag color="gold">内置</Tag>}
          </Space>
        )
      },
      {
        title: '状态',
        dataIndex: 'isEnabled',
        align: 'center',
        width: 84,
        render: (val?: boolean) =>
          val !== false ? <Tag color="success">启用</Tag> : <Tag color="default">停用</Tag>
      },
      {
        title: '操作',
        key: 'actions',
        fixed: 'right',
        width: 140,
        render: (_, record) => (
          <Space size={4}>
            <Button
              type="link"
              size="small"
              icon={<EditOutlined />}
              onClick={() => openEditItem(record)}
            >
              编辑
            </Button>
            {!record.isBuiltin && (
              <Popconfirm
                title="确认删除该字典项？"
                okText="删除"
                cancelText="取消"
                onConfirm={() => void handleDeleteItem(record)}
              >
                <Button type="link" size="small" danger icon={<DeleteOutlined />}>
                  删除
                </Button>
              </Popconfirm>
            )}
          </Space>
        )
      }
    ],
    [openEditItem, handleDeleteItem]
  );

  const typesPanel = (
    <div className={styles.card}>
      <div className={styles.cardHeader}>
        <span className={styles.cardTitle}>字典类型（{types.length}）</span>
        <Button type="primary" size="small" icon={<PlusOutlined />} onClick={openCreateType}>
          新增类型
        </Button>
      </div>
      <Input.Search
        allowClear
        placeholder="搜索字典名称或编码"
        value={typeKeyword}
        onChange={(e) => setTypeKeyword(e.target.value)}
        onSearch={(val) => void loadTypes(val)}
        style={{ marginBottom: 12 }}
      />
      <div className={styles.typeList}>
        {typesLoading && !types.length ? (
          <Empty description="加载中..." />
        ) : types.length === 0 ? (
          <Empty description="暂无字典类型" />
        ) : (
          types.map((t) => (
            <div
              key={t.id}
              className={`${styles.typeItem}${activeType?.id === t.id ? ` ${styles.active}` : ''}`}
              onClick={() => {
                setActiveType(t);
                if (!isDesktop) setMobileTab('items');
              }}
            >
              <div className={styles.typeMeta}>
                <div className={styles.typeName}>
                  <span>{t.name}</span>
                  {t.isBuiltin && <Tag color="gold">内置</Tag>}
                  {!t.isEnabled && <Tag color="default">停用</Tag>}
                </div>
                <div className={styles.typeCode}>
                  {t.code} · {t.itemCount ?? 0} 项
                </div>
              </div>
              <Space size={2} onClick={(e) => e.stopPropagation()}>
                <Button
                  type="text"
                  size="small"
                  icon={<EditOutlined />}
                  onClick={() => openEditType(t)}
                />
                {!t.isBuiltin && (
                  <Popconfirm
                    title="删除后下属字典项将一并删除，确认？"
                    okText="删除"
                    cancelText="取消"
                    onConfirm={() => void handleDeleteType(t)}
                  >
                    <Button type="text" size="small" danger icon={<DeleteOutlined />} />
                  </Popconfirm>
                )}
              </Space>
            </div>
          ))
        )}
      </div>
    </div>
  );

  const itemsPanel = (
    <div className={styles.card}>
      <div className={styles.cardHeader}>
        <span className={styles.cardTitle}>
          {activeType ? `字典项：${activeType.name}（${activeType.code}）` : '字典项明细'}
        </span>
        <Space size={8} wrap>
          <Button
            size="small"
            icon={<ReloadOutlined />}
            disabled={!activeType}
            onClick={() => void loadItems(activeType?.id)}
          >
            刷新
          </Button>
          <Button
            type="primary"
            size="small"
            icon={<PlusOutlined />}
            disabled={!activeType}
            onClick={openCreateItem}
          >
            新增字典项
          </Button>
        </Space>
      </div>

      {activeType ? (
        <Table<DictOptionItem>
          rowKey="id"
          columns={itemColumns}
          dataSource={items}
          loading={itemsLoading}
          scroll={{ x: 'max-content' }}
          size={isMobile ? 'small' : 'middle'}
          pagination={{ pageSize: 10, simple: isMobile, hideOnSinglePage: true }}
        />
      ) : (
        <Empty description="请先选择左侧字典类型" />
      )}
    </div>
  );

  return (
    <div className={styles.container}>
      {isDesktop ? (
        <div className={styles.splitGrid}>
          {typesPanel}
          {itemsPanel}
        </div>
      ) : (
        <Tabs
          activeKey={mobileTab}
          onChange={(k) => setMobileTab(k as 'types' | 'items')}
          items={[
            { key: 'types', label: `字典类型 (${types.length})`, children: typesPanel },
            {
              key: 'items',
              label: activeType ? `字典项：${activeType.name}` : '字典项明细',
              children: itemsPanel
            }
          ]}
        />
      )}

      <Modal
        title={editingType ? '编辑字典类型' : '新增字典类型'}
        open={typeModalOpen}
        width={modalWidth(480)}
        onCancel={() => setTypeModalOpen(false)}
        onOk={() => void handleSaveType()}
        confirmLoading={typeSaving}
        destroyOnHidden
      >
        <Form form={typeForm} layout="vertical" style={{ marginTop: 12 }}>
          <Form.Item
            label="字典编码"
            name="code"
            rules={[
              { required: true, message: '请输入字典编码' },
              { pattern: /^[a-z][a-z0-9_]{1,63}$/, message: '仅支持小写字母、数字和下划线' }
            ]}
          >
            <Input disabled={Boolean(editingType?.isBuiltin)} placeholder="如 comment_status" />
          </Form.Item>
          <Form.Item
            label="字典名称"
            name="name"
            rules={[{ required: true, message: '请输入字典名称' }]}
          >
            <Input placeholder="如 评论状态" />
          </Form.Item>
          <Form.Item label="说明" name="description">
            <Input.TextArea rows={2} maxLength={255} />
          </Form.Item>
          <Form.Item label="排序" name="sortOrder">
            <InputNumber min={0} max={9999} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item label="启用状态" name="isEnabled" valuePropName="checked">
            <Switch checkedChildren="启用" unCheckedChildren="停用" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={editingItem ? '编辑字典项' : '新增字典项'}
        open={itemModalOpen}
        width={modalWidth(480)}
        onCancel={() => setItemModalOpen(false)}
        onOk={() => void handleSaveItem()}
        confirmLoading={itemSaving}
        destroyOnHidden
      >
        <Form form={itemForm} layout="vertical" style={{ marginTop: 12 }}>
          <Form.Item
            label="展示文本（label）"
            name="label"
            rules={[{ required: true, message: '请输入展示文本' }]}
          >
            <Input placeholder="如 已发布" />
          </Form.Item>
          <Form.Item
            label="存储值（value）"
            name="value"
            rules={[{ required: true, message: '请输入存储值' }]}
          >
            <Input disabled={Boolean(editingItem?.isBuiltin)} placeholder="如 1" />
          </Form.Item>
          <Form.Item label="徽章颜色" name="color">
            <Select options={TAG_COLOR_OPTIONS} />
          </Form.Item>
          <Form.Item label="排序" name="sortOrder">
            <InputNumber min={0} max={9999} style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item label="默认项" name="isDefault" valuePropName="checked">
            <Switch checkedChildren="是" unCheckedChildren="否" />
          </Form.Item>
          <Form.Item label="启用状态" name="isEnabled" valuePropName="checked">
            <Switch checkedChildren="启用" unCheckedChildren="停用" />
          </Form.Item>
          <Form.Item label="备注" name="remark">
            <Input.TextArea rows={2} maxLength={255} />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default Dictionaries;
