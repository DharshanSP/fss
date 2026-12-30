import { useEffect, useRef } from 'react';
import './InteractiveBackdrop.css';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  baseRadius: number;
  currentRadius: number;
  baseAlpha: number;
  currentAlpha: number;
  offsetX: number;
  offsetY: number;
  isTealOrb: boolean;
  phase: number;
}

const INTERACTION_RADIUS = 160;
const LINK_DISTANCE = 178;
const MAX_LINKS_PER_NODE = 5;
const WRAP_MARGIN = 28;

function lerp(start: number, end: number, factor: number): number {
  return start + (end - start) * factor;
}

function createParticles(width: number, height: number): Particle[] {
  const area = width * height;
  const count = Math.max(30, Math.min(76, Math.round(area / 19000)));
  const particles: Particle[] = [];

  for (let i = 0; i < count; i += 1) {
    const isTealOrb = i % 5 === 0;
    const baseRadius = isTealOrb
      ? 5.5 + (i % 4) * 1.6
      : 1.6 + (i % 3) * 0.55;
    const baseAlpha = isTealOrb
      ? 0.24 + (i % 3) * 0.04
      : 0.34 + (i % 4) * 0.05;

    const angle = (i * 2.39996) % (Math.PI * 2);
    const speed = isTealOrb ? 0.14 : 0.22 + (i % 5) * 0.03;

    particles.push({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      baseRadius,
      currentRadius: baseRadius,
      baseAlpha,
      currentAlpha: baseAlpha,
      offsetX: 0,
      offsetY: 0,
      isTealOrb,
      phase: (i * 0.73) % (Math.PI * 2),
    });
  }

  return particles;
}

export function InteractiveBackdrop() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cursorRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const cursorEl = cursorRef.current;

    const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let prefersReducedMotion = reducedMotionQuery.matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let particles = createParticles(width, height);

    const mouse = {
      x: -9999,
      y: -9999,
      active: false,
      parallaxX: 0,
      parallaxY: 0,
    };

    let cursorX = -9999;
    let cursorY = -9999;
    let hasCursorPosition = false;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      particles = createParticles(width, height);
    };

    resize();

    const handleMouseMove = (event: MouseEvent) => {
      mouse.x = event.clientX;
      mouse.y = event.clientY;
      mouse.active = true;
      if (!hasCursorPosition) {
        cursorX = event.clientX;
        cursorY = event.clientY;
        hasCursorPosition = true;
      }
    };

    const handleMouseLeave = () => {
      mouse.active = false;
    };

    let rafId = 0;
    let lastTime = performance.now();

    const renderFrame = (now: number, animate: boolean) => {
      const dtMs = Math.min(now - lastTime, 48);
      lastTime = now;
      const dtScale = animate ? dtMs / 16.667 : 0;
      const lerpFactor = Math.min(0.18, 0.085 * Math.max(dtScale, 1));

      ctx.clearRect(0, 0, width, height);

      if (cursorEl) {
        if (animate && mouse.active) {
          const cursorLerp = Math.min(0.24, 0.12 * Math.max(dtScale, 1));
          cursorX = lerp(cursorX, mouse.x, cursorLerp);
          cursorY = lerp(cursorY, mouse.y, cursorLerp);
          cursorEl.style.opacity = '1';
          cursorEl.style.transform = `translate3d(${(cursorX - 280).toFixed(1)}px, ${(
            cursorY - 280
          ).toFixed(1)}px, 0)`;
        } else {
          cursorEl.style.opacity = '0';
        }
      }

      const targetParallaxX = mouse.active
        ? ((mouse.x / Math.max(width, 1)) - 0.5) * -10
        : 0;
      const targetParallaxY = mouse.active
        ? ((mouse.y / Math.max(height, 1)) - 0.5) * -10
        : 0;

      if (animate) {
        mouse.parallaxX = lerp(mouse.parallaxX, targetParallaxX, 0.05);
        mouse.parallaxY = lerp(mouse.parallaxY, targetParallaxY, 0.05);
      }

      // 1. Update positions & mouse-over lerp transitions
      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i];

        if (animate) {
          p.x += p.vx * dtScale;
          p.y += p.vy * dtScale;

          if (p.x < -WRAP_MARGIN) p.x = width + WRAP_MARGIN;
          else if (p.x > width + WRAP_MARGIN) p.x = -WRAP_MARGIN;

          if (p.y < -WRAP_MARGIN) p.y = height + WRAP_MARGIN;
          else if (p.y > height + WRAP_MARGIN) p.y = -WRAP_MARGIN;
        }

        let targetScale = 1;
        let targetAlpha = p.baseAlpha;
        let targetOffsetX = p.isTealOrb ? mouse.parallaxX * 0.9 : mouse.parallaxX * 0.45;
        let targetOffsetY = p.isTealOrb ? mouse.parallaxY * 0.9 : mouse.parallaxY * 0.45;

        if (animate && mouse.active) {
          const dx = p.x - mouse.x;
          const dy = p.y - mouse.y;
          const dist = Math.hypot(dx, dy);

          if (dist < INTERACTION_RADIUS) {
            const rawT = 1 - dist / INTERACTION_RADIUS;
            // Smoothstep easing for organic radius falloff
            const easedT = rawT * rawT * (3 - 2 * rawT);

            targetScale = 1 + easedT * (p.isTealOrb ? 1.15 : 1.45);
            targetAlpha = Math.min(0.75, p.baseAlpha + easedT * (p.isTealOrb ? 0.16 : 0.28));

            const safeDist = Math.max(dist, 1);
            const pushStrength = easedT * (p.isTealOrb ? 16 : 11);
            targetOffsetX += (dx / safeDist) * pushStrength;
            targetOffsetY += (dy / safeDist) * pushStrength;
          }
        }

        p.currentRadius = lerp(p.currentRadius, p.baseRadius * targetScale, lerpFactor);
        p.currentAlpha = lerp(p.currentAlpha, targetAlpha, lerpFactor);
        p.offsetX = lerp(p.offsetX, targetOffsetX, lerpFactor);
        p.offsetY = lerp(p.offsetY, targetOffsetY, lerpFactor);
      }

      // 2. Draw denser triangular cluster connections between nearby particles
      ctx.lineWidth = 0.85;
      for (let i = 0; i < particles.length; i += 1) {
        const a = particles[i];

        let links = 0;
        const ax = a.x + a.offsetX;
        const ay = a.y + a.offsetY;

        for (let j = i + 1; j < particles.length; j += 1) {
          if (links >= MAX_LINKS_PER_NODE) break;
          const b = particles[j];

          const bx = b.x + b.offsetX;
          const by = b.y + b.offsetY;
          const dx = bx - ax;
          const dy = by - ay;
          const dist = Math.hypot(dx, dy);

          if (dist < LINK_DISTANCE) {
            const proximity = 1 - dist / LINK_DISTANCE;
            const hovered =
              a.currentAlpha > a.baseAlpha + 0.04 || b.currentAlpha > b.baseAlpha + 0.04;
            const strokeAlpha = proximity * 0.22 + (hovered ? 0.12 : 0);

            ctx.strokeStyle = hovered
              ? `rgba(14, 130, 175, ${strokeAlpha.toFixed(3)})`
              : `rgba(56, 94, 168, ${strokeAlpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.moveTo(ax, ay);
            ctx.lineTo(bx, by);
            ctx.stroke();
            links += 1;
          }
        }
      }

      // 3. Draw glowing particles (soft translucent cyan/teal orbs + glowing slate-blue vertices)
      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i];
        const px = p.x + p.offsetX;
        const py = p.y + p.offsetY;

        if (p.isTealOrb) {
          const glowRadius = p.currentRadius * 2.35;
          const gradient = ctx.createRadialGradient(px, py, 0, px, py, glowRadius);
          gradient.addColorStop(0, `rgba(20, 184, 166, ${(p.currentAlpha * 1.15).toFixed(3)})`);
          gradient.addColorStop(0.45, `rgba(56, 189, 248, ${(p.currentAlpha * 0.62).toFixed(3)})`);
          gradient.addColorStop(1, 'rgba(56, 189, 248, 0)');

          ctx.fillStyle = gradient;
          ctx.beginPath();
          ctx.arc(px, py, glowRadius, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Soft ambient + hover glow aura around every vertex
          const haloRadius = p.currentRadius * (p.currentRadius > p.baseRadius * 1.2 ? 3.2 : 2.4);
          const halo = ctx.createRadialGradient(px, py, 0, px, py, haloRadius);
          halo.addColorStop(0, `rgba(49, 87, 200, ${(p.currentAlpha * 0.42).toFixed(3)})`);
          halo.addColorStop(0.55, `rgba(56, 189, 248, ${(p.currentAlpha * 0.18).toFixed(3)})`);
          halo.addColorStop(1, 'rgba(56, 189, 248, 0)');

          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(px, py, haloRadius, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = `rgba(49, 87, 200, ${Math.min(0.88, p.currentAlpha * 1.2).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(px, py, p.currentRadius, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };

    const tick = (now: number) => {
      if (!document.hidden && !prefersReducedMotion) {
        renderFrame(now, true);
      }
      if (!prefersReducedMotion) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const handleMotionChange = () => {
      prefersReducedMotion = reducedMotionQuery.matches;
      window.cancelAnimationFrame(rafId);
      if (prefersReducedMotion) {
        renderFrame(performance.now(), false);
      } else {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    document.addEventListener('mouseleave', handleMouseLeave);
    reducedMotionQuery.addEventListener('change', handleMotionChange);

    if (prefersReducedMotion) {
      renderFrame(performance.now(), false);
    } else {
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseleave', handleMouseLeave);
      reducedMotionQuery.removeEventListener('change', handleMotionChange);
    };
  }, []);

  return (
    <div className="interactive-backdrop" aria-hidden="true">
      <div className="interactive-backdrop__base" />
      <div className="interactive-backdrop__dots" />
      <div ref={cursorRef} className="interactive-backdrop__cursor" />
      <canvas ref={canvasRef} className="interactive-backdrop__canvas" />
    </div>
  );
}
