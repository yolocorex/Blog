/*
 * @Description: 酷炫版智能隐现「返回顶部」组件（48px 发光渐变进度环 + 常态实时阅读百分比 + 悬停跃动向上箭头双态切换）
 */

import { memo, useEffect, useId, useRef, useState } from 'react';
import { Tooltip } from 'antd';
import { ArrowUpOutlined } from '@ant-design/icons';
import styles from './index.module.scss';

const SHOW_THRESHOLD = 360;
const RING_RADIUS = 22;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

interface BackToTopProps {
  /** 是否内嵌于文章详情悬浮轨道末尾（避免与右下角操作栏重叠） */
  embedded?: boolean;
}

const BackToTop = ({ embedded = false }: BackToTopProps) => {
  const gradientId = useId();
  const [visible, setVisible] = useState(false);
  const [progress, setProgress] = useState(0);
  const tickingRef = useRef(false);

  useEffect(() => {
    const updateScrollState = () => {
      const scrollY = window.scrollY;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const ratio = docHeight > 0 ? Math.min(1, Math.max(0, scrollY / docHeight)) : 0;
      setVisible(scrollY > SHOW_THRESHOLD);
      setProgress(ratio);
      tickingRef.current = false;
    };

    const handleScroll = () => {
      if (tickingRef.current) return;
      tickingRef.current = true;
      window.requestAnimationFrame(updateScrollState);
    };

    updateScrollState();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
    };
  }, []);

  const strokeDashoffset = RING_CIRCUMFERENCE * (1 - progress);
  const percent = Math.round(progress * 100);

  const buttonNode = (
    <Tooltip title={`返回顶部 · 已阅读 ${percent}%`} placement="left">
      <button
        type="button"
        className={`${styles.backToTopBtn}${!embedded ? ` ${styles.backToTopFixed}` : ''}${visible ? ` ${styles.backToTopVisible}` : ''}`}
        aria-label={`返回顶部（已阅读 ${percent}%）`}
        tabIndex={visible ? 0 : -1}
        onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      >
        <svg className={styles.progressRing} viewBox="0 0 48 48" aria-hidden="true">
          <defs>
            <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="var(--yolo-accent)" />
              <stop offset="100%" stopColor="var(--yolo-accent-hover, var(--yolo-accent))" />
            </linearGradient>
          </defs>
          <circle className={styles.progressTrack} cx="24" cy="24" r={RING_RADIUS} />
          <circle
            className={styles.progressFill}
            cx="24"
            cy="24"
            r={RING_RADIUS}
            stroke={`url(#${gradientId})`}
            strokeDasharray={RING_CIRCUMFERENCE}
            strokeDashoffset={strokeDashoffset}
          />
        </svg>

        <span className={styles.centerStage}>
          <span className={styles.percentText}>{percent}%</span>
          <span className={styles.arrowWrap}>
            <ArrowUpOutlined className={styles.arrowIcon} />
          </span>
        </span>
      </button>
    </Tooltip>
  );

  if (embedded) {
    return (
      <div
        className={`${styles.backToTopEmbeddedWrap}${visible ? ` ${styles.backToTopEmbeddedVisible}` : ''}`}
        aria-hidden={!visible}
      >
        {buttonNode}
      </div>
    );
  }

  return buttonNode;
};

export default memo(BackToTop);
