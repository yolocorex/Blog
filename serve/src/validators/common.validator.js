/*
 * @Description: 跨领域公共 Joi 校验规则（64-bit 雪花 ID、批量 IDs、日期范围与通用账号字段）
 */
const Joi = require('joi');
const { ENTITY_ID_REGEX } = require('../common/idGenerator');

/** 单个 64-bit 雪花/正整数实体 ID 校验（字符串优先，避免 JS 53-bit 精度截断） */
const entityIdSchema = Joi.alternatives()
  .try(Joi.string().pattern(ENTITY_ID_REGEX), Joi.number().integer().positive())
  .messages({
    'alternatives.match': 'ID 必须是合法的正整数或雪花 ID 字符串'
  });

/** 可选筛选 ID 校验（允许空字符串或 '0' 表示不限） */
const optionalFilterIdSchema = Joi.alternatives()
  .try(
    Joi.string().allow('', '0'),
    Joi.string().pattern(ENTITY_ID_REGEX),
    Joi.number().integer().min(0)
  )
  .messages({
    'alternatives.match': '筛选 ID 格式不合法'
  });

/**
 * 构造批量 ID 数组规则（1~100 项，防超大批量拖垮数据库）
 *
 * @param {string} [fieldName='ids'] 字段名称
 * @returns {import('joi').ArraySchema} Joi 数组规则
 */
function buildIdsArraySchema(fieldName = 'ids') {
  return Joi.array()
    .items(entityIdSchema)
    .min(1)
    .max(100)
    .required()
    .messages({
      'array.base': `${fieldName} 必须是数组`,
      'array.empty': `${fieldName} 不能为空`,
      'array.min': `${fieldName} 至少包含一个元素`,
      'array.max': `${fieldName} 单次最多支持 100 项`,
      'any.required': `${fieldName} 不能为空`
    });
}

/**
 * 校验 YYYYMMDD 字符串是否为真实有效日历日期
 *
 * @param {string} str 8 位日期字符串
 * @returns {boolean} 是否有效
 */
function isValidYmd(str) {
  if (!/^\d{8}$/.test(str)) return false;
  const year = Number(str.slice(0, 4));
  const month = Number(str.slice(4, 6));
  const day = Number(str.slice(6, 8));
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

/**
 * 构造公共日期范围校验规则（格式：YYYYMMDD,YYYYMMDD，无需 moment 依赖）
 *
 * @param {string} [fieldLabel='日期范围'] 错误提示字段名
 * @returns {import('joi').StringSchema} Joi 规则
 */
function buildDateRangeSchema(fieldLabel = '日期范围') {
  return Joi.string()
    .allow('')
    .pattern(/^\d{8},\s*\d{8}$/)
    .custom((value, helpers) => {
      if (!value) return value;
      const [startDateStr, endDateStr] = value.split(/\s*,\s*/);
      if (!isValidYmd(startDateStr) || !isValidYmd(endDateStr)) {
        return helpers.error('any.invalid');
      }
      if (endDateStr < startDateStr) {
        return helpers.error('date.endBeforeStart');
      }
      return value;
    })
    .messages({
      'string.pattern.base': `${fieldLabel}格式应为"YYYYMMDD,YYYYMMDD"`,
      'any.invalid': '包含无效的日期',
      'date.endBeforeStart': '结束日期不能早于开始日期'
    });
}

const usernameRule = Joi.string()
  .pattern(/^[\u4e00-\u9fa5a-zA-Z0-9-_]{4,16}$/)
  .messages({
    'string.pattern.base': '用户名由中文、字母、横杠和下划线组成，长度4-16位'
  });

const emailRule = Joi.string().email().messages({
  'string.empty': '邮箱不能为空',
  'string.email': '邮箱格式不正确'
});

const verifyCodeRule = Joi.string().length(6).required().messages({
  'string.empty': '验证码不能为空',
  'string.length': '验证码错误'
});

module.exports = {
  entityIdSchema,
  optionalFilterIdSchema,
  buildIdsArraySchema,
  isValidYmd,
  buildDateRangeSchema,
  usernameRule,
  emailRule,
  verifyCodeRule
};
