/*
 * @Description: GitHub 图床与 jsDelivr CDN 存储基础设施服务（统一 15s 超时与补偿清理封装）
 */
const axios = require('axios');
const { randomUUID } = require('crypto');

const logger = require('../common/logger');

const GITHUB_API_TIMEOUT_MS = 15000;

/**
 * 构造 GitHub Contents API 认证请求头
 *
 * @returns {{ Authorization: string, Accept: string }} 请求头对象
 */
function buildGitHubHeaders() {
  return {
    Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
    Accept: 'application/vnd.github+json'
  };
}

/**
 * 上传图片至 GitHub 图床并返回 jsDelivr CDN 访问地址
 *
 * @param {Buffer} buffer 图片二进制数据
 * @param {string} mimetype MIME 类型（如 image/png）
 * @param {'cover' | 'md' | 'user'} [dir='cover'] 逻辑存储目录标识
 * @returns {Promise<{ fileName: string, cdnUrl: string, githubUrl: string }>} 上传结果
 */
async function uploadImageToGitHub(buffer, mimetype, dir = 'cover') {
  const {
    GITHUB_OWNER,
    GITHUB_REPO,
    GITHUB_USER_DIR,
    GITHUB_MD_DIR,
    GITHUB_COVER_DIR,
    GITHUB_COMMENT_DIR
  } = process.env;

  const dirMap = {
    cover: GITHUB_COVER_DIR,
    md: GITHUB_MD_DIR,
    user: GITHUB_USER_DIR,
    comment: GITHUB_COMMENT_DIR || 'comment'
  };

  const targetDir = dirMap[dir] || GITHUB_COVER_DIR;
  const ext = (mimetype && mimetype.split('/')[1]) || 'png';
  const fileName = `${randomUUID()}.${ext}`;
  const apiUrl = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/${targetDir}/${fileName}`;

  const response = await axios.put(
    apiUrl,
    {
      message: `upload image ${fileName}`,
      content: buffer.toString('base64')
    },
    {
      timeout: GITHUB_API_TIMEOUT_MS,
      headers: buildGitHubHeaders()
    }
  );

  const cdnUrl = `https://cdn.jsdelivr.net/gh/${GITHUB_OWNER}/${GITHUB_REPO}@master/${targetDir}/${fileName}`;

  return {
    fileName,
    cdnUrl,
    githubUrl: response.data.content.html_url
  };
}

/**
 * 根据 jsDelivr CDN URL 删除对应 GitHub 仓库中的图片文件
 *
 * @param {string} url 图片 CDN 地址
 * @returns {Promise<void>}
 */
async function deleteGitHubImage(url) {
  if (!url) return;

  const regex = /https:\/\/cdn\.jsdelivr\.net\/gh\/[^@]+@[^/]+\/(.+)/;
  const match = url.match(regex);
  if (!match) {
    throw new Error('Invalid GitHub CDN URL');
  }

  const filePath = match[1];
  const { GITHUB_OWNER, GITHUB_REPO } = process.env;
  const apiUrl = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/contents/${filePath}`;

  const getRes = await axios.get(apiUrl, {
    timeout: GITHUB_API_TIMEOUT_MS,
    headers: buildGitHubHeaders()
  });

  await axios.delete(apiUrl, {
    timeout: GITHUB_API_TIMEOUT_MS,
    headers: buildGitHubHeaders(),
    data: {
      message: `delete image ${filePath}`,
      sha: getRes.data.sha
    }
  });
}

/**
 * 事务提交后或失败回滚时的安全异步图片清理（记录告警日志但不抛出阻断主链路）
 *
 * @param {string} url 待清理 CDN 地址
 * @param {string} [scene='cleanup_image'] 日志场景标识
 */
function cleanupGitHubImageSafely(url, scene = 'cleanup_image') {
  if (!url) return;
  deleteGitHubImage(url).catch((err) => {
    logger.warn({ err: err?.message, url, scene }, 'github_image_cleanup_failed');
  });
}

module.exports = {
  uploadImageToGitHub,
  deleteGitHubImage,
  cleanupGitHubImageSafely
};
