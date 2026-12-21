/*
 * @Description: 通用纯工具函数集（Markdown Frontmatter 解析、临时文件延迟清理、日期字符串转换与基础设施兼容导出）
 */
const fs = require('fs');
const logger = require('../common/logger');
const { sendEmailConfig, sendVerificationEmail } = require('../infra/mail.service');
const {
  uploadImageToGitHub,
  deleteGitHubImage,
  cleanupGitHubImageSafely
} = require('../infra/storage.service');

/**
 * 解析上传 Markdown 文件的 Hexo 风格 Frontmatter 前缀
 *
 * @param {string} fileData 原始 Markdown 文本
 * @returns {{ content: string, title?: string, date?: string, tags?: string[], category?: string[] }} 解析结果
 */
function decodeFile(fileData) {
  const sliceData = fileData.slice(0, 500).trim();
  const lastIndex = sliceData.lastIndexOf('\n---');
  const hasPrefix = sliceData.indexOf('---') === 0 && lastIndex > 0;
  if (!hasPrefix) {
    return { content: fileData };
  }

  const result = {};
  const prefixData = sliceData.slice(4, lastIndex);
  const keyList = prefixData.match(/.*[a-z]:/g) || [];

  keyList.forEach((prev, i) => {
    const next = keyList[i + 1];
    const start = prefixData.indexOf(prev) + prev.length;
    const end = next ? prefixData.indexOf(next) : -1;
    const trimStr =
      end === -1 ? prefixData.slice(start).trim() : prefixData.slice(start, end).trim();
    const valueArr = trimStr.split('\n').reduce((list, item) => {
      const cleaned = item.trim();
      list.push(cleaned.startsWith('- ') ? cleaned.slice(2) : cleaned);
      return list;
    }, []);

    const key = prev.replace(/:/, '').trim();
    if (key === 'title' || key === 'date') {
      if (key === 'title' && valueArr[0]) {
        valueArr[0] = valueArr[0].replace(/^(\s|[,'"])+|(\s|[,'"])+$/g, '');
      }
      result[key] = valueArr[0];
    } else if (key === 'tags' || key === 'category') {
      result[key] = valueArr;
    }
  });

  result.content = fileData.slice(lastIndex + 4).trim();
  return result;
}

/**
 * 裁剪评论树中的孤立软删除节点（供评论模块使用）
 *
 * @param {Array<object>} comments 原始评论树数组
 * @returns {Array<object>} 裁剪后的评论列表
 */
function transformComments(comments) {
  const DELETED_TOP = '该评论已删除';
  const DELETED_REPLY = '该回复已删除';
  const result = [];

  for (const original of comments) {
    const top = { ...original };
    if (top.deletedAt) top.content = DELETED_TOP;

    const replies = (top.replies || []).map((r) => ({
      ...r,
      content: r.deletedAt ? DELETED_REPLY : r.content
    }));

    const byId = new Map(replies.map((r) => [r.id, r]));
    const children = new Map();
    children.set(top.id, []);

    for (const r of replies) {
      if (!children.has(r.entityId)) children.set(r.entityId, []);
      children.get(r.entityId).push(r.id);
      if (!children.has(r.id)) children.set(r.id, []);
    }

    const alive = new Set(replies.map((r) => r.id));
    let changed = true;
    while (changed) {
      changed = false;
      for (const id of Array.from(alive)) {
        const node = byId.get(id);
        if (!node || !node.deletedAt) continue;
        const kids = (children.get(id) || []).filter((cid) => alive.has(cid));
        if (kids.length === 0) {
          alive.delete(id);
          changed = true;
        }
      }
    }

    top.replies = replies.filter((r) => alive.has(r.id));
    if (!top.deletedAt || top.replies.length > 0) {
      result.push(top);
    }
  }

  return result;
}

/**
 * 合并相同接收者的文章/评论通知分组
 *
 * @param {Array<object>} data 原始通知事件列表
 * @returns {Record<string, Array<object>>} 按接收者用户 ID 分组的结果
 */
function optimizeGroupAndFilter(data) {
  const result = Object.create(null);
  data.forEach((item) => {
    let key;
    if (item.entityType === 'post' && String(item.authorId) !== String(item.userId)) {
      key = item.authorId;
    } else if (
      item.entityType === 'comment' &&
      String(item.replyToUserId) !== String(item.userId)
    ) {
      key = item.replyToUserId;
    } else {
      return;
    }
    result[key] = result[key] || [];
    result[key].push(item);
  });
  return result;
}

/**
 * 延迟异步清理上传或导出产生的临时文件/目录
 *
 * @param {string[]} filepaths 待清理文件或目录路径数组
 * @param {number} [delay=5000] 延迟毫秒数
 */
function clearCacheFiles(filepaths, delay = 5000) {
  const timer = setTimeout(() => {
    filepaths.forEach((filepath) => {
      fs.rm(
        filepath,
        {
          recursive: true,
          force: true,
          maxRetries: 3,
          retryDelay: 100
        },
        (err) => {
          if (err) {
            logger.warn({ err: err?.message, filepath }, 'temp_file_cleanup_failed');
          }
        }
      );
    });
  }, delay);
  timer.unref?.();
}

/**
 * 将 YYYYMMDD 日期字符串转换为 MySQL DATETIME 起止时间字符串
 *
 * @param {string|number} yyyymmdd 8 位日期字符串（如 20261219）
 * @param {boolean} [endOfDay=false] 为 true 时补齐 23:59:59，否则补齐 00:00:00
 * @returns {string} 标准日期时间字符串
 */
function yyyymmddToDateTime(yyyymmdd, endOfDay = false) {
  const str = String(yyyymmdd);
  const year = str.slice(0, 4);
  const month = str.slice(4, 6);
  const day = str.slice(6, 8);
  return endOfDay ? `${year}-${month}-${day} 23:59:59` : `${year}-${month}-${day} 00:00:00`;
}

module.exports = {
  decodeFile,
  transformComments,
  optimizeGroupAndFilter,
  clearCacheFiles,
  yyyymmddToDateTime,
  // 基础设施层兼容导出
  sendEmailConfig,
  sendVerificationEmail,
  uploadImageToGitHub,
  deleteGitHubImage,
  cleanupGitHubImageSafely
};
