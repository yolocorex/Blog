/*
 * @Description: 数据字典领域服务（Redis 缓存 + Fail-Open 回源 + 写后主动失效 + 事务级联删除）
 */
const { Op } = require('sequelize');
const { dictType: DictType, dictItem: DictItem } = require('../model/index');
const { redisClient } = require('../db/redis');
const { withTransaction } = require('../common/transaction');
const { AppError } = require('../common/AppError');
const logger = require('../common/logger');

const DICT_CACHE_PREFIX = 'dict:items:';
const DICT_CACHE_TTL_SECONDS = 300;

async function invalidateDictCache(code) {
  if (!code) return;
  try {
    await redisClient.del(`${DICT_CACHE_PREFIX}${code}`);
  } catch (err) {
    logger.warn({ err: err?.message, code }, 'dict_cache_invalidate_failed');
  }
}

class DictService {
  /**
   * 前台/管理端读取单个启用的字典项列表（优先 Redis 缓存，故障时 Fail-Open 回源 DB）
   */
  async getPublicDictItems(code) {
    const normalizedCode = String(code).trim();
    const cacheKey = `${DICT_CACHE_PREFIX}${normalizedCode}`;

    try {
      const cached = await redisClient.get(cacheKey);
      if (cached) return JSON.parse(cached);
    } catch (err) {
      logger.warn({ err: err?.message, code: normalizedCode }, 'dict_cache_read_failed');
    }

    const typeRow = await DictType.findOne({
      where: { code: normalizedCode, isEnabled: true }
    });
    if (!typeRow) return [];

    const rows = await DictItem.findAll({
      attributes: ['id', 'label', 'value', 'color', 'isDefault', 'sortOrder', 'remark'],
      where: { dictTypeId: String(typeRow.id), isEnabled: true },
      order: [
        ['sortOrder', 'ASC'],
        ['id', 'ASC']
      ]
    });

    const items = rows.map((row) => ({ ...row.get({ plain: true }), id: String(row.id) }));

    try {
      await redisClient.set(cacheKey, JSON.stringify(items), { EX: DICT_CACHE_TTL_SECONDS });
    } catch (err) {
      logger.warn({ err: err?.message, code: normalizedCode }, 'dict_cache_write_failed');
    }

    return items;
  }

  /**
   * 批量读取多组启用字典
   */
  async getPublicDictBatch(codes) {
    const uniqueCodes = [
      ...new Set(
        codes
          .map((c) => String(c).trim())
          .filter(Boolean)
          .slice(0, 20)
      )
    ];
    const entries = await Promise.all(
      uniqueCodes.map(async (code) => [code, await this.getPublicDictItems(code)])
    );
    return Object.fromEntries(entries);
  }

  /**
   * 后台查询字典类型列表（附带字典项数量统计）
   */
  async listDictTypes({ keyword, isEnabled } = {}) {
    const where = {};
    if (keyword) {
      where[Op.or] = [
        { name: { [Op.like]: `%${keyword}%` } },
        { code: { [Op.like]: `%${keyword}%` } }
      ];
    }
    if (isEnabled !== undefined && isEnabled !== '') {
      where.isEnabled = isEnabled === true || isEnabled === 'true' || Number(isEnabled) === 1;
    }

    const rows = await DictType.findAll({
      where,
      order: [
        ['sortOrder', 'ASC'],
        ['id', 'ASC']
      ]
    });

    const types = rows.map((row) => ({ ...row.get({ plain: true }), id: String(row.id) }));
    if (types.length === 0) return [];

    const typeIds = types.map((t) => t.id);
    const items = await DictItem.findAll({
      attributes: ['dictTypeId'],
      where: { dictTypeId: { [Op.in]: typeIds } }
    });
    const countMap = new Map();
    for (const item of items) {
      const k = String(item.dictTypeId);
      countMap.set(k, (countMap.get(k) || 0) + 1);
    }

    return types.map((t) => ({ ...t, itemCount: countMap.get(t.id) || 0 }));
  }

  async createDictType({ code, name, description = '', isEnabled = true, sortOrder = 0 }) {
    const dup = await DictType.findOne({ where: { code } });
    if (dup) throw AppError.conflict('字典编码已存在');

    const row = await DictType.create({
      code,
      name,
      description,
      isBuiltin: false,
      isEnabled,
      sortOrder
    });
    return { ...row.get({ plain: true }), id: String(row.id) };
  }

  async updateDictType(id, { code, name, description, isEnabled, sortOrder }) {
    const existing = await DictType.findByPk(String(id));
    if (!existing) throw AppError.notFound('字典类型不存在');

    if (existing.isBuiltin && code !== undefined && code !== existing.code) {
      throw AppError.conflict('系统内置字典编码不允许修改');
    }
    if (code !== undefined && code !== existing.code) {
      const dup = await DictType.findOne({ where: { code, id: { [Op.ne]: String(id) } } });
      if (dup) throw AppError.conflict('字典编码已存在');
    }

    const oldCode = existing.code;
    const patch = {};
    if (code !== undefined) patch.code = code;
    if (name !== undefined) patch.name = name;
    if (description !== undefined) patch.description = description;
    if (isEnabled !== undefined) patch.isEnabled = isEnabled;
    if (sortOrder !== undefined) patch.sortOrder = sortOrder;

    await existing.update(patch);
    await invalidateDictCache(oldCode);
    if (existing.code !== oldCode) await invalidateDictCache(existing.code);

    return { ...existing.get({ plain: true }), id: String(existing.id) };
  }

  async deleteDictType(id) {
    const typeId = String(id);
    let deletedCode = '';
    await withTransaction(async (transaction) => {
      const existing = await DictType.findByPk(typeId, { transaction });
      if (!existing) throw AppError.notFound('字典类型不存在');
      if (existing.isBuiltin) throw AppError.conflict('系统内置字典不允许删除');
      deletedCode = existing.code;

      await DictItem.destroy({ where: { dictTypeId: typeId }, transaction });
      await existing.destroy({ transaction });
    });
    await invalidateDictCache(deletedCode);
    return true;
  }

  async listDictItems({ dictTypeId, keyword, isEnabled } = {}) {
    const where = {};
    if (dictTypeId) where.dictTypeId = String(dictTypeId);
    if (keyword) {
      where[Op.or] = [
        { label: { [Op.like]: `%${keyword}%` } },
        { value: { [Op.like]: `%${keyword}%` } }
      ];
    }
    if (isEnabled !== undefined && isEnabled !== '') {
      where.isEnabled = isEnabled === true || isEnabled === 'true' || Number(isEnabled) === 1;
    }

    const rows = await DictItem.findAll({
      where,
      order: [
        ['sortOrder', 'ASC'],
        ['id', 'ASC']
      ]
    });
    return rows.map((row) => ({
      ...row.get({ plain: true }),
      id: String(row.id),
      dictTypeId: String(row.dictTypeId)
    }));
  }

  async createDictItem({
    dictTypeId,
    label,
    value,
    color = 'default',
    isDefault = false,
    isEnabled = true,
    sortOrder = 0,
    remark = ''
  }) {
    const parent = await DictType.findByPk(String(dictTypeId));
    if (!parent) throw AppError.notFound('所属字典类型不存在');

    const dup = await DictItem.findOne({
      where: { dictTypeId: String(dictTypeId), value: String(value) }
    });
    if (dup) throw AppError.conflict('该字典下已存在相同的存储值');

    const created = await withTransaction(async (transaction) => {
      if (isDefault) {
        await DictItem.update(
          { isDefault: false },
          { where: { dictTypeId: String(dictTypeId) }, transaction }
        );
      }
      const row = await DictItem.create(
        {
          dictTypeId: String(dictTypeId),
          label,
          value: String(value),
          color,
          isDefault,
          isBuiltin: false,
          isEnabled,
          sortOrder,
          remark
        },
        { transaction }
      );
      return {
        ...row.get({ plain: true }),
        id: String(row.id),
        dictTypeId: String(row.dictTypeId)
      };
    });

    await invalidateDictCache(parent.code);
    return created;
  }

  async updateDictItem(id, { label, value, color, isDefault, isEnabled, sortOrder, remark }) {
    const existing = await DictItem.findByPk(String(id));
    if (!existing) throw AppError.notFound('字典项不存在');

    const parent = await DictType.findByPk(String(existing.dictTypeId));
    if (existing.isBuiltin && value !== undefined && String(value) !== existing.value) {
      throw AppError.conflict('系统内置字典项不允许修改存储值');
    }

    if (value !== undefined && String(value) !== existing.value) {
      const dup = await DictItem.findOne({
        where: {
          dictTypeId: String(existing.dictTypeId),
          value: String(value),
          id: { [Op.ne]: String(id) }
        }
      });
      if (dup) throw AppError.conflict('该字典下已存在相同的存储值');
    }

    await withTransaction(async (transaction) => {
      if (isDefault) {
        await DictItem.update(
          { isDefault: false },
          { where: { dictTypeId: String(existing.dictTypeId) }, transaction }
        );
      }

      const patch = {};
      if (label !== undefined) patch.label = label;
      if (value !== undefined) patch.value = String(value);
      if (color !== undefined) patch.color = color;
      if (isDefault !== undefined) patch.isDefault = isDefault;
      if (isEnabled !== undefined) patch.isEnabled = isEnabled;
      if (sortOrder !== undefined) patch.sortOrder = sortOrder;
      if (remark !== undefined) patch.remark = remark;

      await existing.update(patch, { transaction });
    });

    if (parent) await invalidateDictCache(parent.code);
    return {
      ...existing.get({ plain: true }),
      id: String(existing.id),
      dictTypeId: String(existing.dictTypeId)
    };
  }

  async deleteDictItem(id) {
    const existing = await DictItem.findByPk(String(id));
    if (!existing) throw AppError.notFound('字典项不存在');
    if (existing.isBuiltin) throw AppError.conflict('系统内置字典项不允许删除');

    const parent = await DictType.findByPk(String(existing.dictTypeId));
    await existing.destroy();
    if (parent) await invalidateDictCache(parent.code);
    return true;
  }
}

module.exports = new DictService();
