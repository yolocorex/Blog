/*
 * @Description: 带骨架屏与错误降级的智能图片组件（支持 src 变更重置、浏览器缓存直显与加载失败兜底）
 */

import { useEffect, useRef, useState } from 'react';
import { Skeleton } from 'antd';
import styles from './index.module.scss';

interface SmartImageProps {
  src: string;
  shape: 'square' | 'circle';
  width: string;
  height?: string;
  alt?: string;
}

export default function ImageWithSkeleton({
  src,
  shape,
  width,
  height = 'auto',
  alt = ''
}: SmartImageProps) {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [status, setStatus] = useState<'loading' | 'loaded' | 'error'>('loading');

  // src 变更时重置状态；若命中浏览器内存缓存则直接显示，避免永久停留在骨架屏
  useEffect(() => {
    if (!src) {
      setStatus('error');
      return;
    }

    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      setStatus('loaded');
    } else {
      setStatus('loading');
    }
  }, [src]);

  return (
    <div
      className={`${styles['image-wrapper']} app-image`}
      style={{ width, height, borderRadius: shape === 'circle' ? '50%' : 0 }}
    >
      {status === 'loading' && <Skeleton.Image active className={styles.skeleton} />}

      {status === 'error' ? (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '12px',
            color: '#999',
            backgroundColor: 'rgba(0, 0, 0, 0.04)'
          }}
        >
          加载失败
        </div>
      ) : (
        <img
          ref={imgRef}
          src={src}
          alt={alt}
          onLoad={() => setStatus('loaded')}
          onError={() => setStatus('error')}
          style={{
            position: 'absolute',
            opacity: status === 'loaded' ? 1 : 0,
            transition: 'opacity .3s',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover'
          }}
          loading="lazy"
        />
      )}
    </div>
  );
}
