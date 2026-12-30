/**
 * [INPUT]: 依赖 react 与 @/lib/types 的 WeatherType
 * [OUTPUT]: 导出 WeatherOverlay，以 2D Canvas 粒子动画覆盖渲染雨/雪天气氛围层
 * [POS]: components 的氛围粒子覆盖层，由 StudioWorkspace 叠放在 MapCanvas 之上且不拦截交互
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useEffect, useRef } from 'react';
import type { WeatherType } from '@/lib/types';

interface WeatherOverlayProps {
  weather: WeatherType;
  isDarkTheme: boolean;
}

export function WeatherOverlay({ weather, isDarkTheme }: WeatherOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (weather === 'clear' || weather === 'fog') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = 0;
    let height = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const count = weather === 'rain' ? 140 : 95;
    const particles = Array.from({ length: count }, () => ({
      x: Math.random() * (width || 1440),
      y: Math.random() * (height || 900),
      speed:
        weather === 'rain'
          ? 12 + Math.random() * 9
          : 0.7 + Math.random() * 1.4,
      len: weather === 'rain' ? 14 + Math.random() * 16 : 1.5 + Math.random() * 2.8,
      drift: weather === 'rain' ? -2.2 : (Math.random() - 0.5) * 0.9,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.25 + Math.random() * 0.45,
    }));

    let t = 0;
    const tick = () => {
      t += 0.018;
      ctx.clearRect(0, 0, width, height);

      if (weather === 'rain') {
        ctx.strokeStyle = isDarkTheme
          ? 'rgba(185, 218, 255, 0.34)'
          : 'rgba(65, 95, 130, 0.30)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        for (const p of particles) {
          p.x += p.drift;
          p.y += p.speed;
          if (p.y > height + 30) {
            p.y = -20;
            p.x = Math.random() * (width + 120);
          }
          if (p.x < -30) p.x = width + 20;
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x + p.drift * 1.6, p.y + p.len);
        }
        ctx.stroke();
      } else if (weather === 'snow') {
        for (const p of particles) {
          p.y += p.speed;
          p.x += p.drift + Math.sin(t + p.phase) * 0.45;
          if (p.y > height + 10) {
            p.y = -10;
            p.x = Math.random() * width;
          }
          if (p.x < -10) p.x = width + 10;
          if (p.x > width + 10) p.x = -10;
          ctx.fillStyle = isDarkTheme
            ? `rgba(240, 248, 255, ${p.alpha})`
            : `rgba(255, 255, 255, ${Math.min(0.9, p.alpha + 0.35)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.len, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [weather, isDarkTheme]);

  if (weather === 'clear') return null;

  if (weather === 'fog') {
    return (
      <div
        className="pointer-events-none absolute inset-0 z-[4] transition-opacity duration-500"
        style={{
          background: isDarkTheme
            ? 'radial-gradient(circle at 50% 42%, rgba(160,188,215,0.06) 0%, rgba(15,24,38,0.44) 100%)'
            : 'radial-gradient(circle at 50% 42%, rgba(248,250,252,0.12) 0%, rgba(226,232,240,0.52) 100%)',
        }}
      />
    );
  }

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute inset-0 z-[4] h-full w-full"
    />
  );
}
