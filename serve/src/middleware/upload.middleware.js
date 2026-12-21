/*
 * @Description: Multipart 文件上传校验中间件（校验必填字段、类型、单/多文件、非空内容与临时文件兜底清理）
 */
const fs = require('fs');
const { koaBody } = require('koa-body');

const { AppError } = require('../common/AppError');
const { clearCacheFiles } = require('../utils');

/**
 * 异步检查上传文件是否为空（物理长度为 0；文本/Markdown 仅抽检前 4KB 避免大文件阻塞与 OOM）
 */
async function isEmptyFile(file) {
  if (!file || file.size === 0) return true;

  const isTextLike =
    typeof file.mimetype === 'string' &&
    (file.mimetype.startsWith('text/') || file.mimetype === 'application/json');
  if (!isTextLike) return false;

  const handle = await fs.promises.open(file.filepath, 'r');
  try {
    const sampleSize = Math.min(file.size, 4096);
    const buffer = Buffer.alloc(sampleSize);
    const { bytesRead } = await handle.read(buffer, 0, sampleSize, 0);
    const content = buffer.subarray(0, bytesRead).toString('utf8');
    return content.replace(/[\uFEFF\n\r]/g, '').trim().length === 0;
  } finally {
    await handle.close();
  }
}

/**
 * 构造 Multipart 文件上传与前置校验中间件（须挂载在 joiValidate 之前）
 */
const uploadMiddleware = (fileConfig, size = 5, options = {}) => {
  const bodyParser = koaBody({
    multipart: true,
    formidable: {
      allowEmptyFiles: false,
      keepExtensions: true,
      maxFileSize: size * 1024 * 1024
    },
    ...options
  });

  return async (ctx, next) => {
    try {
      await bodyParser(ctx, async () => {
        const files = ctx.request.files || {};
        ctx.state.uploadedFilepaths = [];

        // 1. 收集所有已落盘临时路径，确保异常或前置校验失败时统一清理
        for (const key of Object.keys(files)) {
          const item = files[key];
          if (Array.isArray(item)) {
            item.forEach((file) => {
              if (file?.filepath) ctx.state.uploadedFilepaths.push(file.filepath);
            });
          } else if (item?.filepath) {
            ctx.state.uploadedFilepaths.push(item.filepath);
          }
        }

        // 2. 拒绝配置白名单之外的非法文件字段
        for (const key of Object.keys(files)) {
          if (!fileConfig[key]) {
            throw AppError.badRequest('请确保文件字段合法，避免上传不必要的文件');
          }
        }

        // 3. 按 fileConfig 遍历校验（确保客户端未传必填字段时也能准确拦截）
        for (const key of Object.keys(fileConfig)) {
          const rule = fileConfig[key];
          const rawField = files[key];

          if (!rawField || (Array.isArray(rawField) && rawField.length === 0)) {
            if (rule.require) {
              throw AppError.badRequest(`${key} 字段是必传参数`);
            }
            continue;
          }

          const fileList = Array.isArray(rawField) ? rawField : [rawField];

          if (!rule.multiple && fileList.length > 1) {
            throw AppError.badRequest(`${key} 字段只允许上传一个文件`);
          }

          for (const file of fileList) {
            if (!rule.type?.includes(file.mimetype)) {
              throw AppError.badRequest('文件类型不合法');
            }
            if (await isEmptyFile(file)) {
              throw AppError.badRequest(`${file.originalFilename || key} 文件内容不能为空`);
            }
          }
        }

        // 4. 兼容 Multipart FormData 传入的 JSON 数组字符串（如 tagIds），供后续 joiValidate 校验
        if (ctx.request.body && typeof ctx.request.body.tagIds === 'string') {
          const trimmed = ctx.request.body.tagIds.trim();
          if (trimmed.startsWith('[')) {
            try {
              ctx.request.body.tagIds = JSON.parse(trimmed);
            } catch {
              throw AppError.badRequest('tagIds 格式必须为合法 JSON 数组');
            }
          }
        }

        await next();
      });
    } catch (err) {
      clearCacheFiles(ctx.state.uploadedFilepaths || [], 1000);

      // 下游业务 AppError 直接原样向上透传，严禁覆盖为泛化上传失败
      if (err?.isAppError) {
        throw err;
      }

      const errMsg = err?.message || '';
      if (errMsg.includes('maxFileSize')) {
        throw AppError.badRequest(`文件大小超过 ${size}MB 限制`);
      }

      throw err;
    }
  };
};

module.exports = {
  uploadMiddleware
};
