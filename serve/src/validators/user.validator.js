/*
 * @Description: 认证、个人中心与后台用户管理参数校验规则
 */
const Joi = require('joi');
const {
  entityIdSchema,
  buildIdsArraySchema,
  buildDateRangeSchema,
  usernameRule,
  emailRule,
  verifyCodeRule
} = require('./common.validator');

module.exports = {
  registerSchema: Joi.object({
    username: usernameRule.required(),
    email: emailRule.required(),
    code: verifyCodeRule,
    password: Joi.string().required().messages({
      'string.empty': '密码不能为空'
    })
  }),

  emailCodeSchema: Joi.object({
    email: emailRule.required(),
    type: Joi.string().valid('register', 'reset', 'update').required().messages({
      'string.empty': 'type不能为空',
      'any.only': 'type必须是register或reset或update'
    })
  }),

  resetPasswordSchema: Joi.object({
    email: emailRule.required(),
    code: verifyCodeRule,
    password: Joi.string().required().messages({
      'string.empty': '密码不能为空'
    })
  }),

  loginSchema: Joi.object({
    username: usernameRule,
    email: emailRule,
    password: Joi.string().required().messages({
      'string.empty': '密码不能为空'
    })
  }).xor('username', 'email'),

  /** 当前用户修改个人资料（不接受 userId/role/banned） */
  updateMyProfileSchema: Joi.object({
    username: usernameRule,
    bio: Joi.string().max(255).allow('').messages({
      'string.max': '个人简介最多 255 个字符'
    }),
    githubUrl: Joi.string()
      .trim()
      .max(255)
      .uri({ scheme: ['http', 'https'] })
      .allow('', null)
      .messages({
        'string.uri': 'GitHub 地址必须是以 http:// 或 https:// 开头的有效链接',
        'string.max': 'GitHub 地址最多 255 个字符'
      }),
    giteeUrl: Joi.string()
      .trim()
      .max(255)
      .uri({ scheme: ['http', 'https'] })
      .allow('', null)
      .messages({
        'string.uri': 'Gitee 地址必须是以 http:// 或 https:// 开头的有效链接',
        'string.max': 'Gitee 地址最多 255 个字符'
      })
  })
    .or('username', 'bio', 'githubUrl', 'giteeUrl')
    .messages({
      'object.missing': '至少提供一项需要修改的个人资料字段'
    }),

  /** 超级管理员修改指定用户资料/角色/定时或永久禁言状态（统一使用 RBAC roleId） */
  adminUpdateUserSchema: Joi.object({
    username: usernameRule,
    roleId: entityIdSchema.messages({
      'string.pattern.base': '角色 ID 格式不合法'
    }),
    banned: Joi.boolean().strict().messages({
      'boolean.base': 'banned 必须是布尔值'
    }),
    bannedUntil: Joi.date().iso().allow(null, '').optional().messages({
      'date.format': '禁言到期时间格式必须为 ISO 日期时间'
    }),
    banReason: Joi.string().trim().max(255).allow('', null).optional().messages({
      'string.max': '禁言原因最多 255 个字符'
    }),
    bio: Joi.string().max(255).allow('', null),
    githubUrl: Joi.string()
      .trim()
      .max(255)
      .uri({ scheme: ['http', 'https'] })
      .allow('', null)
      .messages({
        'string.uri': 'GitHub 地址必须是以 http:// 或 https:// 开头的有效链接'
      }),
    giteeUrl: Joi.string()
      .trim()
      .max(255)
      .uri({ scheme: ['http', 'https'] })
      .allow('', null)
      .messages({
        'string.uri': 'Gitee 地址必须是以 http:// 或 https:// 开头的有效链接'
      })
  })
    .or('username', 'roleId', 'banned', 'bannedUntil', 'banReason', 'bio', 'githubUrl', 'giteeUrl')
    .messages({
      'object.missing': '必要字段为空'
    }),

  updateUserSchema: Joi.object({
    userId: entityIdSchema.required(),
    username: usernameRule,
    roleId: entityIdSchema,
    banned: Joi.boolean().strict(),
    bio: Joi.string().max(255).allow('')
  }).or('username', 'roleId', 'banned', 'bio'),

  deleteUserSchema: Joi.object({
    ids: buildIdsArraySchema('ids')
  }),

  restoreUserSchema: Joi.object({
    ids: buildIdsArraySchema('ids')
  }),

  updatePasswordSchema: Joi.object({
    oldPassword: Joi.string().required().messages({
      'string.empty': 'oldPassword不能为空'
    }),
    newPassword: Joi.string().required().messages({
      'string.empty': 'newPassword不能为空'
    })
  }),

  updateEmailSchema: Joi.object({
    password: Joi.string().required().messages({
      'string.empty': 'password不能为空'
    }),
    email: emailRule.required(),
    code: verifyCodeRule
  }),

  lockUserSchema: Joi.object({
    lockedUntil: Joi.date().iso().allow(null, '').optional().messages({
      'date.format': '锁定到期时间格式必须为 ISO 日期时间'
    }),
    lockReason: Joi.string().trim().max(255).allow('', null).optional().messages({
      'string.max': '锁定原因最多 255 个字符'
    })
  }),

  getUsersSchema: Joi.object({
    pageNum: Joi.number().integer().min(1),
    pageSize: Joi.number().integer().min(1).max(100),
    username: Joi.string().allow('').max(64),
    roleId: entityIdSchema.allow(''),
    registerDate: buildDateRangeSchema('registerDate'),
    isDeleted: Joi.number().integer().valid(0, 1),
    lockStatus: Joi.string().valid('all', 'locked', 'normal').allow('')
  })
};
