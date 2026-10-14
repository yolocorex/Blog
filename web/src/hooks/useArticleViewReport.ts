import { useEffect } from 'react';

import api from '@/api';

// 有效阅读判定时长：停留超过该时间才上报，过滤“点开即关”的无效阅读
const VIEW_REPORT_DELAY = 3000;

/**
 * @description: 文章阅读量上报
 * 详情加载完成后延迟上报；同一浏览器会话内同一文章当天仅上报一次（sessionStorage 去重，
 * 存储不可用时静默降级为每次上报）；上报失败静默，不重试不提示（统计容忍误差）
 * @param articleId 文章 id
 * @param ready 详情数据是否已加载完成（避免详情加载失败时仍计数）
 */
export function useArticleViewReport(articleId: string, ready: boolean) {
  useEffect(() => {
    if (!ready || !articleId) return;

    // 会话内去重：同标签页同文章当天只计一次
    let viewedKey = '';
    try {
      const now = new Date();
      viewedKey = `viewed:${articleId}:${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
      if (sessionStorage.getItem(viewedKey)) return;
    } catch {
      // 隐私模式等场景 sessionStorage 不可用，降级为每次上报
    }

    const timer = setTimeout(() => {
      api.articleApi
        .reportArticleView({ articleId })
        .then(() => {
          try {
            sessionStorage.setItem(viewedKey, '1');
          } catch {
            // 存储不可用时跳过标记，同会话再次进入会重复计数（可容忍）
          }
        })
        .catch(() => {
          // 上报失败静默，不重试不提示
        });
    }, VIEW_REPORT_DELAY);

    return () => clearTimeout(timer);
  }, [articleId, ready]);
}
