import { useEffect, useState } from 'react';

interface ViewportMetrics {
  height: number | null;
  offsetTop: number;
  keyboardOpen: boolean;
}

/**
 * Tracks window.visualViewport so mobile browsers (Android Chrome/Edge,
 * Samsung Internet, iOS Safari) resize the game stage above the native keyboard.
 */
export function useVisualViewport(): ViewportMetrics {
  const [metrics, setMetrics] = useState<ViewportMetrics>({
    height: null,
    offsetTop: 0,
    keyboardOpen: false,
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const vv = window.visualViewport;
    if (!vv) return;

    const update = () => {
      const layoutH = window.innerHeight;
      const visibleH = Math.round(vv.height);
      const offsetTop = Math.max(0, Math.round(vv.offsetTop));
      // Consider the soft keyboard open when visual viewport shrinks meaningfully
      const keyboardOpen = layoutH - visibleH > 120;
      setMetrics((prev) => {
        if (
          prev.height === visibleH &&
          prev.offsetTop === offsetTop &&
          prev.keyboardOpen === keyboardOpen
        ) {
          return prev;
        }
        return { height: visibleH, offsetTop, keyboardOpen };
      });
    };

    update();
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    window.addEventListener('orientationchange', update);
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);

  return metrics;
}
