import { useEffect, useState, useRef } from 'react';
import { useLocation } from 'react-router-dom';

export interface HeaderScrollOptions {
  /** 顶部保护区：滚动距离 <= topPinOffset 时始终显示 Header（默认 80px） */
  topPinOffset?: number;
  /** 开始允许自动收起 Header 的滚动阈值（默认 120px） */
  hideThreshold?: number;
  /** 向下滚动累计超过该防抖位移才收起 Header（默认 16px） */
  downDelta?: number;
  /** 向上滚动累计超过该防抖位移即立即呼出 Header（默认 10px） */
  upDelta?: number;
}

/**
 * 企业级 Headroom 双向智能滚动监听 Hook：
 * - 页面顶部保护区内始终固定展示 Header
 * - 向下滚动超过阈值自动收起 Header，释放阅读视口
 * - 任意阅读位置只要向上轻滑立即呼出 Header，无需回到顶部
 * - 兼容 Safari / iOS 顶部与底部弹性回弹（overscroll），防误判闪烁
 * - 路由切换时自动复位 Header 为可见状态
 */
export function useHeaderScroll(options?: number | HeaderScrollOptions) {
  const resolved: Required<HeaderScrollOptions> =
    typeof options === 'number'
      ? {
          topPinOffset: 80,
          hideThreshold: options,
          downDelta: 16,
          upDelta: 10
        }
      : {
          topPinOffset: options?.topPinOffset ?? 80,
          hideThreshold: options?.hideThreshold ?? 120,
          downDelta: options?.downDelta ?? 16,
          upDelta: options?.upDelta ?? 10
        };

  const { topPinOffset, hideThreshold, downDelta, upDelta } = resolved;
  const location = useLocation();

  const [hidden, setHidden] = useState(false);
  const ticking = useRef(false);
  const lastHidden = useRef(false);
  const lastScrollY = useRef(0);
  const accumulatedDelta = useRef(0);

  // 路由切换时重置 Header 状态，避免上一页隐藏状态残留
  useEffect(() => {
    lastScrollY.current = window.scrollY;
    accumulatedDelta.current = 0;
    if (lastHidden.current) {
      lastHidden.current = false;
      setHidden(false);
    }
  }, [location.pathname]);

  useEffect(() => {
    lastScrollY.current = window.scrollY;
    accumulatedDelta.current = 0;

    const updateHidden = (nextHidden: boolean) => {
      if (nextHidden !== lastHidden.current) {
        lastHidden.current = nextHidden;
        setHidden(nextHidden);
      }
    };

    const handleScroll = () => {
      if (ticking.current) return;
      ticking.current = true;

      window.requestAnimationFrame(() => {
        const rawY = window.scrollY;
        const maxScrollY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);

        // Safari / 触控板弹性回弹边界保护：超出 [0, maxScrollY] 时忽略方向抖动
        if (rawY < 0 || rawY > maxScrollY + 2) {
          ticking.current = false;
          return;
        }

        const currentY = Math.max(0, Math.min(rawY, maxScrollY));
        const delta = currentY - lastScrollY.current;
        lastScrollY.current = currentY;

        if (currentY <= topPinOffset) {
          accumulatedDelta.current = 0;
          updateHidden(false);
          ticking.current = false;
          return;
        }

        // 同向累加位移，反向立即清零，避免细微触控抖动导致闪烁
        if (
          (delta > 0 && accumulatedDelta.current < 0) ||
          (delta < 0 && accumulatedDelta.current > 0)
        ) {
          accumulatedDelta.current = delta;
        } else {
          accumulatedDelta.current += delta;
        }

        if (accumulatedDelta.current >= downDelta && currentY > hideThreshold) {
          accumulatedDelta.current = 0;
          updateHidden(true);
        } else if (accumulatedDelta.current <= -upDelta) {
          accumulatedDelta.current = 0;
          updateHidden(false);
        }

        ticking.current = false;
      });
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
    };
  }, [topPinOffset, hideThreshold, downDelta, upDelta]);

  return hidden;
}
