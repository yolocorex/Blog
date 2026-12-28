import { http } from '@/api/http';
import { encryptPassword, withPasswordEncryptionRetry } from '@/utils/passwordCrypto';
import type {
  AuthPublicKeyResponse,
  FollowActionResponse,
  FollowListQuery,
  FollowListResult,
  RegisterAction,
  ResetPassword,
  SendEmailCode,
  SiteConfig,
  LoginAction,
  AppInitResponse,
  UpdateMyProfile,
  AdminUpdateUser,
  GetUsers,
  UpdateAvatar,
  UpdatePassword,
  UpdateEmail,
  UserPublicCard,
  LockUserAction
} from './types';

/** 获取用户信息和权限动态路由（未登录返回游客公共路由，已登录按 DB 最新角色下发） */
export const getAppInitData = () =>
  http.get<AppInitResponse>({ url: '/app/init', customizeOpt: { autoCancelRequests: false } });

/** 获取密码传输加密所需的 RSA-OAEP-256 公钥 */
export const getAuthPublicKey = () =>
  http.get<AuthPublicKeyResponse>({
    url: '/auth/public-key',
    config: { skipAuthRefresh: true, ignoreLoading: true },
    customizeOpt: { autoCancelRequests: false }
  });

const fetchPublicKeyPayload = async (): Promise<AuthPublicKeyResponse> => {
  const res = await getAuthPublicKey();
  return res.data;
};

/** 注册并自动登录（密码经 RSA-OAEP-256 加密传输，跳过 401 刷新避免递归，允许服务端写 HttpOnly Cookie） */
export const register = (params: RegisterAction['Request']) =>
  withPasswordEncryptionRetry(async () => {
    const encryptedPassword = await encryptPassword(params.password, fetchPublicKeyPayload);
    return http.post<RegisterAction['Response']>({
      url: '/auth/register',
      params: { ...params, password: encryptedPassword },
      config: { withCredentials: true, skipAuthRefresh: true }
    });
  });

/** 发送 6 位邮箱验证码 */
export const sendEmailCode = (params: SendEmailCode['Request']) =>
  http.post({ url: '/auth/email-codes', params, config: { skipAuthRefresh: true } });

/** 通过邮箱验证码重置密码（密码经 RSA-OAEP-256 加密传输） */
export const resetPassword = (params: ResetPassword['Request']) =>
  withPasswordEncryptionRetry(async () => {
    const encryptedPassword = await encryptPassword(params.password, fetchPublicKeyPayload);
    return http.post({
      url: '/auth/password-resets',
      params: { ...params, password: encryptedPassword },
      config: { skipAuthRefresh: true }
    });
  });

/** 账号密码登录（密码经 RSA-OAEP-256 加密传输，跳过 401 刷新并接收 HttpOnly Refresh Cookie） */
export const login = (params: LoginAction['Request']) =>
  withPasswordEncryptionRetry(async () => {
    const encryptedPassword = await encryptPassword(params.password, fetchPublicKeyPayload);
    return http.post<LoginAction['Response']>({
      url: '/auth/login',
      params: { ...params, password: encryptedPassword },
      config: { withCredentials: true, skipAuthRefresh: true }
    });
  });

/** 退出登录（允许过期 Token 调用并清除 HttpOnly Cookie） */
export const logout = () =>
  http.post({
    url: '/auth/logout',
    config: { withCredentials: true, skipAuthRefresh: true },
    customizeOpt: { autoCancelRequests: false }
  });

/** 当前用户上传/更换头像 */
export const updateAvatar = (params: UpdateAvatar['Request']) =>
  http.post<UpdateAvatar['Response']>({
    url: '/users/me/avatar',
    params,
    config: { timeout: 30000 },
    customizeOpt: { autoCancelRequests: false }
  });

/** 当前用户修改本人基础资料（严格锁定 Token 身份，不支持越权修改他人） */
export const updateMyProfile = (params: UpdateMyProfile['Request']) =>
  http.patch<UpdateMyProfile['Response']>({ url: '/users/me/profile', params });

/** 超级管理员修改指定用户资料/角色/禁言状态 */
export const adminUpdateUser = (id: string, params: AdminUpdateUser['Request']) =>
  http.patch({ url: `/admin/users/${id}`, params });

/** 当前用户修改登录密码（原密码与新密码均经 RSA-OAEP-256 加密传输） */
export const updatePassword = (params: UpdatePassword['Request']) =>
  withPasswordEncryptionRetry(async () => {
    const [oldPassword, newPassword] = await Promise.all([
      encryptPassword(params.oldPassword, fetchPublicKeyPayload),
      encryptPassword(params.newPassword, fetchPublicKeyPayload)
    ]);
    return http.put({
      url: '/users/me/password',
      params: { oldPassword, newPassword }
    });
  });

/** 当前用户更换绑定邮箱（校验密码经 RSA-OAEP-256 加密传输） */
export const updateEmail = (params: UpdateEmail['Request']) =>
  withPasswordEncryptionRetry(async () => {
    const password = await encryptPassword(params.password, fetchPublicKeyPayload);
    return http.put({
      url: '/users/me/email',
      params: { ...params, password }
    });
  });

/** 超级管理员分页查询用户列表 */
export const getUsers = (params: GetUsers['Request']) =>
  http.get<GetUsers['Response']>({ url: '/admin/users', params });

/** 超级管理员删除单个或批量用户 */
export const deleteUser = (params: { ids: string[] }) => {
  if (params.ids.length === 1 && params.ids[0]) {
    return http.delete({ url: `/admin/users/${params.ids[0]}` });
  }
  return http.post({ url: '/admin/users/batch-delete', params });
};

/** 获取指定用户的公开资料卡片（含文章/阅读/粉丝数与关注态） */
export const getUserCard = (id: string) =>
  http.get<UserPublicCard>({ url: `/users/${id}/card`, config: { ignoreLoading: true } });

/** 关注指定用户 */
export const followUser = (id: string) =>
  http.post<FollowActionResponse>({ url: `/users/${id}/follow`, config: { ignoreLoading: true } });

/** 取消关注指定用户 */
export const unfollowUser = (id: string) =>
  http.delete<FollowActionResponse>({
    url: `/users/${id}/follow`,
    config: { ignoreLoading: true }
  });

/** 分页查询当前登录用户的关注列表 / 粉丝列表 */
export const getMyFollows = (params: FollowListQuery) =>
  http.get<FollowListResult>({
    url: '/users/me/follows',
    params,
    config: { ignoreLoading: true }
  });

/** 获取全站公开外观配置 */
export const getSiteConfig = () =>
  http.get<SiteConfig>({ url: '/site/config', config: { ignoreLoading: true } });

/** 超级管理员更新全站主题色/文章审核开关配置 */
export const updateAdminSiteSettings = (params: Partial<SiteConfig>) =>
  http.put<SiteConfig>({ url: '/admin/site-settings', params });

/** 超级管理员手动锁定用户账号（禁止登录并全端踢下线） */
export const lockUser = (id: string, params: LockUserAction['Request']) =>
  http.post({ url: `/admin/users/${id}/lock`, params });

/** 超级管理员一键解除用户账号锁定（同时清除自动防暴破锁定与失败计数） */
export const unlockUser = (id: string) => http.post({ url: `/admin/users/${id}/unlock` });

/** 超级管理员恢复单个或批量软删除用户 */
export const restoreUser = (params: { ids: string[] }) => {
  if (params.ids.length === 1 && params.ids[0]) {
    return http.post({ url: `/admin/users/${params.ids[0]}/restore` });
  }
  return http.post({ url: '/admin/users/batch-restore', params });
};
