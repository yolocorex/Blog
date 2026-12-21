/*
 * @Description: 创作者个人视图专属模块（创作能力六维雷达图、篇均转化微指标、我的稿件四态工作台与驳回原因提醒）
 */

import { memo, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Empty, Tag } from 'antd';
import {
  CheckCircleOutlined,
  ClockCircleOutlined,
  EditOutlined,
  ExclamationCircleOutlined,
  RadarChartOutlined
} from '@ant-design/icons';
import dayjs from 'dayjs';
import EChart, { type ChartOption } from '@/components/EChart';
import type { CreatorDashboardData, DashboardOverview } from '@/api/services/dashboard/types';
import styles from '../Dashboard.module.scss';

interface CreatorSectionProps {
  overview: DashboardOverview;
  creator: CreatorDashboardData;
  accentColor: string;
}

const STATUS_META: Record<number, { text: string; color: string }> = {
  4: { text: '已驳回', color: 'error' },
  3: { text: '待审核', color: 'warning' },
  0: { text: '草稿', color: 'default' }
};

function formatWords(words: number): string {
  if (words >= 10000) return `${(words / 10000).toFixed(1)} 万字`;
  return `${words.toLocaleString()} 字`;
}

const CreatorSection = ({ overview, creator, accentColor }: CreatorSectionProps) => {
  const navigate = useNavigate();

  const radarOption = useMemo<ChartOption>(
    () => ({
      tooltip: { trigger: 'item' },
      radar: {
        radius: '66%',
        indicator: [
          { name: '发文产量', max: 100 },
          { name: '阅读热度', max: 100 },
          { name: '收藏转化', max: 100 },
          { name: '评论互动', max: 100 },
          { name: '粉丝影响', max: 100 },
          { name: '过审效率', max: 100 }
        ]
      },
      series: [
        {
          name: '创作能力画像',
          type: 'radar',
          data: [
            {
              value: [
                creator.radarScores.output,
                creator.radarScores.reach,
                creator.radarScores.collection,
                creator.radarScores.engagement,
                creator.radarScores.fans,
                creator.radarScores.passRate
              ],
              name: '我的六维画像',
              symbolSize: 6,
              lineStyle: { color: accentColor, width: 2 },
              itemStyle: { color: accentColor },
              areaStyle: { color: accentColor, opacity: 0.2 }
            }
          ]
        }
      ]
    }),
    [creator.radarScores, accentColor]
  );

  const totalArticles = Math.max(overview.articleCount, 1);
  const statusBars = [
    {
      key: 'published',
      label: '已发布',
      count: overview.publishedCount,
      pct: Math.round((overview.publishedCount / totalArticles) * 100),
      color: '#10B981'
    },
    {
      key: 'pending',
      label: '待审核',
      count: overview.pendingCount,
      pct: Math.round((overview.pendingCount / totalArticles) * 100),
      color: '#F59E0B'
    },
    {
      key: 'draft',
      label: '草稿箱',
      count: overview.draftCount,
      pct: Math.round((overview.draftCount / totalArticles) * 100),
      color: '#64748B'
    },
    {
      key: 'rejected',
      label: '已驳回',
      count: overview.rejectedCount,
      pct: Math.round((overview.rejectedCount / totalArticles) * 100),
      color: '#EF4444'
    }
  ];

  return (
    <section className={styles.twoColGrid}>
      {/* 左：创作能力六维雷达图 + 篇均传播指标 */}
      <div className={styles.panelCard}>
        <div className={styles.panelHeader}>
          <span className={styles.panelTitle}>
            <RadarChartOutlined style={{ color: 'var(--yolo-accent)' }} />
            <span>创作能力六维画像</span>
          </span>
          <span className={styles.panelHint}>
            累计创作 <strong>{formatWords(overview.totalWords)}</strong>
          </span>
        </div>

        <EChart option={radarOption} style={{ width: '100%', height: 245 }} />

        <div className={styles.creatorMiniGrid}>
          <div className={styles.miniMetric}>
            <span>篇均阅读</span>
            <strong>{creator.avgViewsPerArticle.toLocaleString()}</strong>
          </div>
          <div className={styles.miniMetric}>
            <span>篇均收藏</span>
            <strong>{creator.avgFavoritesPerArticle}</strong>
          </div>
          <div className={styles.miniMetric}>
            <span>篇均评论</span>
            <strong>{creator.avgCommentsPerArticle}</strong>
          </div>
          <div className={styles.miniMetric}>
            <span>审核通过率</span>
            <strong>{creator.passRatePct}%</strong>
          </div>
        </div>
      </div>

      {/* 右：我的稿件四态工作台 */}
      <div className={styles.panelCard}>
        <div className={styles.panelHeader}>
          <span className={styles.panelTitle}>
            <EditOutlined style={{ color: 'var(--yolo-accent)' }} />
            <span>我的稿件状态工作台</span>
          </span>
          <Button type="link" size="small" onClick={() => navigate('/admin/articles')}>
            去创作 / 管理
          </Button>
        </div>

        {/* 四态彩色占比条 */}
        <div className={styles.statusProgressBar}>
          {statusBars.map(
            (bar) =>
              bar.count > 0 && (
                <div
                  key={bar.key}
                  style={{ width: `${Math.max(bar.pct, 4)}%`, background: bar.color }}
                  title={`${bar.label}: ${bar.count} 篇`}
                />
              )
          )}
        </div>
        <div className={styles.statusLegendRow}>
          {statusBars.map((bar) => (
            <span key={bar.key} className={styles.statusLegendItem}>
              <span className={styles.statusDot} style={{ background: bar.color }} />
              <span>
                {bar.label} <strong>{bar.count}</strong>
              </span>
            </span>
          ))}
        </div>

        {/* 待处理稿件（优先展示被驳回与待审核，再展示草稿） */}
        <div className={styles.subSectionTitle}>待处理与草稿快捷列表</div>
        {creator.actionableArticles.length === 0 ? (
          <Empty
            description="所有稿件均已顺利发布，继续保持创作热情"
            image={Empty.PRESENTED_IMAGE_SIMPLE}
          />
        ) : (
          <div className={styles.listStack}>
            {creator.actionableArticles.map((art) => {
              const meta = STATUS_META[art.status] || { text: '草稿', color: 'default' };
              return (
                <div
                  key={art.id}
                  className={styles.actionableRow}
                  onClick={() => navigate('/admin/articles')}
                >
                  <div className={styles.actionableTop}>
                    <span className={styles.actionableTitle}>
                      {art.status === 4 ? (
                        <ExclamationCircleOutlined style={{ color: '#EF4444' }} />
                      ) : art.status === 3 ? (
                        <ClockCircleOutlined style={{ color: '#F59E0B' }} />
                      ) : (
                        <CheckCircleOutlined style={{ color: '#64748B' }} />
                      )}
                      <span>{art.title}</span>
                    </span>
                    <Tag color={meta.color} style={{ marginInlineEnd: 0 }}>
                      {meta.text}
                    </Tag>
                  </div>
                  <div className={styles.actionableMeta}>
                    <span className={styles.rejectReason}>
                      {art.status === 4 && art.reviewRemark
                        ? `驳回原因：${art.reviewRemark}`
                        : art.status === 3
                          ? '正在等待超级管理员审核...'
                          : '点击前往文章管理继续编辑'}
                    </span>
                    <span>{dayjs(art.updatedAt).format('MM-DD HH:mm')}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};

export default memo(CreatorSection);
