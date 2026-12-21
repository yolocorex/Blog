/*
 * @Description: 带纯 SVG 迷你 Sparkline 趋势折线与环比涨跌胶囊的新一代 KPI 卡片
 */

import { memo, useId, type ReactNode } from 'react';
import { ArrowDownOutlined, ArrowUpOutlined, MinusOutlined } from '@ant-design/icons';
import styles from '../Dashboard.module.scss';

export interface KpiSparkCardProps {
  label: string;
  value: number | string;
  sub: string;
  icon: ReactNode;
  accentColor: string;
  sparkData?: number[];
  growthPct?: number | null;
  highlight?: boolean;
  onClick?: () => void;
}

const KpiSparkCard = ({
  label,
  value,
  sub,
  icon,
  accentColor,
  sparkData = [],
  growthPct = null,
  highlight = false,
  onClick
}: KpiSparkCardProps) => {
  const gradId = useId();

  // 生成平滑 SVG 折线与渐变填充路径
  const buildSparkPaths = () => {
    if (sparkData.length < 2) return null;
    const width = 92;
    const height = 30;
    const padY = 4;
    const maxVal = Math.max(...sparkData, 1);
    const minVal = Math.min(...sparkData, 0);
    const span = Math.max(maxVal - minVal, 1);
    const stepX = width / (sparkData.length - 1);

    const points = sparkData.map((v, idx) => {
      const x = Number((idx * stepX).toFixed(1));
      const y = Number((height - padY - ((v - minVal) / span) * (height - padY * 2)).toFixed(1));
      return { x, y };
    });

    const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ');
    const areaPath = `${linePath} L${width},${height} L0,${height} Z`;
    const last = points[points.length - 1];
    return { linePath, areaPath, last, width, height };
  };

  const spark = buildSparkPaths();
  const hasGrowth = typeof growthPct === 'number' && !Number.isNaN(growthPct);
  const growthState = !hasGrowth
    ? 'neutral'
    : growthPct > 0
      ? 'up'
      : growthPct < 0
        ? 'down'
        : 'flat';

  return (
    <div
      className={`${styles.kpiCard} ${onClick ? styles.kpiClickable : ''} ${
        highlight ? styles.kpiHighlight : ''
      }`}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
    >
      <div className={styles.kpiTopRow}>
        <div className={styles.kpiIconBox} style={{ color: accentColor }}>
          {icon}
        </div>
        {hasGrowth && (
          <span
            className={`${styles.deltaPill} ${
              growthState === 'up'
                ? styles.deltaUp
                : growthState === 'down'
                  ? styles.deltaDown
                  : styles.deltaFlat
            }`}
          >
            {growthState === 'up' && <ArrowUpOutlined />}
            {growthState === 'down' && <ArrowDownOutlined />}
            {growthState === 'flat' && <MinusOutlined />}
            <span>
              {growthPct > 0 ? '+' : ''}
              {growthPct}%
            </span>
          </span>
        )}
      </div>

      <div className={styles.kpiBodyRow}>
        <div className={styles.kpiMeta}>
          <span className={styles.kpiLabel}>{label}</span>
          <span className={styles.kpiValue}>
            {typeof value === 'number' ? value.toLocaleString() : value}
          </span>
          <span className={styles.kpiSub}>{sub}</span>
        </div>

        {spark && (
          <svg
            className={styles.sparkSvg}
            viewBox={`0 0 ${spark.width} ${spark.height}`}
            aria-hidden="true"
          >
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={accentColor} stopOpacity="0.32" />
                <stop offset="100%" stopColor={accentColor} stopOpacity="0.02" />
              </linearGradient>
            </defs>
            <path d={spark.areaPath} fill={`url(#${gradId})`} />
            <path
              d={spark.linePath}
              fill="none"
              stroke={accentColor}
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {spark.last && (
              <circle cx={spark.last.x} cy={spark.last.y} r="2.5" fill={accentColor} />
            )}
          </svg>
        )}
      </div>
    </div>
  );
};

export default memo(KpiSparkCard);
