/*
 * @Description: 超级管理员专属模块（待办治理条、待审核稿件速览、社区优质创作者榜 Top 5、系统健康实时舱与 24h 安全审计流）
 */

import { memo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Avatar, Badge, Button, Empty, Progress, Tag } from 'antd';
import {
  AuditOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  CrownOutlined,
  DatabaseOutlined,
  EyeOutlined,
  FileSearchOutlined,
  LockOutlined,
  NotificationOutlined,
  SafetyCertificateOutlined,
  StopOutlined,
  ThunderboltOutlined,
  UserOutlined,
  WifiOutlined
} from '@ant-design/icons';
import dayjs from 'dayjs';
import type {
  DashboardOverview,
  DashboardRange,
  SuperAdminDashboardData
} from '@/api/services/dashboard/types';
import styles from '../Dashboard.module.scss';

interface SuperAdminSectionProps {
  overview: DashboardOverview;
  superAdmin: SuperAdminDashboardData;
  range: DashboardRange;
}

function formatUptime(seconds: number): string {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days}天 ${hours}小时`;
  if (hours > 0) return `${hours}小时 ${mins}分`;
  return `${mins}分钟`;
}

const SuperAdminSection = ({ overview, superAdmin, range }: SuperAdminSectionProps) => {
  const navigate = useNavigate();
  const { pendingArticles, topCreators, auditSummary, systemHealth, dmSummary } = superAdmin;
  const maxCreatorViews = Math.max(...topCreators.map((c) => c.totalViews), 1);

  return (
    <>
      {/* 1. 平台治理待办胶囊带 */}
      <section className={styles.governanceStrip}>
        <div
          className={`${styles.govChip} ${overview.pendingCount > 0 ? styles.govChipAlert : ''}`}
          onClick={() => navigate('/admin/article-reviews')}
        >
          <AuditOutlined />
          <span>待审稿件</span>
          <Badge
            count={overview.pendingCount}
            showZero
            color={overview.pendingCount > 0 ? '#F59E0B' : '#94A3B8'}
          />
        </div>

        <div className={styles.govChip} onClick={() => navigate('/admin/users')}>
          <StopOutlined />
          <span>禁言用户</span>
          <strong>{overview.bannedUsers}</strong>
        </div>

        <div
          className={`${styles.govChip} ${(overview.lockedUsers ?? 0) > 0 ? styles.govChipAlert : ''}`}
          onClick={() => navigate('/admin/users')}
        >
          <LockOutlined />
          <span>锁定账号</span>
          <strong>{overview.lockedUsers ?? 0}</strong>
        </div>

        <div className={styles.govChip} onClick={() => navigate('/admin/announcements')}>
          <NotificationOutlined />
          <span>生效公告</span>
          <strong>{overview.activeAnnouncements}</strong>
        </div>

        <div className={styles.govChip} onClick={() => navigate('/admin/site-settings')}>
          <SafetyCertificateOutlined />
          <span>发文审核</span>
          <Tag
            color={systemHealth.articleReviewEnabled ? 'success' : 'default'}
            style={{ marginInlineEnd: 0 }}
          >
            {systemHealth.articleReviewEnabled ? '已开启' : '已关闭'}
          </Tag>
        </div>

        <div className={styles.govChip} onClick={() => navigate('/admin/operation-logs')}>
          <ThunderboltOutlined />
          <span>{range === '30d' ? '近 30 日私信' : '近 7 日私信'}</span>
          <strong>{dmSummary.periodMessages.toLocaleString()}</strong>
          <span className={styles.govSub}>/ 共 {dmSummary.conversationCount} 会话</span>
        </div>
      </section>

      {/* 2. 待审核稿件队列 + 社区优质创作者榜 Top 5 */}
      <section className={styles.twoColGrid}>
        <div className={styles.panelCard}>
          <div className={styles.panelHeader}>
            <span className={styles.panelTitle}>
              <FileSearchOutlined style={{ color: '#F59E0B' }} />
              <span>待审核稿件速览</span>
              {overview.pendingCount > 0 && (
                <Tag color="warning" style={{ marginInlineEnd: 0 }}>
                  {overview.pendingCount} 篇待处理
                </Tag>
              )}
            </span>
            <Button type="link" size="small" onClick={() => navigate('/admin/article-reviews')}>
              去审核中心
            </Button>
          </div>

          {pendingArticles.length === 0 ? (
            <Empty
              description="当前暂无待审核文章，社区运转顺畅"
              image={Empty.PRESENTED_IMAGE_SIMPLE}
            />
          ) : (
            <div className={styles.listStack}>
              {pendingArticles.map((art) => (
                <div
                  key={art.id}
                  className={styles.pendingRow}
                  onClick={() => navigate('/admin/article-reviews')}
                >
                  <Avatar size={32} src={art.authorAvatar || undefined} icon={<UserOutlined />} />
                  <div className={styles.pendingBody}>
                    <div className={styles.pendingTitle}>{art.title}</div>
                    <div className={styles.pendingMeta}>
                      <span>{art.authorName}</span>
                      <span>·</span>
                      <span>{art.categoryName}</span>
                      <span>·</span>
                      <span>{art.wordCount.toLocaleString()} 字</span>
                    </div>
                  </div>
                  <span className={styles.timeBadge}>
                    {dayjs(art.createdAt).format('MM-DD HH:mm')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className={styles.panelCard}>
          <div className={styles.panelHeader}>
            <span className={styles.panelTitle}>
              <CrownOutlined style={{ color: '#F59E0B' }} />
              <span>社区优质创作者榜 Top 5</span>
            </span>
            <Button type="link" size="small" onClick={() => navigate('/admin/users')}>
              用户管理
            </Button>
          </div>

          {topCreators.length === 0 ? (
            <Empty description="暂无创作者发布数据" image={Empty.PRESENTED_IMAGE_SIMPLE} />
          ) : (
            <div className={styles.listStack}>
              {topCreators.map((creator, idx) => {
                const ratio = Math.max(8, Math.round((creator.totalViews / maxCreatorViews) * 100));
                return (
                  <div key={creator.userId} className={styles.creatorRow}>
                    <span
                      className={`${styles.rankBadge} ${
                        idx === 0
                          ? styles.rankGold
                          : idx === 1
                            ? styles.rankSilver
                            : idx === 2
                              ? styles.rankBronze
                              : ''
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <Avatar size={32} src={creator.avatar || undefined} icon={<UserOutlined />} />
                    <div className={styles.creatorInfo}>
                      <div className={styles.creatorTop}>
                        <strong>{creator.username}</strong>
                        <span className={styles.creatorStats}>
                          <span>{creator.articleCount} 篇</span>
                          <span>
                            <EyeOutlined /> {creator.totalViews.toLocaleString()}
                          </span>
                          <span>{creator.followerCount} 粉</span>
                        </span>
                      </div>
                      <div className={styles.barTrack}>
                        <div className={styles.barFill} style={{ width: `${ratio}%` }} />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* 3. 系统运行健康实时舱 + 24h 安全审计流 */}
      <section className={styles.twoColGrid}>
        <div className={styles.panelCard}>
          <div className={styles.panelHeader}>
            <span className={styles.panelTitle}>
              <DatabaseOutlined style={{ color: 'var(--yolo-accent)' }} />
              <span>系统运行健康实时舱</span>
            </span>
            <span className={styles.panelHint}>
              运行时长 {formatUptime(systemHealth.uptimeSeconds)}
            </span>
          </div>

          <div className={styles.healthGrid}>
            <div className={styles.healthMetric}>
              <span className={styles.healthLabel}>
                <span
                  className={`${styles.statusDot} ${
                    systemHealth.dbStatus === 'ok' ? styles.dotOk : styles.dotErr
                  }`}
                />
                PostgreSQL 数据库
              </span>
              <strong>
                {systemHealth.dbStatus === 'ok' ? `${systemHealth.dbLatencyMs} ms` : '连接异常'}
              </strong>
            </div>

            <div className={styles.healthMetric}>
              <span className={styles.healthLabel}>
                <span
                  className={`${styles.statusDot} ${
                    systemHealth.redisStatus === 'ok' ? styles.dotOk : styles.dotErr
                  }`}
                />
                Redis 缓存
              </span>
              <strong>
                {systemHealth.redisStatus === 'ok' ? `${systemHealth.redisLatencyMs} ms` : '未连接'}
              </strong>
            </div>

            <div className={styles.healthMetric}>
              <span className={styles.healthLabel}>
                <WifiOutlined style={{ color: 'var(--yolo-accent)' }} />
                实时在线 WS
              </span>
              <strong>
                {systemHealth.onlineUsers} 人 / {systemHealth.onlineConnections} 连接
              </strong>
            </div>

            <div className={styles.healthMetric}>
              <span className={styles.healthLabel}>Node 堆内存</span>
              <strong>
                {systemHealth.memoryUsedMB} MB{' '}
                <span className={styles.govSub}>(RSS {systemHealth.memoryRssMB}M)</span>
              </strong>
            </div>
          </div>

          <div className={styles.auditSummaryBar}>
            <div className={styles.auditProgressWrap}>
              <Progress
                type="circle"
                percent={auditSummary.successRate}
                size={54}
                strokeColor="var(--yolo-accent)"
                format={(p) => <span className={styles.progressText}>{p}%</span>}
              />
              <div>
                <div className={styles.auditMainStat}>24h 接口操作成功率</div>
                <div className={styles.panelHint}>
                  共 {auditSummary.total24h} 次 · 成功 {auditSummary.success24h} · 失败{' '}
                  {auditSummary.failed24h} · 均耗时 {auditSummary.avgDurationMs} ms
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className={styles.panelCard}>
          <div className={styles.panelHeader}>
            <span className={styles.panelTitle}>
              <SafetyCertificateOutlined style={{ color: 'var(--yolo-accent)' }} />
              <span>最新操作审计动态</span>
            </span>
            <Button type="link" size="small" onClick={() => navigate('/admin/operation-logs')}>
              完整审计日志
            </Button>
          </div>

          {auditSummary.recentLogs.length === 0 ? (
            <Empty description="暂无操作审计记录" image={Empty.PRESENTED_IMAGE_SIMPLE} />
          ) : (
            <div className={styles.listStack}>
              {auditSummary.recentLogs.map((log) => (
                <div
                  key={log.id}
                  className={styles.auditRow}
                  onClick={() => navigate('/admin/operation-logs')}
                >
                  <span className={log.status === 1 ? styles.auditOkIcon : styles.auditFailIcon}>
                    {log.status === 1 ? <CheckCircleOutlined /> : <CloseCircleOutlined />}
                  </span>
                  <div className={styles.auditBody}>
                    <div className={styles.auditTop}>
                      <span>
                        <strong>{log.operatorName}</strong> · {log.description}
                      </span>
                      <span className={styles.timeBadge}>{log.durationMs}ms</span>
                    </div>
                    <div className={styles.auditMeta}>
                      <Tag style={{ marginInlineEnd: 0 }}>{log.module}</Tag>
                      <span>{dayjs(log.createdAt).format('MM-DD HH:mm:ss')}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </>
  );
};

export default memo(SuperAdminSection);
