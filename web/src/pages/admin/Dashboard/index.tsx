/*
 * @Description: 弗弥社区企业级后台管理指挥舱（Bento Grid 布局、严格角色权限分离、Sparkline 环比 KPI、7d/30d 多维趋势、12周热力矩阵、超管治理健康舱 & 创作者六维雷达）
 */

import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Avatar, Button, Empty, Segmented, Space, Spin, Tag } from 'antd';
import {
  AuditOutlined,
  BarChartOutlined,
  CommentOutlined,
  EyeOutlined,
  FileTextOutlined,
  FireOutlined,
  LineChartOutlined,
  MessageOutlined,
  NotificationOutlined,
  PieChartOutlined,
  PlusOutlined,
  ReloadOutlined,
  StarOutlined,
  TagOutlined,
  TeamOutlined,
  UserAddOutlined,
  UserOutlined
} from '@ant-design/icons';
import dayjs from 'dayjs';
import EChart, { type ChartOption } from '@/components/EChart';
import api from '@/api';
import type {
  DashboardRange,
  DashboardStatsResponse,
  DashboardView
} from '@/api/services/dashboard/types';
import { useAppSelector } from '@/store/hooks';
import { THEME_ACCENTS } from '@/theme';
import KpiSparkCard from './components/KpiSparkCard';
import ActivityHeatmap from './components/ActivityHeatmap';
import SuperAdminSection from './components/SuperAdminSection';
import CreatorSection from './components/CreatorSection';
import styles from './Dashboard.module.scss';

type DonutDimension = 'category' | 'status' | 'role';

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 6) return '夜深了';
  if (hour < 12) return '上午好';
  if (hour < 14) return '中午好';
  if (hour < 18) return '下午好';
  return '晚上好';
}

function formatCompactWords(words: number): string {
  if (words >= 10000) return `${(words / 10000).toFixed(1)} 万字`;
  return `${words.toLocaleString()} 字`;
}

const Dashboard = () => {
  const navigate = useNavigate();
  const { username, role, roleCode, roleName } = useAppSelector((state) => state.userInfo);
  const { resolvedTheme, accent } = useAppSelector((state) => state.theme);

  const isSuperAdmin = roleCode === 'super_admin' || Number(role) === 1;
  const [range, setRange] = useState<DashboardRange>('7d');
  const [view, setView] = useState<DashboardView>(isSuperAdmin ? 'all' : 'self');
  const [donutDim, setDonutDim] = useState<DonutDimension>('category');
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<DashboardStatsResponse | null>(null);

  const effectiveView: DashboardView = isSuperAdmin ? view : 'self';
  const isAllScope = isSuperAdmin && effectiveView === 'all';

  const accentColor =
    resolvedTheme === 'dark'
      ? THEME_ACCENTS[accent]?.dark || '#2DD4BF'
      : THEME_ACCENTS[accent]?.light || '#0D9488';

  const loadStats = useCallback(
    async (forceRefresh = false) => {
      setLoading(true);
      try {
        const res = await api.dashboardApi.getDashboardStats({
          range,
          view: effectiveView,
          refresh: forceRefresh
        });
        if (res.code === '200' && res.data) {
          setData(res.data);
        }
      } finally {
        setLoading(false);
      }
    },
    [range, effectiveView]
  );

  useEffect(() => {
    void loadStats(false);
  }, [loadStats]);

  // 切换到个人创作视图时，若当前环形图在「用户角色」维则回退到分类维
  useEffect(() => {
    if (!isAllScope && donutDim === 'role') {
      setDonutDim('category');
    }
  }, [isAllScope, donutDim]);

  const overview = data?.overview;
  const deltas = data?.deltas;
  const trends = useMemo(() => data?.trends || data?.trends7d || [], [data]);
  const heatmap84d = useMemo(() => data?.heatmap84d || [], [data?.heatmap84d]);
  const tagStats = useMemo(() => data?.tagGroupInfo || [], [data?.tagGroupInfo]);
  const hotArticles = data?.hotArticles || [];
  const recentComments = data?.recentComments || [];
  const maxHotViews = Math.max(...hotArticles.map((a) => a.viewCount), 1);

  // 多维趋势组合图（柱状 + 渐变面积折线）
  const trendChartOption = useMemo<ChartOption>(
    () => ({
      tooltip: { trigger: 'axis', axisPointer: { type: 'cross' } },
      legend: { top: 0, right: 0 },
      grid: { left: 12, right: 12, top: 38, bottom: 10, containLabel: true },
      xAxis: {
        type: 'category',
        data: trends.map((item) => item.date.slice(5))
      },
      yAxis: { type: 'value', minInterval: 1 },
      series: [
        {
          name: '新增文章',
          type: 'bar',
          barMaxWidth: range === '30d' ? 10 : 20,
          itemStyle: { color: accentColor, borderRadius: [5, 5, 0, 0], opacity: 0.85 },
          data: trends.map((item) => item.articles)
        },
        {
          name: '新增评论',
          type: 'line',
          smooth: true,
          symbolSize: 5,
          itemStyle: { color: '#6366F1' },
          areaStyle: { opacity: 0.14 },
          data: trends.map((item) => item.comments)
        },
        {
          name: isAllScope ? '新增关注' : '新增粉丝',
          type: 'line',
          smooth: true,
          symbolSize: 5,
          itemStyle: { color: '#10B981' },
          data: trends.map((item) => item.follows ?? 0)
        },
        ...(isAllScope
          ? [
              {
                name: '新增用户',
                type: 'line' as const,
                smooth: true,
                symbolSize: 5,
                itemStyle: { color: '#F59E0B' },
                data: trends.map((item) => item.users)
              }
            ]
          : [])
      ]
    }),
    [trends, accentColor, isAllScope, range]
  );

  // 多维切换环形图数据（分类分布 / 稿件状态 / 用户角色）
  const donutData = useMemo(() => {
    if (donutDim === 'status') {
      const colorMap: Record<number, string> = {
        1: '#10B981',
        3: '#F59E0B',
        0: '#64748B',
        4: '#EF4444'
      };
      return (data?.articleStatusDist || [])
        .filter((item) => item.count > 0)
        .map((item) => ({
          name: item.name,
          value: item.count,
          itemStyle: { color: colorMap[item.status] }
        }));
    }
    if (donutDim === 'role' && isAllScope) {
      return (data?.superAdmin?.roleDistribution || []).map((item) => ({
        name: item.roleName,
        value: item.count
      }));
    }
    return (data?.articleGroupInfo || []).map((item) => ({
      name: item.category?.name || '未知分类',
      value: Number(item.articleCount || 0)
    }));
  }, [donutDim, data, isAllScope]);

  const donutChartOption = useMemo<ChartOption>(
    () => ({
      tooltip: {
        trigger: 'item',
        formatter: donutDim === 'role' ? '{b}：{c} 人 ({d}%)' : '{b}：{c} 篇 ({d}%)'
      },
      legend: { orient: 'horizontal', bottom: 0 },
      series: [
        {
          name: donutDim === 'role' ? '用户数' : '文章数',
          type: 'pie',
          radius: ['46%', '72%'],
          center: ['50%', '44%'],
          itemStyle: { borderRadius: 7, borderWidth: 2 },
          label: { show: false },
          emphasis: {
            scale: true,
            scaleSize: 6
          },
          data: donutData
        }
      ]
    }),
    [donutData, donutDim]
  );

  const tagChartOption = useMemo<ChartOption>(
    () => ({
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      grid: { left: 10, right: 20, top: 8, bottom: 8, containLabel: true },
      xAxis: { type: 'value', minInterval: 1 },
      yAxis: {
        type: 'category',
        inverse: true,
        data: tagStats.map((item) => item.name)
      },
      series: [
        {
          name: '关联文章',
          type: 'bar',
          barMaxWidth: 16,
          itemStyle: {
            color: accentColor,
            borderRadius: [0, 8, 8, 0]
          },
          data: tagStats.map((item) => item.articleCount)
        }
      ]
    }),
    [tagStats, accentColor]
  );

  // 核心 KPI 指标卡（按角色与视图严格区分）
  const kpiCards = useMemo(() => {
    const articleSpark = trends.map((t) => t.articles);
    const commentSpark = trends.map((t) => t.comments);
    const followSpark = trends.map((t) => t.follows ?? 0);
    const userSpark = trends.map((t) => t.users);
    const dmSpark = trends.map((t) => t.dms ?? 0);
    const periodLabel = range === '30d' ? '近30日' : '近7日';

    const baseCards = [
      {
        key: 'articles',
        label: isAllScope ? '全站文章' : '我的文章',
        value: overview?.articleCount ?? 0,
        sub: `已发 ${overview?.publishedCount ?? 0} · 待审 ${overview?.pendingCount ?? 0} · 草稿 ${overview?.draftCount ?? 0}`,
        icon: <FileTextOutlined />,
        accentColor,
        sparkData: articleSpark,
        growthPct: deltas?.articles.growthPct ?? null,
        highlight: isAllScope && (overview?.pendingCount ?? 0) > 0,
        onClick: () => navigate('/admin/articles')
      },
      {
        key: 'views',
        label: isAllScope ? '全站累计阅读' : '我的累计阅读',
        value: overview?.totalViews ?? 0,
        sub: `收藏 ${overview?.totalFavorites ?? 0} · ${formatCompactWords(overview?.totalWords ?? 0)}`,
        icon: <EyeOutlined />,
        accentColor: '#0EA5E9',
        sparkData: articleSpark,
        growthPct: null,
        onClick: () => navigate('/admin/articles')
      },
      {
        key: 'comments',
        label: isAllScope ? '社区有效评论' : '收到互动评论',
        value: overview?.totalComments ?? 0,
        sub: `${periodLabel}新增 +${deltas?.comments.current ?? 0}`,
        icon: <CommentOutlined />,
        accentColor: '#6366F1',
        sparkData: commentSpark,
        growthPct: deltas?.comments.growthPct ?? null,
        onClick: () => navigate('/admin/comments')
      },
      {
        key: 'follows',
        label: isAllScope ? '全站关注关系' : '我的粉丝数',
        value: overview?.totalFollows ?? 0,
        sub: `${periodLabel}新增 +${overview?.newFollows7d ?? 0}${
          !isAllScope && data?.creator ? ` · 我关注 ${data.creator.followingCount}` : ''
        }`,
        icon: <UserAddOutlined />,
        accentColor: '#10B981',
        sparkData: followSpark,
        growthPct: deltas?.follows.growthPct ?? null,
        onClick: () => navigate(isAllScope ? '/admin/users' : '/follows?tab=followers')
      }
    ];

    if (!isAllScope) {
      return baseCards;
    }

    return [
      ...baseCards,
      {
        key: 'users',
        label: '社区注册用户',
        value: overview?.totalUsers ?? 0,
        sub: `${periodLabel} +${overview?.newUsers7d ?? 0} · 禁言 ${overview?.bannedUsers ?? 0}`,
        icon: <TeamOutlined />,
        accentColor: '#F59E0B',
        sparkData: userSpark,
        growthPct: deltas?.users?.growthPct ?? null,
        onClick: () => navigate('/admin/users')
      },
      {
        key: 'dms',
        label: '站内私聊消息',
        value: data?.superAdmin?.dmSummary.totalMessages ?? 0,
        sub: `${periodLabel} +${data?.superAdmin?.dmSummary.periodMessages ?? 0} · ${
          data?.superAdmin?.dmSummary.conversationCount ?? 0
        } 会话`,
        icon: <MessageOutlined />,
        accentColor: '#EC4899',
        sparkData: dmSpark,
        growthPct: null,
        onClick: () => navigate('/notify?tab=dm')
      }
    ];
  }, [overview, deltas, trends, range, isAllScope, accentColor, data, navigate]);

  return (
    <Spin spinning={loading}>
      <div className={styles.dashboardShell}>
        {/* 1. 顶部 Hero 指挥舱 */}
        <section className={styles.heroBanner}>
          <div className={styles.heroLeft}>
            <div className={styles.heroTitleRow}>
              <h2 className={styles.heroTitle}>
                {getGreeting()}，{username || '管理员'}
              </h2>
              <Tag color="cyan" style={{ marginInlineEnd: 0 }}>
                {roleName || (isSuperAdmin ? '超级管理员' : '普通管理员')}
              </Tag>
              <Tag color={isAllScope ? 'geekblue' : 'purple'} style={{ marginInlineEnd: 0 }}>
                {isAllScope ? '全站运营指挥舱' : '个人创作工作台'}
              </Tag>
            </div>
            <p className={styles.heroSub}>
              {isAllScope
                ? '实时聚合弗弥社区内容产出、审核治理、用户增长、系统健康与安全审计指标'
                : '专注呈现您的个人发文走势、创作能力六维画像、稿件审核进度与读者互动反馈'}
            </p>
          </div>

          <div className={styles.heroControls}>
            <Space wrap size={8}>
              {isSuperAdmin && (
                <Segmented
                  size="small"
                  value={view}
                  onChange={(val) => setView(val as DashboardView)}
                  options={[
                    { label: '全站指挥舱', value: 'all' },
                    { label: '我的创作', value: 'self' }
                  ]}
                />
              )}
              <Segmented
                size="small"
                value={range}
                onChange={(val) => setRange(val as DashboardRange)}
                options={[
                  { label: '近 7 天', value: '7d' },
                  { label: '近 30 天', value: '30d' }
                ]}
              />
              <Button size="small" icon={<ReloadOutlined />} onClick={() => void loadStats(true)}>
                实时刷新
              </Button>
            </Space>

            <Space wrap size={8}>
              <Button
                type="primary"
                size="small"
                icon={<PlusOutlined />}
                onClick={() => navigate('/admin/articles')}
              >
                文章管理
              </Button>
              <Button
                size="small"
                icon={<CommentOutlined />}
                onClick={() => navigate('/admin/comments')}
              >
                评论管理
              </Button>
              {isSuperAdmin && (
                <>
                  <Button
                    size="small"
                    icon={<AuditOutlined />}
                    onClick={() => navigate('/admin/article-reviews')}
                  >
                    文章审核
                  </Button>
                  <Button
                    size="small"
                    icon={<NotificationOutlined />}
                    onClick={() => navigate('/admin/announcements')}
                  >
                    发布公告
                  </Button>
                </>
              )}
            </Space>
          </div>
        </section>

        {/* 2. Sparkline 环比 KPI 卡片矩阵 */}
        <section className={`${styles.kpiGrid} ${isAllScope ? styles.kpiGrid6 : styles.kpiGrid4}`}>
          {kpiCards.map((card) => (
            <KpiSparkCard
              key={card.key}
              label={card.label}
              value={card.value}
              sub={card.sub}
              icon={card.icon}
              accentColor={card.accentColor}
              sparkData={card.sparkData}
              growthPct={card.growthPct}
              highlight={card.highlight}
              onClick={card.onClick}
            />
          ))}
        </section>

        {/* 3. 多维趋势组合图 + 近 12 周发布热力矩阵 */}
        <section className={styles.trendBentoGrid}>
          <div className={styles.panelCard}>
            <div className={styles.panelHeader}>
              <span className={styles.panelTitle}>
                <LineChartOutlined style={{ color: 'var(--yolo-accent)' }} />
                <span>
                  {range === '30d' ? '近 30 天' : '近 7 天'}
                  {isAllScope ? '全站内容与社区增长趋势' : '个人创作与读者互动趋势'}
                </span>
              </span>
              <span className={styles.panelHint}>柱状为发文量 · 折线为互动与成长指标</span>
            </div>
            <EChart option={trendChartOption} style={{ width: '100%', height: 270 }} />
          </div>

          <ActivityHeatmap
            cells={heatmap84d}
            title={isAllScope ? '全站发文热力矩阵' : '我的创作热力矩阵'}
          />
        </section>

        {/* 4. 角色专属深度模块（超管全站治理/创作者榜/健康审计 vs 创作者六维雷达/稿件工作台） */}
        {isAllScope && data?.superAdmin && overview && (
          <SuperAdminSection overview={overview} superAdmin={data.superAdmin} range={range} />
        )}

        {!isAllScope && data?.creator && overview && (
          <CreatorSection overview={overview} creator={data.creator} accentColor={accentColor} />
        )}

        {/* 5. 多维占比环形图 + 热门标签 Top 10 */}
        <section className={styles.twoColGrid}>
          <div className={styles.panelCard}>
            <div className={styles.panelHeader}>
              <span className={styles.panelTitle}>
                <PieChartOutlined style={{ color: 'var(--yolo-accent)' }} />
                <span>多维结构分布</span>
              </span>
              <Segmented
                size="small"
                value={donutDim}
                onChange={(val) => setDonutDim(val as DonutDimension)}
                options={[
                  { label: '文章分类', value: 'category' },
                  { label: '稿件状态', value: 'status' },
                  ...(isAllScope ? [{ label: '用户角色', value: 'role' }] : [])
                ]}
              />
            </div>
            {donutData.length > 0 ? (
              <EChart option={donutChartOption} style={{ width: '100%', height: 270 }} />
            ) : (
              <Empty description="暂无结构分布数据" image={Empty.PRESENTED_IMAGE_SIMPLE} />
            )}
          </div>

          <div className={styles.panelCard}>
            <div className={styles.panelHeader}>
              <span className={styles.panelTitle}>
                <BarChartOutlined style={{ color: 'var(--yolo-accent)' }} />
                <span>{isAllScope ? '热门标签 Top 10' : '我常用的标签 Top 10'}</span>
              </span>
              <span className={styles.panelHint}>
                <TagOutlined /> 共 {overview?.tagCount ?? 0} 个标签
              </span>
            </div>
            {tagStats.length > 0 ? (
              <EChart option={tagChartOption} style={{ width: '100%', height: 270 }} />
            ) : (
              <Empty description="暂无标签关联文章" image={Empty.PRESENTED_IMAGE_SIMPLE} />
            )}
          </div>
        </section>

        {/* 6. 热门文章 Top 5（含热度条）+ 最新评论互动流 */}
        <section className={styles.twoColGrid}>
          <div className={styles.panelCard}>
            <div className={styles.panelHeader}>
              <span className={styles.panelTitle}>
                <FireOutlined style={{ color: 'var(--yolo-accent)' }} />
                <span>{isAllScope ? '全站热门文章 Top 5' : '我的热门文章 Top 5'}</span>
              </span>
              <Button type="link" size="small" onClick={() => navigate('/admin/articles')}>
                全部文章
              </Button>
            </div>
            {hotArticles.length === 0 ? (
              <Empty description="暂无已发布文章" image={Empty.PRESENTED_IMAGE_SIMPLE} />
            ) : (
              <div className={styles.listStack}>
                {hotArticles.map((art, index) => {
                  const pct = Math.max(8, Math.round((art.viewCount / maxHotViews) * 100));
                  return (
                    <div
                      key={art.id}
                      className={styles.hotRow}
                      onClick={() => navigate(`/article/${art.id}`)}
                    >
                      <span
                        className={`${styles.rankBadge} ${
                          index === 0
                            ? styles.rankGold
                            : index === 1
                              ? styles.rankSilver
                              : index === 2
                                ? styles.rankBronze
                                : ''
                        }`}
                      >
                        {index + 1}
                      </span>
                      <div className={styles.hotMain}>
                        <div className={styles.hotTopLine}>
                          <span className={styles.hotTitle}>{art.title}</span>
                          <span className={styles.hotStats}>
                            <span>
                              <EyeOutlined /> {art.viewCount}
                            </span>
                            <span>
                              <StarOutlined /> {art.favoriteCount}
                            </span>
                            <span>
                              <CommentOutlined /> {art.commentCount}
                            </span>
                          </span>
                        </div>
                        <div className={styles.barTrack}>
                          <div className={styles.barFill} style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className={styles.panelCard}>
            <div className={styles.panelHeader}>
              <span className={styles.panelTitle}>
                <CommentOutlined style={{ color: 'var(--yolo-accent)' }} />
                <span>{isAllScope ? '全站最新评论动态' : '我的文章最新评论'}</span>
              </span>
              <Button type="link" size="small" onClick={() => navigate('/admin/comments')}>
                去管理
              </Button>
            </div>
            {recentComments.length === 0 ? (
              <Empty description="暂无评论互动" image={Empty.PRESENTED_IMAGE_SIMPLE} />
            ) : (
              <div className={styles.listStack}>
                {recentComments.map((item) => (
                  <div
                    key={item.id}
                    className={styles.commentRow}
                    onClick={() => navigate(`/article/${item.articleId}`)}
                  >
                    <Avatar size={32} src={item.avatar || undefined} icon={<UserOutlined />} />
                    <div className={styles.commentBody}>
                      <div className={styles.commentMeta}>
                        <span className={styles.commentAuthorLine}>
                          <strong style={{ color: 'var(--yolo-text)' }}>{item.username}</strong> ·{' '}
                          {item.articleTitle}
                        </span>
                        <span className={styles.timeBadge}>
                          {dayjs(item.createdAt).format('MM-DD HH:mm')}
                        </span>
                      </div>
                      <div className={styles.commentContent}>{item.content}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </Spin>
  );
};

export default memo(Dashboard);
