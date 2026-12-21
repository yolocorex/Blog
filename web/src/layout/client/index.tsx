/*
 * @Author: yolo
 * @Date: 2025-09-12 17:11:07
 * @LastEditors: yolo
 * @LastEditTime: 2026-03-02 17:40:27
 * @FilePath: /web/src/layout/client/index.tsx
 * @Description: 前台页面布局
 */

import { memo } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useHeaderScroll } from '@/hooks/useHeaderScroll';
import { useAutoCancelRequests } from '@/api/http';
import '@/assets/styles/client.scss';
import CategoryNav from '@/components/CategoryNav';
import AuthorCard from '@/components/AuthorCard';
import ArticleRankingList from '@/components/ArticleRankingList';
import { useAppSelector } from '@/store/hooks';
import Header from '@/components/Header';
import AnnouncementBar from '@/components/AnnouncementBar';
import BackToTop from '@/components/BackToTop';

const ClientLayout = () => {
  useAutoCancelRequests();
  const hidden = useHeaderScroll();

  const { categoryRoutes } = useAppSelector((state) => state.navigation);
  const location = useLocation();

  // 判断当前路径，选择不同的布局
  const renderLayout = () => {
    if (
      location.pathname === '/' ||
      categoryRoutes.some((route) => `/${route.path}` === location.pathname)
    ) {
      return (
        <>
          {categoryRoutes.length > 0 && (
            <nav className={`main-header ${hidden ? 'sticky' : ''}`}>
              <CategoryNav direction={'horizontal'} />
            </nav>
          )}

          <div className="main-content">
            {categoryRoutes.length > 0 && (
              <nav className={`sidebar-left ${hidden ? 'sticky' : ''}`}>
                <CategoryNav direction={'vertical'} />
              </nav>
            )}

            <div className="entry-list-content">
              <Outlet />
            </div>

            <aside className={`sidebar-right ${hidden ? 'sticky' : ''}`}>
              <AuthorCard />
              <ArticleRankingList />
            </aside>
          </div>
        </>
      );
    }

    return (
      <div className="main-content main-content--single">
        <Outlet />
      </div>
    );
  };

  return (
    <div className="app-container">
      <header className={`app-header ${hidden ? 'header-hidden' : ''}`}>
        <Header />
      </header>

      <AnnouncementBar />

      <main className="app-main">{renderLayout()}</main>
      {!location.pathname.startsWith('/article/') && <BackToTop />}
    </div>
  );
};

export default memo(ClientLayout);
