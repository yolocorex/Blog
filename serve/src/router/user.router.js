/*
 * @Description: 系统初始化、认证会话、当前用户中心与后台用户管理路由（/api/v1）
 */
const Router = require('koa-router');

const {
  registerSchema,
  resetPasswordSchema,
  emailCodeSchema,
  loginSchema,
  updateMyProfileSchema,
  adminUpdateUserSchema,
  getUsersSchema,
  restoreUserSchema,
  updatePasswordSchema,
  updateEmailSchema,
  deleteUserSchema,
  lockUserSchema
} = require('../validators/user.validator.js');

const { uploadMiddleware } = require('../middleware/upload.middleware');
const { joiValidate } = require('../middleware/validator.middleware');
const { createRateLimiter } = require('../middleware/rateLimit.middleware');
const { auth, optionalAuth, hadAdminPermission } = require('../middleware/auth.middleware.js');
const { auditLog } = require('../middleware/operationLog.middleware');

const {
  decryptPasswordFields,
  verifyUser,
  verifyEmail,
  verifyEmailCode,
  cryptPassword,
  verifyLogin
} = require('../middleware/user.middleware.js');

const {
  getPublicKey,
  register,
  resetPassword,
  login,
  refresh,
  removeById,
  remove,
  updateMyProfile,
  adminUpdateUser,
  appInit,
  getUserCard,
  listMyFollows,
  followUser,
  unfollowUser,
  findAll,
  lockUser,
  unlockUser,
  sendEmailCode,
  logout,
  updateAvatar,
  updatePassword,
  updateEmail,
  restoreById,
  restore
} = require('../controller/user.controller.js');

const router = new Router({ prefix: '/api/v1' });

const authStrictLimiter = createRateLimiter({
  prefix: 'auth_strict',
  windowSeconds: 60,
  max: 15
});

const emailCodeLimiter = createRateLimiter({
  prefix: 'auth_email_code',
  windowSeconds: 60,
  max: 5
});

const refreshLimiter = createRateLimiter({
  prefix: 'auth_refresh',
  windowSeconds: 60,
  max: 30
});

// ======================== 1. 应用初始化 ========================
router.get('/app/init', optionalAuth, appInit);

// ======================== 2. 认证与会话 ========================
router.get('/auth/public-key', getPublicKey);

router.post(
  '/auth/email-codes',
  emailCodeLimiter,
  joiValidate(emailCodeSchema),
  verifyEmail,
  sendEmailCode
);

router.post(
  '/auth/register',
  authStrictLimiter,
  auditLog({
    module: 'auth',
    action: 'register',
    description: '用户注册',
    targetType: 'user'
  }),
  decryptPasswordFields(['password']),
  joiValidate(registerSchema),
  verifyUser,
  verifyEmail,
  verifyEmailCode,
  cryptPassword,
  register
);

router.post(
  '/auth/login',
  authStrictLimiter,
  auditLog({
    module: 'auth',
    action: 'login',
    description: '用户登录',
    targetType: 'user'
  }),
  decryptPasswordFields(['password']),
  joiValidate(loginSchema),
  verifyLogin,
  login
);

router.post('/auth/refresh', refreshLimiter, refresh);

router.post(
  '/auth/password-resets',
  authStrictLimiter,
  auditLog({
    module: 'auth',
    action: 'reset_password',
    description: '通过邮箱验证码重置密码',
    targetType: 'user'
  }),
  decryptPasswordFields(['password']),
  joiValidate(resetPasswordSchema),
  verifyEmail,
  verifyEmailCode,
  cryptPassword,
  resetPassword
);

router.post(
  '/auth/logout',
  optionalAuth,
  auditLog({
    module: 'auth',
    action: 'logout',
    description: '退出登录',
    targetType: 'user'
  }),
  logout
);

// ======================== 3. 当前用户中心与公开资料卡/关注 ========================
router.get('/users/me/follows', auth, listMyFollows);
router.get('/users/:id/card', optionalAuth, getUserCard);
router.post('/users/:id/follow', auth, followUser);
router.delete('/users/:id/follow', auth, unfollowUser);

router.patch(
  '/users/me/profile',
  auth,
  auditLog({
    module: 'user',
    action: 'update_profile',
    description: '修改个人资料',
    targetType: 'user',
    resolveTargetId: (ctx) => String(ctx.state.user?.userId || '')
  }),
  joiValidate(updateMyProfileSchema),
  updateMyProfile
);

router.post(
  '/users/me/avatar',
  auth,
  auditLog({
    module: 'user',
    action: 'update_avatar',
    description: '更新个人头像',
    targetType: 'user',
    resolveTargetId: (ctx) => String(ctx.state.user?.userId || '')
  }),
  uploadMiddleware(
    {
      avatar: { type: ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'], require: true }
    },
    2
  ),
  updateAvatar
);

router.put(
  '/users/me/password',
  auth,
  auditLog({
    module: 'user',
    action: 'update_password',
    description: '修改个人登录密码',
    targetType: 'user',
    resolveTargetId: (ctx) => String(ctx.state.user?.userId || '')
  }),
  decryptPasswordFields(['oldPassword', 'newPassword']),
  joiValidate(updatePasswordSchema),
  updatePassword
);

router.put(
  '/users/me/email',
  auth,
  auditLog({
    module: 'user',
    action: 'update_email',
    description: '更换个人绑定邮箱',
    targetType: 'user',
    resolveTargetId: (ctx) => String(ctx.state.user?.userId || '')
  }),
  decryptPasswordFields(['password']),
  joiValidate(updateEmailSchema),
  verifyEmailCode,
  updateEmail
);

// ======================== 4. 后台用户管理（超管） ========================
router.get('/admin/users', auth, hadAdminPermission(1), joiValidate(getUsersSchema), findAll);

router.post(
  '/admin/users/batch-delete',
  auth,
  hadAdminPermission(1),
  auditLog({
    module: 'user',
    action: 'batch_delete',
    description: '批量软删除用户',
    targetType: 'user'
  }),
  joiValidate(deleteUserSchema),
  remove
);

router.post(
  '/admin/users/batch-restore',
  auth,
  hadAdminPermission(1),
  auditLog({
    module: 'user',
    action: 'batch_restore',
    description: '批量恢复已删除用户',
    targetType: 'user'
  }),
  joiValidate(restoreUserSchema),
  restore
);

router.patch(
  '/admin/users/:id',
  auth,
  hadAdminPermission(1),
  auditLog({
    module: 'user',
    action: 'admin_update',
    description: '管理员更新用户资料或权限',
    targetType: 'user'
  }),
  joiValidate(adminUpdateUserSchema),
  adminUpdateUser
);

router.delete(
  '/admin/users/:id',
  auth,
  hadAdminPermission(1),
  auditLog({
    module: 'user',
    action: 'delete',
    description: '软删除指定用户',
    targetType: 'user'
  }),
  removeById
);

router.post(
  '/admin/users/:id/lock',
  auth,
  hadAdminPermission(1),
  auditLog({
    module: 'user',
    action: 'lock',
    description: '锁定用户账号禁止登录',
    targetType: 'user'
  }),
  joiValidate(lockUserSchema),
  lockUser
);

router.post(
  '/admin/users/:id/unlock',
  auth,
  hadAdminPermission(1),
  auditLog({
    module: 'user',
    action: 'unlock',
    description: '解除用户账号锁定',
    targetType: 'user'
  }),
  unlockUser
);

router.post(
  '/admin/users/:id/restore',
  auth,
  hadAdminPermission(1),
  auditLog({
    module: 'user',
    action: 'restore',
    description: '恢复指定已删除用户',
    targetType: 'user'
  }),
  restoreById
);

module.exports = router;
