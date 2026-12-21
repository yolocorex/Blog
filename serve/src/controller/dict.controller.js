/*
 * @Description: 数据字典控制器（公开只读查询 + 超管全量 CRUD）
 */
const {
  getPublicDictItems,
  getPublicDictBatch,
  listDictTypes,
  createDictType,
  updateDictType,
  deleteDictType,
  listDictItems,
  createDictItem,
  updateDictItem,
  deleteDictItem
} = require('../service/dict.service');
const { isValidEntityId } = require('../common/idGenerator');
const { AppError } = require('../common/AppError');

class DictController {
  async getByCode(ctx) {
    const { code } = ctx.params;
    const items = await getPublicDictItems(code);
    ctx.ok(items, '获取字典成功');
  }

  async getBatch(ctx) {
    const codes = String(ctx.query.codes || '').split(',');
    const data = await getPublicDictBatch(codes);
    ctx.ok(data, '批量获取字典成功');
  }

  async findTypes(ctx) {
    const list = await listDictTypes(ctx.query);
    ctx.ok(list, '获取字典类型成功');
  }

  async createType(ctx) {
    const created = await createDictType(ctx.request.body);
    ctx.ok(created, '字典类型创建成功');
  }

  async updateType(ctx) {
    const { id } = ctx.params;
    if (!isValidEntityId(id)) throw AppError.badRequest('字典类型 ID 格式不合法');
    const updated = await updateDictType(id, ctx.request.body);
    ctx.ok(updated, '字典类型更新成功');
  }

  async removeType(ctx) {
    const { id } = ctx.params;
    if (!isValidEntityId(id)) throw AppError.badRequest('字典类型 ID 格式不合法');
    await deleteDictType(id);
    ctx.ok(null, '字典类型删除成功');
  }

  async findItems(ctx) {
    const list = await listDictItems(ctx.query);
    ctx.ok(list, '获取字典项成功');
  }

  async createItem(ctx) {
    const created = await createDictItem(ctx.request.body);
    ctx.ok(created, '字典项创建成功');
  }

  async updateItem(ctx) {
    const { id } = ctx.params;
    if (!isValidEntityId(id)) throw AppError.badRequest('字典项 ID 格式不合法');
    const updated = await updateDictItem(id, ctx.request.body);
    ctx.ok(updated, '字典项更新成功');
  }

  async removeItem(ctx) {
    const { id } = ctx.params;
    if (!isValidEntityId(id)) throw AppError.badRequest('字典项 ID 格式不合法');
    await deleteDictItem(id);
    ctx.ok(null, '字典项删除成功');
  }
}

module.exports = new DictController();
