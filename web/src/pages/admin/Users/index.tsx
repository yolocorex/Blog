/*
 * @Description: 后台用户管理页面（RBAC 角色分配、用户资料与社交链接维护、定时/永久禁言设置与一键解禁）
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  App,
  Avatar,
  Button,
  DatePicker,
  Form,
  Input,
  Modal,
  Radio,
  Select,
  Space,
  Table,
  Tag,
  Tooltip
} from 'antd';
import {
  CheckCircleOutlined,
  DeleteOutlined,
  EditOutlined,
  GithubOutlined,
  LockOutlined,
  ReloadOutlined,
  StopOutlined,
  UnlockOutlined,
  UserOutlined
} from '@ant-design/icons';
import type { TableColumnsType } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import AdvancedForm from '@/components/DynamicForm/AdvancedForm';
import GiteeIcon from '@/components/Icons/GiteeIcon';
import type { AdvancedFormItem, DynamicFormRef } from '@/components/DynamicForm/types';
import { useAdminTable } from '@/hooks/useAdminTable';
import { useResponsive } from '@/hooks/useResponsive';
import api from '@/api';
import type { RoleOption } from '@/api/services/role';

interface DataType {
  id: string;
  username: string;
  avatar: string;
  email: string;
  bio?: string;
  githubUrl?: string;
  giteeUrl?: string;
  roleId?: string;
  roleCode?: string;
  roleName?: string;
  role: number;
  banned: boolean;
  bannedUntil?: string | null;
  banReason?: string | null;
  isLocked?: boolean;
  lockType?: 'auto' | 'manual' | null;
  lockedUntil?: string | null;
  lockReason?: string | null;
  failedLoginAttempts?: number;
  articleCount?: number;
  followerCount?: number;
  followingCount?: number;
  createdAt: string;
  deletedAt: string | null;
}

interface SearchFormValues {
  username?: string;
  roleId?: string;
  registerDate?: string[];
  isDeleted?: number;
  lockStatus?: 'all' | 'locked' | 'normal';
}

type BanDurationPreset = '7d' | '15d' | '30d' | '365d' | 'custom' | 'permanent';
type LockDurationPreset = '1h' | '24h' | '7d' | '30d' | 'custom' | 'permanent';

interface BanFormValues {
  preset: BanDurationPreset;
  customUntil?: Dayjs | null;
  banReason?: string;
}

interface LockFormValues {
  preset: LockDurationPreset;
  customUntil?: Dayjs | null;
  lockReason?: string;
}

interface EditProfileFormValues {
  username: string;
  bio?: string;
  githubUrl?: string;
  giteeUrl?: string;
}

const DEFAULT_ROLE_OPTIONS = [
  { label: '普通管理员', value: '2' },
  { label: '普通用户', value: '3' }
];

const HTTP_URL_REGEX = /^https?:\/\/.+/i;

const Users = () => {
  const { modal, message } = App.useApp();
  const searchFormRef = useRef<DynamicFormRef<SearchFormValues>>(null);
  const { isMobile } = useResponsive();
  const [roleOptions, setRoleOptions] =
    useState<{ label: string; value: string }[]>(DEFAULT_ROLE_OPTIONS);

  // 编辑用户资料弹窗
  const [editingUser, setEditingUser] = useState<DataType | null>(null);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileForm] = Form.useForm<EditProfileFormValues>();

  // 定时/永久禁言设置弹窗
  const [banTarget, setBanTarget] = useState<DataType | null>(null);
  const [banSaving, setBanSaving] = useState(false);
  const [banForm] = Form.useForm<BanFormValues>();
  const watchedBanPreset = Form.useWatch('preset', banForm);

  // 定时/永久锁定禁止登录设置弹窗
  const [lockTarget, setLockTarget] = useState<DataType | null>(null);
  const [lockSaving, setLockSaving] = useState(false);
  const [lockForm] = Form.useForm<LockFormValues>();
  const watchedLockPreset = Form.useWatch('preset', lockForm);

  useEffect(() => {
    api.roleApi
      .getRoleOptions()
      .then((res) => {
        const list = (res.data || [])
          .filter((r: RoleOption) => r.code !== 'guest')
          .map((r: RoleOption) => ({ label: r.name, value: String(r.id) }));
        if (list.length > 0) setRoleOptions(list);
      })
      .catch(() => {
        // 保留兜底选项
      });
  }, []);

  const searchOptions = useMemo<AdvancedFormItem[]>(
    () => [
      {
        label: '用户名',
        name: 'username',
        type: 'input',
        labelCol: 6,
        wrapperCol: 18
      },
      {
        label: '角色',
        name: 'roleId',
        type: 'select',
        options: roleOptions,
        labelCol: 6,
        wrapperCol: 18
      },
      {
        label: '注册时间',
        name: 'registerDate',
        type: 'rangePicker',
        labelCol: 7,
        wrapperCol: 17
      },
      {
        label: '是否注销',
        name: 'isDeleted',
        type: 'select',
        options: [
          { label: '否', value: 0 },
          { label: '是', value: 1 }
        ],
        labelCol: 7,
        wrapperCol: 17
      },
      {
        label: '登录状态',
        name: 'lockStatus',
        type: 'select',
        options: [
          { label: '正常', value: 'normal' },
          { label: '已锁定', value: 'locked' }
        ],
        labelCol: 7,
        wrapperCol: 17
      }
    ],
    [roleOptions]
  );

  const fetcher = useCallback(
    async (values: Partial<SearchFormValues> & { pageNum: number; pageSize: number }) => {
      const { username, roleId, registerDate, isDeleted, lockStatus, pageNum, pageSize } = values;
      const res = await api.userApi.getUsers({
        username,
        roleId,
        registerDate: registerDate ? registerDate.join() : undefined,
        isDeleted,
        lockStatus,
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

  const handleRoleChange = useCallback(
    async (nextRoleId: string, id: string) => {
      const res = await api.userApi.adminUpdateUser(id, { roleId: nextRoleId });
      message.success(res.message);
      reload();
    },
    [message, reload]
  );

  const openLockModal = useCallback(
    (record: DataType) => {
      setLockTarget(record);
      lockForm.setFieldsValue({
        preset: record.isLocked && !record.lockedUntil ? 'permanent' : '24h',
        customUntil: record.lockedUntil ? dayjs(record.lockedUntil) : null,
        lockReason: record.lockReason || ''
      });
    },
    [lockForm]
  );

  const handleSubmitLock = useCallback(async () => {
    if (!lockTarget) return;
    const values = await lockForm.validateFields();
    let lockedUntil: string | null = null;
    if (values.preset === '1h') {
      lockedUntil = dayjs().add(1, 'hour').toISOString();
    } else if (values.preset === '24h') {
      lockedUntil = dayjs().add(24, 'hour').toISOString();
    } else if (values.preset === '7d') {
      lockedUntil = dayjs().add(7, 'day').toISOString();
    } else if (values.preset === '30d') {
      lockedUntil = dayjs().add(30, 'day').toISOString();
    } else if (values.preset === 'custom') {
      if (!values.customUntil || values.customUntil.valueOf() <= Date.now()) {
        message.warning('自定义锁定到期时间必须晚于当前时间');
        return;
      }
      lockedUntil = values.customUntil.toISOString();
    }

    setLockSaving(true);
    try {
      const res = await api.userApi.lockUser(lockTarget.id, {
        lockedUntil,
        lockReason: values.lockReason?.trim() || ''
      });
      message.success(res.message || '账号已锁定并强制下线');
      setLockTarget(null);
      reload();
    } finally {
      setLockSaving(false);
    }
  }, [lockTarget, lockForm, message, reload]);

  const handleUnlock = useCallback(
    (record: DataType) => {
      modal.confirm({
        title: `解除账号锁定 - ${record.username}`,
        content: '解除锁定后将同步清空防暴力破解失败计数，该用户可立即重新登录。确定继续吗？',
        okText: '确认解锁',
        cancelText: '取消',
        async onOk() {
          const res = await api.userApi.unlockUser(record.id);
          message.success(res.message || '已解除该账号锁定');
          reload();
        }
      });
    },
    [modal, message, reload]
  );

  const openEditProfile = useCallback(
    (record: DataType) => {
      setEditingUser(record);
      profileForm.setFieldsValue({
        username: record.username,
        bio: record.bio || '',
        githubUrl: record.githubUrl || '',
        giteeUrl: record.giteeUrl || ''
      });
    },
    [profileForm]
  );

  const handleSaveProfile = async () => {
    if (!editingUser) return;
    const values = await profileForm.validateFields();
    setProfileSaving(true);
    try {
      const res = await api.userApi.adminUpdateUser(editingUser.id, {
        username: values.username.trim(),
        bio: (values.bio || '').trim(),
        githubUrl: (values.githubUrl || '').trim(),
        giteeUrl: (values.giteeUrl || '').trim()
      });
      message.success(res.message);
      setEditingUser(null);
      reload();
    } finally {
      setProfileSaving(false);
    }
  };

  const openBanModal = useCallback(
    (record: DataType) => {
      setBanTarget(record);
      banForm.setFieldsValue({
        preset: record.banned && !record.bannedUntil ? 'permanent' : '7d',
        customUntil: record.bannedUntil ? dayjs(record.bannedUntil) : dayjs().add(7, 'day'),
        banReason: record.banReason || ''
      });
    },
    [banForm]
  );

  const handleSubmitBan = async () => {
    if (!banTarget) return;
    const values = await banForm.validateFields();
    let bannedUntil: string | null = null;
    const now = dayjs();

    if (values.preset === '7d') bannedUntil = now.add(7, 'day').toISOString();
    else if (values.preset === '15d') bannedUntil = now.add(15, 'day').toISOString();
    else if (values.preset === '30d') bannedUntil = now.add(30, 'day').toISOString();
    else if (values.preset === '365d') bannedUntil = now.add(365, 'day').toISOString();
    else if (values.preset === 'custom') {
      if (!values.customUntil || values.customUntil.isBefore(now)) {
        message.warning('请选择晚于当前时间的禁言截止时间');
        return;
      }
      bannedUntil = values.customUntil.toISOString();
    } else {
      bannedUntil = null;
    }

    setBanSaving(true);
    try {
      const res = await api.userApi.adminUpdateUser(banTarget.id, {
        banned: true,
        bannedUntil,
        banReason: (values.banReason || '').trim() || null
      });
      message.success(res.message || '已设置禁言');
      setBanTarget(null);
      reload();
    } finally {
      setBanSaving(false);
    }
  };

  const handleUnban = useCallback(
    async (record: DataType) => {
      const res = await api.userApi.adminUpdateUser(record.id, {
        banned: false,
        bannedUntil: null,
        banReason: null
      });
      message.success(res.message || '已解除禁言');
      reload();
    },
    [message, reload]
  );

  const confirmOperateUsers = useCallback(
    (ids: string[] | null, type: 'delete' | 'restore') => {
      const targetIds = ids ?? selectedIds;
      if (!targetIds.length) return;

      modal.confirm({
        title: '系统提示',
        content: type === 'delete' ? '您确定要删除该用户吗?' : '您确定要恢复该用户吗?',
        okText: '确认',
        cancelText: '取消',
        async onOk() {
          const fn = type === 'restore' ? api.userApi.restoreUser : api.userApi.deleteUser;
          const res = await fn({ ids: targetIds });
          message.success(res.message);
          clearSelection();
          reload();
        }
      });
    },
    [modal, message, selectedIds, clearSelection, reload]
  );

  const columns = useMemo<TableColumnsType<DataType>>(
    () => [
      {
        title: '用户',
        dataIndex: 'username',
        width: 190,
        render: (value: string, record) => (
          <Space size={10}>
            <Avatar size={36} src={record.avatar || undefined} icon={<UserOutlined />} />
            <div>
              <div
                style={{
                  fontWeight: 600,
                  color: record.deletedAt ? 'var(--yolo-danger)' : undefined
                }}
              >
                {value}
              </div>
              <div style={{ fontSize: 12, color: 'var(--yolo-text-secondary)' }}>
                {record.email}
              </div>
            </div>
          </Space>
        )
      },
      {
        title: '资料与社交',
        key: 'social',
        width: 220,
        render: (_, record) => (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div
              style={{
                fontSize: 12,
                color: 'var(--yolo-text-secondary)',
                maxWidth: 200,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap'
              }}
              title={record.bio || ''}
            >
              {record.bio || '未设置个性签名'}
            </div>
            <Space size={6}>
              {record.githubUrl && (
                <Tooltip title={record.githubUrl}>
                  <a href={record.githubUrl} target="_blank" rel="noopener noreferrer">
                    <Tag icon={<GithubOutlined />} style={{ marginInlineEnd: 0 }}>
                      GitHub
                    </Tag>
                  </a>
                </Tooltip>
              )}
              {record.giteeUrl && (
                <Tooltip title={record.giteeUrl}>
                  <a href={record.giteeUrl} target="_blank" rel="noopener noreferrer">
                    <Tag icon={<GiteeIcon />} style={{ marginInlineEnd: 0 }}>
                      Gitee
                    </Tag>
                  </a>
                </Tooltip>
              )}
            </Space>
          </div>
        )
      },
      {
        title: '创作与粉丝',
        key: 'stats',
        align: 'center',
        width: 150,
        render: (_, record) => (
          <div
            style={{
              display: 'inline-flex',
              gap: 10,
              fontSize: 12,
              fontVariantNumeric: 'tabular-nums',
              color: 'var(--yolo-text-secondary)'
            }}
          >
            <span>文章 {record.articleCount ?? 0}</span>
            <span>粉丝 {record.followerCount ?? 0}</span>
            <span>关注 {record.followingCount ?? 0}</span>
          </div>
        )
      },
      {
        title: 'RBAC 角色',
        dataIndex: 'roleId',
        align: 'center',
        width: 160,
        render: (value: string | undefined, record) =>
          record.roleCode === 'super_admin' ? (
            <Tag color="red">{record.roleName || '超级管理员'}</Tag>
          ) : (
            <Select
              size="small"
              style={{ width: 132 }}
              options={roleOptions}
              value={value ? String(value) : String(record.role)}
              onChange={(nextVal) => void handleRoleChange(nextVal, record.id)}
            />
          )
      },
      {
        title: '禁言状态',
        dataIndex: 'banned',
        align: 'center',
        width: 180,
        render: (value: boolean, record) => {
          if (!value) {
            return (
              <Space size={6}>
                <Tag color="green" style={{ marginInlineEnd: 0 }}>
                  正常
                </Tag>
                <Button
                  type="link"
                  size="small"
                  style={{ padding: 0 }}
                  onClick={() => openBanModal(record)}
                >
                  禁言
                </Button>
              </Space>
            );
          }

          const untilLabel = record.bannedUntil
            ? `至 ${dayjs(record.bannedUntil).format('MM-DD HH:mm')}`
            : '永久禁言';

          return (
            <Space direction="vertical" size={2} align="center">
              <Tooltip title={record.banReason ? `原因：${record.banReason}` : untilLabel}>
                <Tag color="error" icon={<StopOutlined />} style={{ marginInlineEnd: 0 }}>
                  {untilLabel}
                </Tag>
              </Tooltip>
              <Space size={8}>
                <Button
                  type="link"
                  size="small"
                  style={{ padding: 0, height: 'auto', fontSize: 12 }}
                  onClick={() => openBanModal(record)}
                >
                  调整时长
                </Button>
                <Button
                  type="link"
                  size="small"
                  style={{ padding: 0, height: 'auto', fontSize: 12 }}
                  icon={<CheckCircleOutlined />}
                  onClick={() => void handleUnban(record)}
                >
                  解禁
                </Button>
              </Space>
            </Space>
          );
        }
      },
      {
        title: '登录安全',
        dataIndex: 'isLocked',
        align: 'center',
        width: 190,
        render: (value: boolean | undefined, record) => {
          const isSuper = record.roleCode === 'super_admin' || Number(record.role) === 1;
          if (!value) {
            return (
              <Space size={6}>
                <Tag color="green" style={{ marginInlineEnd: 0 }}>
                  正常
                </Tag>
                {!isSuper && (
                  <Button
                    type="link"
                    size="small"
                    danger
                    style={{ padding: 0 }}
                    icon={<LockOutlined />}
                    onClick={() => openLockModal(record)}
                  >
                    锁定
                  </Button>
                )}
              </Space>
            );
          }

          const isAuto = record.lockType === 'auto';
          const untilLabel = record.lockedUntil
            ? `至 ${dayjs(record.lockedUntil).format('MM-DD HH:mm')}`
            : '永久锁定';
          const tooltipText = [
            isAuto ? '触发方式：防暴力破解自动锁定' : '触发方式：管理员手动锁定',
            record.lockedUntil
              ? `解锁时间：${dayjs(record.lockedUntil).format('YYYY-MM-DD HH:mm')}`
              : '解锁时间：需管理员手动解除',
            record.failedLoginAttempts ? `连续失败：${record.failedLoginAttempts} 次` : '',
            record.lockReason ? `原因：${record.lockReason}` : ''
          ]
            .filter(Boolean)
            .join(' | ');

          return (
            <Space direction="vertical" size={2} align="center">
              <Tooltip title={tooltipText}>
                <Tag
                  color={isAuto ? 'warning' : 'error'}
                  icon={<LockOutlined />}
                  style={{ marginInlineEnd: 0 }}
                >
                  {isAuto ? `暴破锁定 · ${untilLabel}` : untilLabel}
                </Tag>
              </Tooltip>
              <Space size={8}>
                {!isSuper && (
                  <Button
                    type="link"
                    size="small"
                    style={{ padding: 0, height: 'auto', fontSize: 12 }}
                    onClick={() => openLockModal(record)}
                  >
                    调整时长
                  </Button>
                )}
                <Button
                  type="link"
                  size="small"
                  style={{ padding: 0, height: 'auto', fontSize: 12 }}
                  icon={<UnlockOutlined />}
                  onClick={() => handleUnlock(record)}
                >
                  解锁
                </Button>
              </Space>
            </Space>
          );
        }
      },
      { title: '注册时间', dataIndex: 'createdAt', align: 'center', width: 165 },
      {
        title: '操作',
        dataIndex: 'action',
        align: 'center',
        fixed: 'right',
        width: 120,
        render: (_, record) => (
          <Space size={6}>
            <Tooltip title="编辑用户资料">
              <Button
                size="small"
                shape="circle"
                icon={<EditOutlined />}
                onClick={() => openEditProfile(record)}
              />
            </Tooltip>
            {record.deletedAt ? (
              <Tooltip title="恢复用户">
                <Button
                  size="small"
                  shape="circle"
                  onClick={() => confirmOperateUsers([record.id], 'restore')}
                  color="primary"
                  variant="outlined"
                  icon={<ReloadOutlined />}
                />
              </Tooltip>
            ) : (
              <Tooltip title="删除用户">
                <Button
                  size="small"
                  shape="circle"
                  onClick={() => confirmOperateUsers([record.id], 'delete')}
                  danger
                  icon={<DeleteOutlined />}
                />
              </Tooltip>
            )}
          </Space>
        )
      }
    ],
    [
      roleOptions,
      handleRoleChange,
      openBanModal,
      handleUnban,
      openLockModal,
      handleUnlock,
      openEditProfile,
      confirmOperateUsers
    ]
  );

  return (
    <div className="user-manage-container">
      <AdvancedForm<SearchFormValues>
        formItems={searchOptions}
        handleSubmit={handleSearch}
        showFooter
        ref={searchFormRef}
      />

      <div className="user-management-main">
        <div className="user-function-buttons">
          <Button
            danger
            icon={<DeleteOutlined />}
            disabled={!selectedIds.length}
            onClick={() => confirmOperateUsers(null, 'delete')}
          >
            批量删除
          </Button>

          <Button
            color="primary"
            variant="outlined"
            icon={<ReloadOutlined />}
            disabled={!selectedIds.length}
            onClick={() => confirmOperateUsers(null, 'restore')}
          >
            批量恢复
          </Button>
        </div>

        <Table<DataType>
          rowKey="id"
          rowSelection={rowSelection}
          columns={columns}
          dataSource={dataSource}
          scroll={{ x: 'max-content' }}
          size={isMobile ? 'small' : 'middle'}
          loading={loading}
          pagination={{ ...tablePagination, simple: isMobile }}
          onChange={handleTableChange}
        />
      </div>

      {/* 编辑用户资料弹窗 */}
      <Modal
        title={editingUser ? `维护用户资料 - ${editingUser.username}` : '维护用户资料'}
        open={Boolean(editingUser)}
        confirmLoading={profileSaving}
        onOk={() => void handleSaveProfile()}
        onCancel={() => setEditingUser(null)}
        destroyOnHidden
      >
        <Form form={profileForm} layout="vertical">
          <Form.Item
            label="用户名"
            name="username"
            rules={[
              { required: true, message: '请输入用户名' },
              {
                pattern: /^[\u4e00-\u9fa5a-zA-Z0-9-_]{4,16}$/,
                message: '用户名由中文、字母、横杠和下划线组成，长度 4-16 位'
              }
            ]}
          >
            <Input maxLength={16} />
          </Form.Item>
          <Form.Item label="个性签名" name="bio">
            <Input.TextArea rows={3} maxLength={255} showCount placeholder="用户个性签名" />
          </Form.Item>
          <Form.Item
            label="GitHub 地址"
            name="githubUrl"
            rules={[
              {
                validator: (_, val) =>
                  !val || HTTP_URL_REGEX.test(String(val).trim())
                    ? Promise.resolve()
                    : Promise.reject(new Error('必须以 http:// 或 https:// 开头'))
              }
            ]}
          >
            <Input prefix={<GithubOutlined />} allowClear placeholder="https://github.com/..." />
          </Form.Item>
          <Form.Item
            label="Gitee 地址"
            name="giteeUrl"
            rules={[
              {
                validator: (_, val) =>
                  !val || HTTP_URL_REGEX.test(String(val).trim())
                    ? Promise.resolve()
                    : Promise.reject(new Error('必须以 http:// 或 https:// 开头'))
              }
            ]}
          >
            <Input prefix={<GiteeIcon />} allowClear placeholder="https://gitee.com/..." />
          </Form.Item>
        </Form>
      </Modal>

      {/* 定时 / 永久禁言配置弹窗 */}
      <Modal
        title={banTarget ? `禁言设置 - ${banTarget.username}` : '禁言设置'}
        open={Boolean(banTarget)}
        confirmLoading={banSaving}
        okText="确认禁言"
        okButtonProps={{ danger: true }}
        onOk={() => void handleSubmitBan()}
        onCancel={() => setBanTarget(null)}
        destroyOnHidden
      >
        <Form form={banForm} layout="vertical">
          <Form.Item
            label="禁言时长"
            name="preset"
            rules={[{ required: true, message: '请选择禁言时长' }]}
          >
            <Radio.Group optionType="button" buttonStyle="solid">
              <Space wrap size={[8, 8]}>
                <Radio.Button value="7d">一周（7天）</Radio.Button>
                <Radio.Button value="15d">半个月（15天）</Radio.Button>
                <Radio.Button value="30d">一个月（30天）</Radio.Button>
                <Radio.Button value="365d">一年（365天）</Radio.Button>
                <Radio.Button value="custom">自定义时间</Radio.Button>
                <Radio.Button value="permanent">永久禁言</Radio.Button>
              </Space>
            </Radio.Group>
          </Form.Item>

          {watchedBanPreset === 'custom' && (
            <Form.Item
              label="自定义禁言截止时间"
              name="customUntil"
              rules={[{ required: true, message: '请选择禁言截止时间' }]}
            >
              <DatePicker
                showTime
                style={{ width: '100%' }}
                disabledDate={(current) => Boolean(current && current < dayjs().startOf('day'))}
                placeholder="选择禁言到期时间"
              />
            </Form.Item>
          )}

          <Form.Item label="禁言原因（选填，将提示给被禁言用户）" name="banReason">
            <Input.TextArea
              rows={3}
              maxLength={255}
              showCount
              placeholder="例如：发布违规广告或不当言论"
            />
          </Form.Item>
        </Form>
      </Modal>

      {/* 定时 / 永久账户锁定禁止登录配置弹窗 */}
      <Modal
        title={lockTarget ? `锁定账户禁止登录 - ${lockTarget.username}` : '锁定账户禁止登录'}
        open={Boolean(lockTarget)}
        confirmLoading={lockSaving}
        okText="确认锁定并踢下线"
        okButtonProps={{ danger: true }}
        onOk={() => void handleSubmitLock()}
        onCancel={() => setLockTarget(null)}
        destroyOnHidden
      >
        <Form form={lockForm} layout="vertical">
          <Form.Item
            label="锁定时长（锁定后该账号将立即被强制下线且禁止登录）"
            name="preset"
            rules={[{ required: true, message: '请选择锁定时长' }]}
          >
            <Radio.Group optionType="button" buttonStyle="solid">
              <Space wrap size={[8, 8]}>
                <Radio.Button value="1h">1 小时</Radio.Button>
                <Radio.Button value="24h">24 小时</Radio.Button>
                <Radio.Button value="7d">7 天</Radio.Button>
                <Radio.Button value="30d">30 天</Radio.Button>
                <Radio.Button value="custom">自定义时间</Radio.Button>
                <Radio.Button value="permanent">永久锁定</Radio.Button>
              </Space>
            </Radio.Group>
          </Form.Item>

          {watchedLockPreset === 'custom' && (
            <Form.Item
              label="自定义锁定截止时间"
              name="customUntil"
              rules={[{ required: true, message: '请选择锁定截止时间' }]}
            >
              <DatePicker
                showTime
                style={{ width: '100%' }}
                disabledDate={(current) => Boolean(current && current < dayjs().startOf('day'))}
                placeholder="选择锁定到期时间"
              />
            </Form.Item>
          )}

          <Form.Item label="锁定原因（选填，登录拦截时将提示给用户）" name="lockReason">
            <Input.TextArea
              rows={3}
              maxLength={255}
              showCount
              placeholder="例如：账号存在异常登录风险或严重违反社区规范"
            />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default Users;
