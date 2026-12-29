import { useCallback, useEffect, useRef, useState } from 'react';
import './GlowScrollIndicator.css';

interface ScrollMetrics {
  progress: number;
  isScrollable: boolean;
}

function readScrollMetrics(): ScrollMetrics {
  const doc = document.documentElement;
  const maxScroll = Math.max(0, doc.scrollHeight - window.innerHeight);

  if (maxScroll <= 4) {
    return { progress: 0, isScrollable: false };
  }

  const progress = Math.min(1, Math.max(0, window.scrollY / maxScroll));
  return { progress, isScrollable: true };
}

export function GlowScrollIndicator() {
  const [metrics, setMetrics] = useState<ScrollMetrics>(() =>
    typeof window !== 'undefined'
      ? readScrollMetrics()
      : { progress: 0, isScrollable: false },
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
      }, 260);

      if (rafId === 0) {
        rafId = window.requestAnimationFrame(() => {
          rafId = 0;
          updateMetrics();
        });
      }
    };

    const onResize = () => updateMetrics();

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

  // Stacked fill grows from top (min 6% pill) to 100% at the bottom of the page
  const fillPct = Math.max(6, metrics.progress * 100);
  const isComplete = metrics.progress >= 0.985;

  return (
    <div
      ref={trackRef}
      className={`glow-scroll-track ${isScrolling ? 'is-scrolling' : ''} ${
        isComplete ? 'is-complete' : ''
      }`}
      aria-hidden="true"
      onPointerDown={(event) => {
        draggingRef.current = true;
        scrollToTrackClientY(event.clientY);
      }}
    >
      <div className="glow-scroll-rail" />
      <div
        className="glow-scroll-fill"
        style={{ height: `${fillPct.toFixed(2)}%` }}
      >
        <span className="glow-scroll-tip" />
      </div>
    </div>
  );
}
