/*
 * @Description: 文章详情统一悬浮操作轨（48px 舒展圆钮 + 20px 线性图标 + 高对比度描边角标 + 底部酷炫阅读进度环返回顶部）
 */

import { memo } from 'react';
import { Badge, Tooltip } from 'antd';
import {
  ArrowLeftOutlined,
  MessageOutlined,
  StarFilled,
  StarOutlined,
  UnorderedListOutlined
} from '@ant-design/icons';
import BackToTop from '@/components/BackToTop';

interface ArticleActionsProps {
  isFavorite: boolean;
  favoriteCount: number;
  commentCount: number;
  favoritePending: boolean;
  onOpenToc: () => void;
  onGoBack: () => void;
  onToggleFavorite: () => void;
  onFocusComment: () => void;
}

const ArticleActions = ({
  isFavorite,
  favoriteCount,
  commentCount,
  favoritePending,
  onOpenToc,
  onGoBack,
  onToggleFavorite,
  onFocusComment
}: ArticleActionsProps) => {
  return (
    <aside className="article-actions-dock" aria-label="文章快捷操作">
      <Tooltip title="目录大纲" placement="left">
        <button
          type="button"
          className="article-dock-btn"
          aria-label="目录大纲"
          onClick={onOpenToc}
        >
          <UnorderedListOutlined />
        </button>
      </Tooltip>

      <Tooltip title="返回上一页" placement="left">
        <button
          type="button"
          className="article-dock-btn"
          aria-label="返回上一页"
          onClick={onGoBack}
        >
          <ArrowLeftOutlined />
        </button>
      </Tooltip>

      <Badge
        className="article-dock-badge"
        count={favoriteCount}
        overflowCount={999}
        offset={[-3, 4]}
        color={isFavorite ? '#f59e0b' : 'var(--yolo-accent)'}
      >
        <Tooltip title={isFavorite ? '取消收藏' : '收藏文章'} placement="left">
          <button
            type="button"
            className={`article-dock-btn${isFavorite ? ' article-dock-btn--collected' : ''}`}
            aria-label={isFavorite ? '取消收藏' : '收藏文章'}
            disabled={favoritePending}
            onClick={onToggleFavorite}
          >
            {isFavorite ? <StarFilled /> : <StarOutlined />}
          </button>
        </Tooltip>
      </Badge>

      <Badge
        className="article-dock-badge"
        count={commentCount}
        overflowCount={999}
        offset={[-3, 4]}
        color="var(--yolo-accent)"
      >
        <Tooltip title="定位到评论区" placement="left">
          <button
            type="button"
            className="article-dock-btn"
            aria-label="定位到评论区"
            onClick={onFocusComment}
          >
            <MessageOutlined />
          </button>
        </Tooltip>
      </Badge>

      <BackToTop embedded />
    </aside>
  );
};

export default memo(ArticleActions);
