import { useLayoutEffect } from 'react';

const REVEAL_SELECTOR = [
  '.kpi-card',
  '.chart-card',
  '.table-card',
  '.story-card',
  '.dq-card',
  '.method-card',
  '.section-head',
].join(', ');

const REVEAL_CLEANUP_MS = 1000;

export function useScrollReveal(enabled: boolean): void {
  useLayoutEffect(() => {
    if (!enabled) return;
    if (typeof window === 'undefined') return;
    if (typeof IntersectionObserver === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const root = document.getElementById('main-content');
    if (!root) return;

    const elements = Array.from(root.querySelectorAll<HTMLElement>(REVEAL_SELECTOR));
    if (elements.length === 0) return;

    const timers = new Set<number>();

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const el = entry.target as HTMLElement;
          observer.unobserve(el);
          el.classList.add('is-revealed');

          const timer = window.setTimeout(() => {
            el.classList.remove('reveal', 'is-revealed');
            el.style.removeProperty('--reveal-delay');
            timers.delete(timer);
          }, REVEAL_CLEANUP_MS);
          timers.add(timer);
        }
      },
      { rootMargin: '0px 0px -6% 0px', threshold: 0.06 },
    );

    for (const el of elements) {
      const parent = el.parentElement;
      let order = 0;
      if (parent) {
        const siblings = Array.from(parent.children).filter(
          (child): child is HTMLElement =>
            child instanceof HTMLElement && child.matches(REVEAL_SELECTOR),
        );
        order = Math.max(0, siblings.indexOf(el));
      }
      el.classList.add('reveal');
      el.style.setProperty('--reveal-delay', `${Math.min(order, 4) * 65}ms`);
      observer.observe(el);
    }

    return () => {
      observer.disconnect();
      for (const timer of timers) window.clearTimeout(timer);
      for (const el of elements) {
        el.classList.remove('reveal', 'is-revealed');
        el.style.removeProperty('--reveal-delay');
      }
    };
  }, [enabled]);
}
