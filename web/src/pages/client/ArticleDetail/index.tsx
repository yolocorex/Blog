/*
 * @Author: yolo
 * @Date: 2025-09-12 10:05:16
 * @LastEditors: yolo
 * @LastEditTime: 2026-12-19 22:55:00
 * @FilePath: /web/src/pages/client/ArticleDetail/index.tsx
 * @Description: 文章阅读详情页主容器（由元信息、Markdown 渲染器、大纲抽屉、悬浮操作栏与评论区组合）
 */

import { memo, useCallback, useEffect, useRef, useState } from 'react';
import type { ClipboardEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Skeleton, message } from 'antd';
import type { TextAreaRef } from 'antd/es/input/TextArea';
import '@/assets/styles/markdown.scss';
import api from '@/api';
import type { ViewArticleDetailResult } from '@/types/app/common';
import { useAppSelector } from '@/store/hooks';
import { useArticleViewReport } from '@/hooks/useArticleViewReport';
import { unsealArticleContent } from '@/utils/articleCrypto';
import ArticleMeta from './components/ArticleMeta';
import MarkdownViewer from './components/MarkdownViewer';
import ArticleToc from './components/ArticleToc';
import ArticleActions from './components/ArticleActions';
import CommentSection from './components/CommentSection';
import type { TocItem } from './types';

const ArticleDetail = () => {
  const { userId, avatar } = useAppSelector((state) => state.userInfo);
  const { id: articleId } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const commentRef = useRef<TextAreaRef>(null);
  const articleMainRef = useRef<HTMLDivElement>(null);
  const jumpCleanupRef = useRef<(() => void) | null>(null);
  const favoriteLockRef = useRef(false);

  const [articleDetail, setArticleDetail] = useState<ViewArticleDetailResult | null>(null);
  const [commentCount, setCommentCount] = useState(0);
  const [isFavorite, setIsFavorite] = useState(false);
  const [favoriteCount, setFavoriteCount] = useState(0);
  const [favoritePending, setFavoritePending] = useState(false);
  const [tocOpen, setTocOpen] = useState(false);
  const [tocTree, setTocTree] = useState<TocItem[]>([]);

  // 加载文章详情并在浏览器内存中实时解密受保护正文（零 Storage / Redux 落盘）
  useEffect(() => {
    if (!articleId) return;
    let active = true;

    api.articleApi
      .viewArticleDetail({ articleId })
      .then(async (res) => {
        if (!active) return;
        const data = res.data;
        let plainContent = data.content || '';
        if (data.contentProtected) {
          plainContent = await unsealArticleContent(String(data.id), data.contentProtected);
        }
        if (!active) return;

        setArticleDetail({
          ...data,
          content: plainContent,
          contentProtected: undefined
        });
        setCommentCount(data.commentCount);
        setFavoriteCount(data.favoriteCount);
        setIsFavorite(Boolean(userId && data.favorites?.length));
      })
      .catch(() => {
        if (active) {
          message.error('文章内容加载或解密失败，请刷新重试');
        }
      });

    return () => {
      active = false;
    };
  }, [articleId, userId]);

  // 文章阅读量上报（详情加载完成且 ID 与当前路由一致才计数）
  useArticleViewReport(articleId || '', String(articleDetail?.id) === articleId);

  /**
   * 收藏/取消收藏（使用同步并发锁替代脆性 debounce，杜绝连点导致计数漂移）
   */
  const handleToggleFavorite = useCallback(async () => {
    if (!articleDetail) return;
    if (!userId) {
      document.getElementById('auth-button')?.click();
      return;
    }
    if (favoriteLockRef.current) return;

    favoriteLockRef.current = true;
    setFavoritePending(true);
    const nextAction = isFavorite ? 'remove' : 'add';

    try {
      await api.articleApi.toggleArticleFavorite({
        articleIds: [articleDetail.id],
        action: nextAction
      });
      setIsFavorite((prev) => !prev);
      setFavoriteCount((prev) => Math.max(0, prev + (nextAction === 'add' ? 1 : -1)));
    } finally {
      favoriteLockRef.current = false;
      setFavoritePending(false);
    }
  }, [articleDetail, isFavorite, userId]);

  const handleTocChange = useCallback((tree: TocItem[]) => {
    setTocTree(tree);
  }, []);

  const handleOpenToc = useCallback(() => setTocOpen(true), []);
  const handleCloseToc = useCallback(() => setTocOpen(false), []);
  const handleGoBack = useCallback(() => navigate(-1), [navigate]);

  useEffect(() => {
    return () => {
      jumpCleanupRef.current?.();
      jumpCleanupRef.current = null;
    };
  }, []);

  /**
   * 平滑定位评论区并防图片晚加载撑高正文导致的“先定位后上滚”回弹现象
   */
  const handleFocusComment = useCallback(() => {
    jumpCleanupRef.current?.();
    const targetEl = document.getElementById('article-comment-section');
    if (targetEl) {
      targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    commentRef.current?.focus({ preventScroll: true });

    const mainEl = articleMainRef.current;
    if (!targetEl || !mainEl || typeof ResizeObserver === 'undefined') return;

    let userInteracted = false;
    const cancelStabilizer = () => {
      userInteracted = true;
      cleanup();
    };

    const observer = new ResizeObserver(() => {
      if (userInteracted) return;
      targetEl.scrollIntoView({ behavior: 'auto', block: 'start' });
    });

    const timer = window.setTimeout(() => {
      cleanup();
    }, 1200);

    const cleanup = () => {
      observer.disconnect();
      window.clearTimeout(timer);
      window.removeEventListener('wheel', cancelStabilizer);
      window.removeEventListener('touchstart', cancelStabilizer);
      if (jumpCleanupRef.current === cleanup) {
        jumpCleanupRef.current = null;
      }
    };

    observer.observe(mainEl);
    window.addEventListener('wheel', cancelStabilizer, { passive: true });
    window.addEventListener('touchstart', cancelStabilizer, { passive: true });
    jumpCleanupRef.current = cleanup;
  }, []);

  /**
   * 仅对正文大段文字复制附加轻量版权声明，放行代码块复制以保持技术博客阅读体验
   */
  const handleArticleCopy = useCallback(
    (e: ClipboardEvent<HTMLDivElement>) => {
      const selection = window.getSelection();
      if (!selection || selection.isCollapsed) return;

      const selectedText = selection.toString();
      if (selectedText.trim().length <= 40) return;

      const anchorEl =
        selection.anchorNode instanceof Element
          ? selection.anchorNode
          : selection.anchorNode?.parentElement;
      if (anchorEl?.closest('pre, code')) return;

      const authorName = articleDetail?.user?.username || '作者';
      const notice = `\n\n---\n作者：${authorName}\n原文链接：${window.location.href}\n版权声明：本文为原创内容，转载请注明出处。`;
      e.clipboardData.setData('text/plain', `${selectedText}${notice}`);
      e.preventDefault();
    },
    [articleDetail?.user?.username]
  );

  if (!articleDetail) {
    return (
      <div className="article-container">
        <div className="article-main" style={{ padding: '2rem' }}>
          <Skeleton active title={{ width: '60%' }} paragraph={{ rows: 10 }} />
        </div>
      </div>
    );
  }

  return (
    <div className="article-container">
      <div ref={articleMainRef} className="article-main" onCopy={handleArticleCopy}>
        <ArticleMeta article={articleDetail} />
        <MarkdownViewer content={articleDetail.content} onTocChange={handleTocChange} />
      </div>

      <CommentSection
        ref={commentRef}
        articleId={articleDetail.id}
        articleAuthorId={articleDetail.userId || articleDetail.user?.id || null}
        commentCount={commentCount}
        currentUserId={userId}
        currentUserAvatar={avatar}
        onCommentCountChange={setCommentCount}
      />

      <ArticleActions
        isFavorite={isFavorite}
        favoriteCount={favoriteCount}
        commentCount={commentCount}
        favoritePending={favoritePending}
        onOpenToc={handleOpenToc}
        onGoBack={handleGoBack}
        onToggleFavorite={handleToggleFavorite}
        onFocusComment={handleFocusComment}
      />

      <ArticleToc open={tocOpen} tocTree={tocTree} onClose={handleCloseToc} />
    </div>
  );
};

export default memo(ArticleDetail);
