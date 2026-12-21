/*
 * @Description: 「弗弥社区」纯矢量品牌徽标组件（随当前主题色动态联动，浅/暗双主题高清锐利）
 */

import { memo, useId } from 'react';

interface BrandLogoProps {
  size?: number;
  className?: string;
}

const BrandLogo = ({ size = 32, className }: BrandLogoProps) => {
  const gradId = useId();
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      style={{ flexShrink: 0, display: 'block' }}
    >
      <defs>
        <linearGradient id={gradId} x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--yolo-accent, #0f766e)" />
          <stop offset="100%" stopColor="var(--yolo-accent-hover, #14b8a6)" />
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="56" height="56" rx="16" fill={`url(#${gradId})`} />
      <rect
        x="5"
        y="5"
        width="54"
        height="54"
        rx="15"
        stroke="rgba(255,255,255,0.24)"
        strokeWidth="2"
      />
      <path
        d="M21 18.5C21 17.6716 21.6716 17 22.5 17H43.5C44.3284 17 45 17.6716 45 18.5V21.5C45 22.3284 44.3284 23 43.5 23H28V30.5H39.5C40.3284 30.5 41 31.1716 41 32V35C41 35.8284 40.3284 36.5 39.5 36.5H28V45.5C28 46.3284 27.3284 47 26.5 47H22.5C21.6716 47 21 46.3284 21 45.5V18.5Z"
        fill="#ffffff"
      />
      <circle cx="43.5" cy="43.5" r="4.5" fill="#fbbf24" />
    </svg>
  );
};

export default memo(BrandLogo);
