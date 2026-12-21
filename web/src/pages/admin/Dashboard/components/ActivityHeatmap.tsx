/*
 * @Description: GitHub 风格近 12 周（84 天）内容发布活跃热力矩阵（纯 CSS Grid + Antd Tooltip，自动跟随主题主色与明暗模式）
 */

import { memo, useMemo } from 'react';
import { Tooltip } from 'antd';
import { FireOutlined } from '@ant-design/icons';
import type { HeatmapCell } from '@/api/services/dashboard/types';
import styles from '../Dashboard.module.scss';

interface ActivityHeatmapProps {
  cells: HeatmapCell[];
  title: string;
}

const ActivityHeatmap = ({ cells, title }: ActivityHeatmapProps) => {
  const { totalCount, activeDays, maxCount, weeks } = useMemo(() => {
    let total = 0;
    let active = 0;
    let max = 0;
    for (const c of cells) {
      total += c.count;
      if (c.count > 0) active += 1;
      if (c.count > max) max = c.count;
    }
    const grouped: HeatmapCell[][] = [];
    for (let i = 0; i < cells.length; i += 7) {
      grouped.push(cells.slice(i, i + 7));
    }
    return { totalCount: total, activeDays: active, maxCount: max, weeks: grouped };
  }, [cells]);

  const getLevelClass = (count: number) => {
    if (count <= 0) return styles.heatLv0;
    if (maxCount <= 1) return styles.heatLv3;
    const ratio = count / maxCount;
    if (ratio <= 0.25) return styles.heatLv1;
    if (ratio <= 0.55) return styles.heatLv2;
    if (ratio <= 0.8) return styles.heatLv3;
    return styles.heatLv4;
  };

  return (
    <div className={styles.panelCard}>
      <div className={styles.panelHeader}>
        <span className={styles.panelTitle}>
          <FireOutlined style={{ color: 'var(--yolo-accent)' }} />
          <span>{title}</span>
        </span>
        <span className={styles.panelHint}>
          近 12 周共 <strong>{totalCount}</strong> 篇 · 活跃 <strong>{activeDays}</strong> 天
        </span>
      </div>

      <div className={styles.heatmapWrap}>
        <div className={styles.heatmapGrid} role="grid" aria-label={title}>
          {weeks.map((week, wIdx) => (
            <div key={week[0]?.date || wIdx} className={styles.heatmapCol}>
              {week.map((cell) => (
                <Tooltip
                  key={cell.date}
                  title={`${cell.date} · 发布 ${cell.count} 篇文章`}
                  placement="top"
                >
                  <span
                    className={`${styles.heatCell} ${getLevelClass(cell.count)}`}
                    aria-label={`${cell.date} 发布 ${cell.count} 篇`}
                  />
                </Tooltip>
              ))}
            </div>
          ))}
        </div>

        <div className={styles.heatmapFooter}>
          <span>{cells[0]?.date || ''}</span>
          <div className={styles.heatmapLegend}>
            <span>少</span>
            <span className={`${styles.heatCell} ${styles.heatLv0}`} />
            <span className={`${styles.heatCell} ${styles.heatLv1}`} />
            <span className={`${styles.heatCell} ${styles.heatLv2}`} />
            <span className={`${styles.heatCell} ${styles.heatLv3}`} />
            <span className={`${styles.heatCell} ${styles.heatLv4}`} />
            <span>多</span>
          </div>
          <span>{cells[cells.length - 1]?.date || ''}</span>
        </div>
      </div>
    </div>
  );
};

export default memo(ActivityHeatmap);
