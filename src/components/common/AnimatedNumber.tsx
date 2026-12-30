import { useLayoutEffect, useRef, useState } from 'react';

interface AnimatedNumberProps {
  value: number;
  format: (value: number) => string;
  durationMs?: number;
  className?: string;
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export function AnimatedNumber({
  value,
  format,
  durationMs = 1100,
  className,
}: AnimatedNumberProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const formatRef = useRef(format);
  formatRef.current = format;

  const [display, setDisplay] = useState(() => format(value));

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (prefersReducedMotion() || value === 0 || !Number.isFinite(value)) {
      setDisplay(formatRef.current(value));
      return;
    }

    let rafId = 0;
    let observer: IntersectionObserver | null = null;
    let started = false;

    const start = () => {
      started = true;
      const startTime = performance.now();

      const tick = (now: number) => {
        const t = Math.min(1, Math.max(0, (now - startTime) / durationMs));
        const eased = 1 - Math.pow(1 - t, 3);
        if (t >= 1) {
          setDisplay(formatRef.current(value));
          return;
        }
        setDisplay(formatRef.current(value * eased));
        rafId = window.requestAnimationFrame(tick);
      };

      setDisplay(formatRef.current(0));
      rafId = window.requestAnimationFrame(tick);
    };

    const rect = el.getBoundingClientRect();
    const inView = rect.top < window.innerHeight && rect.bottom > 0;

    if (inView || typeof IntersectionObserver === 'undefined') {
      start();
    } else {
      observer = new IntersectionObserver(
        (entries) => {
          if (!started && entries.some((entry) => entry.isIntersecting)) {
            observer?.disconnect();
            observer = null;
            start();
          }
        },
        { threshold: 0.25 },
      );
      observer.observe(el);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      observer?.disconnect();
    };
  }, [value, durationMs]);

  return (
    <span ref={ref} className={`animated-number${className ? ` ${className}` : ''}`}>
      <span aria-hidden="true">{display}</span>
      <span className="sr-only">{format(value)}</span>
    </span>
  );
}
