/*
 * @Description: 文章详情顶部元信息展示组件（作者、发布日期、分类、标签与浏览量）
 */

import { memo } from 'react';
import { Tag } from 'antd';
import dayjs from 'dayjs';
import authorSvg from '@/assets/svg/author.svg';
import releaseTimeSvg from '@/assets/svg/release-time.svg';
import categorySvg from '@/assets/svg/category.svg';
import tagSvg from '@/assets/svg/tag.svg';
import viewsSvg from '@/assets/svg/views.svg';
import type { ViewArticleDetailResult } from '@/types/app/common';

const TAG_COLORS = ['green', 'cyan', 'purple'];

interface ArticleMetaProps {
  article: ViewArticleDetailResult;
}

const ArticleMeta = ({ article }: ArticleMetaProps) => {
  return (
    <div className="article-header">
      <div className="article-title">{article.title}</div>
      <div className="article-mate">
        <div className="article-author">
          <img src={authorSvg} alt="" title="文章作者" />
          <span>{article.user ? article.user.username : '匿名用户'}</span>
        </div>

        <div className="release-time">
          <img src={releaseTimeSvg} alt="" title="发布时间" />
          <span>{dayjs(article.createdAt).format('YYYY-MM-DD')}</span>
        </div>

        <div className="article-category">
          <img src={categorySvg} alt="" title="分类" />
          <Tag color={article.category ? 'blue' : '#d6d6d6'}>
            {article.category ? article.category.name : '未分类'}
          </Tag>
        </div>

        {article.tags && article.tags.length > 0 ? (
          <div className="article-tags">
            <img src={tagSvg} alt="" title="标签" />
            {article.tags.map((tag, index) => (
              <Tag color={TAG_COLORS[index % TAG_COLORS.length]} key={tag.id}>
                {tag.name}
              </Tag>
            ))}
          </div>
        ) : null}

        <div className="article-views">
          <img src={viewsSvg} alt="" title="浏览量" />
          <span>{article.viewCount}</span>
        </div>
      </div>
    </div>
  );
};

export default memo(ArticleMeta);
