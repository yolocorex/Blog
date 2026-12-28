/**
 * @fileoverview 文件解析、临时缓存异步清理与日期边界转换纯工具集
 */
import fs from 'node:fs';
import { rootPinoLogger } from '../logger/app-logger.service';

export interface DecodedMarkdownFile {
  content: string;
  title?: string;
  date?: string;
  tags?: string[];
  category?: string[];
}

/**
 * 解析上传 Markdown 文件顶部的 Hexo/YAML 风格 Frontmatter 元信息
 *
 * @param fileData 原始 UTF-8 Markdown 文本
 * @returns 剥离 Frontmatter 后的正文与提取出的标题/日期/标签/分类
 */
export function decodeFile(fileData: string): DecodedMarkdownFile {
  const sliceData = fileData.slice(0, 500).trim();
  const lastIndex = sliceData.lastIndexOf('\n---');
  const hasPrefix = sliceData.indexOf('---') === 0 && lastIndex > 0;
  if (!hasPrefix) {
    return { content: fileData };
  }

  const result: DecodedMarkdownFile = { content: '' };
  const prefixData = sliceData.slice(4, lastIndex);
  const keyList = prefixData.match(/.*[a-z]:/g) || [];

  keyList.forEach((prev, i) => {
    const next = keyList[i + 1];
    const start = prefixData.indexOf(prev) + prev.length;
    const end = next ? prefixData.indexOf(next) : -1;
    const trimStr =
      end === -1 ? prefixData.slice(start).trim() : prefixData.slice(start, end).trim();
    const valueArr = trimStr.split('\n').reduce<string[]>((list, item) => {
      const cleaned = item.trim();
      list.push(cleaned.startsWith('- ') ? cleaned.slice(2) : cleaned);
      return list;
    }, []);

    const key = prev.replace(/:/, '').trim();
    if (key === 'title' && valueArr[0]) {
      result.title = valueArr[0].replace(/^(\s|[,'"])+|(\s|[,'"])+$/g, '');
    } else if (key === 'date' && valueArr[0]) {
      result.date = valueArr[0];
    } else if (key === 'tags') {
      result.tags = valueArr;
    } else if (key === 'category') {
      result.category = valueArr;
    }
  });

  result.content = fileData.slice(lastIndex + 4).trim();
  return result;
}

/**
 * 异步抽样校验上传的临时文件是否为空内容（文本文件仅抽检头部 4KB，防止大文件同步读阻塞事件循环与 OOM）
 *
 * @param filepath 临时文件磁盘路径
 * @param size 文件字节大小
 * @param mimetype MIME 类型
 * @returns 内容为空返回 true
 */
export async function isUploadedFileEmpty(
  filepath: string,
  size: number,
  mimetype: string
): Promise<boolean> {
  if (!filepath || size <= 0) return true;

  const isTextLike =
    mimetype.startsWith('text/') ||
    mimetype === 'application/json' ||
    mimetype === 'application/octet-stream';
  if (!isTextLike) return false;

  const handle = await fs.promises.open(filepath, 'r');
  try {
    const sampleSize = Math.min(size, 4096);
    const buffer = Buffer.alloc(sampleSize);
    const { bytesRead } = await handle.read(buffer, 0, sampleSize, 0);
    const content = buffer.subarray(0, bytesRead).toString('utf8');
    return content.replace(/[\uFEFF\n\r]/g, '').trim().length === 0;
  } finally {
    await handle.close();
  }
}

/**
 * 延迟异步清理上传或 ZIP 导出产生的临时文件/目录（unref 定时器不阻塞进程优雅退出）
 *
 * @param filepaths 待清理的文件或目录绝对路径列表
 * @param delayMs 延迟清理毫秒数（默认 5000ms，留足流式响应发送窗口）
 */
export function clearCacheFiles(filepaths: readonly string[], delayMs = 5000): void {
  if (!filepaths || filepaths.length === 0) return;
  const uniquePaths = Array.from(new Set(filepaths.filter(Boolean)));
  if (uniquePaths.length === 0) return;

  const timer = setTimeout(() => {
    for (const filepath of uniquePaths) {
      fs.rm(filepath, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }, (err) => {
        if (err) {
          rootPinoLogger.warn({ err: err.message, filepath }, 'temp_file_cleanup_failed');
        }
      });
    }
  }, delayMs);
  timer.unref?.();
}

/**
 * 将 `YYYYMMDD` 紧凑日期字符串转换为东八区（+08:00）起止 Date 实例，兼容 PostgreSQL TIMESTAMPTZ 精确区间检索
 *
 * @param yyyymmdd 8 位日期字符串（如 `20261222`）
 * @param endOfDay 为 true 时返回当日 `23:59:59.999+08:00`，否则返回 `00:00:00.000+08:00`
 * @returns Date 对象
 */
export function yyyymmddToDate(yyyymmdd: string | number, endOfDay = false): Date {
  const str = String(yyyymmdd).trim();
  const year = str.slice(0, 4);
  const month = str.slice(4, 6);
  const day = str.slice(6, 8);
  const timePart = endOfDay ? '23:59:59.999+08:00' : '00:00:00.000+08:00';
  return new Date(`${year}-${month}-${day}T${timePart}`);
}
