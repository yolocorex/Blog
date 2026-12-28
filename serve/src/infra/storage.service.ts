/**
 * @fileoverview GitHub 图床与 jsDelivr CDN 存储适配器服务（带 15s 硬超时与异步失败补偿清理）
 * @description
 *   高并发短事务约束：所有 `uploadImage` / `deleteImage` 网络 I/O 必须在数据库事务外部执行，
 *   若后续数据库事务回滚，通过 `cleanupImageSafely` 执行异步补偿删除，避免图床孤儿文件堆积。
 */
import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import axios from 'axios';
import { AppLoggerService } from '../common/logger/app-logger.service';

const GITHUB_API_TIMEOUT_MS = 15000;

export type ImageStorageBucket = 'cover' | 'md' | 'user' | 'comment';

export interface UploadedImageResult {
  readonly fileName: string;
  readonly cdnUrl: string;
  readonly githubUrl: string;
}

@Injectable()
export class StorageService {
  constructor(private readonly logger: AppLoggerService) {}

  private buildGitHubHeaders(): { Authorization: string; Accept: string } {
    return {
      Authorization: `Bearer ${process.env.GITHUB_TOKEN || ''}`,
      Accept: 'application/vnd.github+json'
    };
  }

  /**
   * 上传二进制图片至 GitHub 图床仓库并返回 jsDelivr CDN 地址
   */
  public async uploadImageToGitHub(
    buffer: Buffer,
    mimetype: string,
    dir: ImageStorageBucket = 'cover'
  ): Promise<UploadedImageResult> {
    const owner = process.env.GITHUB_OWNER || '';
    const repo = process.env.GITHUB_REPO || '';
    const dirMap: Record<ImageStorageBucket, string> = {
      cover: process.env.GITHUB_COVER_DIR || 'cover',
      md: process.env.GITHUB_MD_DIR || 'md',
      user: process.env.GITHUB_USER_DIR || 'user',
      comment: process.env.GITHUB_COMMENT_DIR || 'comment'
    };

    const targetDir = dirMap[dir] || dirMap.cover;
    const rawExt = (mimetype && mimetype.split('/')[1]) || 'png';
    const safeExt = rawExt.replace(/[^a-zA-Z0-9]/g, '') || 'png';
    const fileName = `${randomUUID()}.${safeExt}`;
    const apiUrl = `https://api.github.com/repos/${owner}/${repo}/contents/${targetDir}/${fileName}`;

    const response = await axios.put<{ content?: { html_url?: string } }>(
      apiUrl,
      {
        message: `upload image ${fileName}`,
        content: buffer.toString('base64')
      },
      {
        timeout: GITHUB_API_TIMEOUT_MS,
        headers: this.buildGitHubHeaders()
      }
    );

    const cdnUrl = `https://cdn.jsdelivr.net/gh/${owner}/${repo}@master/${targetDir}/${fileName}`;

    return {
      fileName,
      cdnUrl,
      githubUrl: response.data?.content?.html_url || ''
    };
  }

  /**
   * 根据 jsDelivr CDN URL 删除对应 GitHub 仓库图片
   */
  public async deleteGitHubImage(url?: string | null): Promise<void> {
    if (!url) return;

    const regex = /^https:\/\/cdn\.jsdelivr\.net\/gh\/[^@]+@[^/]+\/(.+)$/;
    const match = url.match(regex);
    if (!match || !match[1] || match[1].includes('..')) {
      throw new Error('Invalid GitHub CDN URL');
    }

    const filePath = match[1];
    const owner = process.env.GITHUB_OWNER || '';
    const repo = process.env.GITHUB_REPO || '';
    const apiUrl = `https://api.github.com/repos/${owner}/${repo}/contents/${filePath}`;

    const getRes = await axios.get<{ sha: string }>(apiUrl, {
      timeout: GITHUB_API_TIMEOUT_MS,
      headers: this.buildGitHubHeaders()
    });

    await axios.delete(apiUrl, {
      timeout: GITHUB_API_TIMEOUT_MS,
      headers: this.buildGitHubHeaders(),
      data: {
        message: `delete image ${filePath}`,
        sha: getRes.data.sha
      }
    });
  }

  /**
   * 异步非阻塞安全清理旧图片（失败仅输出告警日志，不中断主业务响应）
   */
  public cleanupGitHubImageSafely(url?: string | null, scene = 'cleanup_image'): void {
    if (!url) return;
    this.deleteGitHubImage(url).catch((err: unknown) => {
      this.logger.warn(
        { err: err instanceof Error ? err.message : String(err), url, scene },
        'github_image_cleanup_failed'
      );
    });
  }
}
