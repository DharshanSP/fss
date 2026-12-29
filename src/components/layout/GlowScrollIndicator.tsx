import { useCallback, useEffect, useRef, useState } from 'react';
import './GlowScrollIndicator.css';

interface ScrollMetrics {
  progress: number;
  thumbRatio: number;
  isScrollable: boolean;
}

function readScrollMetrics(): ScrollMetrics {
  const doc = document.documentElement;
  const scrollHeight = doc.scrollHeight;
  const clientHeight = window.innerHeight;
  const maxScroll = Math.max(0, scrollHeight - clientHeight);

  if (maxScroll <= 4) {
    return { progress: 0, thumbRatio: 1, isScrollable: false };
  }

  const progress = Math.min(1, Math.max(0, window.scrollY / maxScroll));
  const thumbRatio = Math.min(0.45, Math.max(0.1, clientHeight / scrollHeight));
  return { progress, thumbRatio, isScrollable: true };
}

export function GlowScrollIndicator() {
  const [metrics, setMetrics] = useState<ScrollMetrics>(() =>
    typeof window !== 'undefined'
      ? readScrollMetrics()
      : { progress: 0, thumbRatio: 0.2, isScrollable: false },
  );
  const [isScrolling, setIsScrolling] = useState(false);
  const trackRef = useRef<HTMLDivElement>(null);
  const scrollTimerRef = useRef<number | null>(null);
  const draggingRef = useRef(false);

  const updateMetrics = useCallback(() => {
    setMetrics(readScrollMetrics());
  }, []);

  useEffect(() => {
    let rafId = 0;

    const onScroll = () => {
      setIsScrolling(true);
      if (scrollTimerRef.current !== null) {
        window.clearTimeout(scrollTimerRef.current);
      }
      scrollTimerRef.current = window.setTimeout(() => {
        setIsScrolling(false);
      }, 240);

      if (rafId === 0) {
        rafId = window.requestAnimationFrame(() => {
          rafId = 0;
          updateMetrics();
        });
      }
    };

    const onResize = () => {
      updateMetrics();
    };

    // Recompute if document height changes (e.g., expanding timeline/anomaly cards)
    const resizeObserver = new ResizeObserver(() => {
      updateMetrics();
    });
    resizeObserver.observe(document.body);

    updateMetrics();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });

    return () => {
      window.cancelAnimationFrame(rafId);
      if (scrollTimerRef.current !== null) {
        window.clearTimeout(scrollTimerRef.current);
      }
      resizeObserver.disconnect();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
    };
  }, [updateMetrics]);

  const scrollToTrackClientY = useCallback((clientY: number) => {
    const track = trackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientY - rect.top) / Math.max(rect.height, 1)));
    const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    window.scrollTo({ top: ratio * maxScroll, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const onPointerMove = (event: PointerEvent) => {
      if (!draggingRef.current) return;
      scrollToTrackClientY(event.clientY);
    };

    const onPointerUp = () => {
      draggingRef.current = false;
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [scrollToTrackClientY]);

  if (!metrics.isScrollable) {
    return null;
  }

  const thumbHeightPct = metrics.thumbRatio * 100;
  const thumbTopPct = metrics.progress * (100 - thumbHeightPct);

  return (
    <div
      ref={trackRef}
      className={`glow-scroll-track ${isScrolling ? 'is-scrolling' : ''}`}
      aria-hidden="true"
      onPointerDown={(event) => {
        draggingRef.current = true;
        scrollToTrackClientY(event.clientY);
      }}
    >
      <div className="glow-scroll-rail" />
      <div
        className="glow-scroll-thumb"
        style={{
          height: `${thumbHeightPct.toFixed(2)}%`,
          top: `${thumbTopPct.toFixed(2)}%`,
        }}
      />
    </div>
  );
}
