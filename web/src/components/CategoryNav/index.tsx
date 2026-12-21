import React, { memo } from 'react';
import { Link, useLocation } from 'react-router-dom';
import type { RouteItem } from '@/types/app/common';
import { useAppSelector } from '@/store/hooks';

type ArticleCategoryNavProps = {
  direction?: 'horizontal' | 'vertical';
};

const CategoryNav: React.FC<ArticleCategoryNavProps> = ({ direction = 'vertical' }) => {
  const location = useLocation();
  const { categoryRoutes } = useAppSelector((state) => state.navigation);

  return (
    <div className={direction === 'vertical' ? 'vertical-category-nav' : 'horizontal-category-nav'}>
      {categoryRoutes.map((route: RouteItem) => {
        const target = '/' + route.path.replace(/^\/+/, '');
        return (
          <Link
            to={target}
            className={location.pathname === target ? 'active-category' : ''}
            key={route.name}
          >
            {direction === 'vertical' && route.meta.icon && (
              <i className={`iconfont ${route.meta.icon}`} />
            )}
            <span>{route.meta.title}</span>
          </Link>
        );
      })}
    </div>
  );
};

export default memo(CategoryNav);
