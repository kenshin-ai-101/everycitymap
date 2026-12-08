/**
 * [INPUT]: 依赖 lucide-react 的 Power/Plus/Minus 图标，接收灯箱开关状态、3 档亮度与多语言文案
 * [OUTPUT]: 对外提供 LightboxGalleryRig（页面固定不随 3D 旋转的博物馆顶置轨道射灯 + 柔和体积光柱 + 苹果极简一体铝制遥控器）
 * [POS]: components 的纸雕灯箱展厅固定灯光与遥控器层，挂载于 DeconstructView 中 layout === 'lightbox' 视图
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { Minus, Plus, Power } from 'lucide-react';

export const LIGHTBOX_BRIGHTNESS_STEPS = [0.45, 0.75, 1.0] as const;

interface LightboxGalleryRigProps {
  lit: boolean;
  /** Normalized brightness level [0.45 | 0.75 | 1.0] */
  brightness: number;
  /** Hide interactive remote while in Export Framing / Download modal */
  showRemote: boolean;
  onTogglePower: () => void;
  onStepBrightness: (delta: -1 | 1) => void;
  labels: {
    lampOn: string;
    lampOff: string;
    turnOn: string;
    turnOff: string;
    brightness: string;
  };
}

/**
 * Renders two museum-grade elements strictly FIXED to the viewport (never orbiting with the 3D cabinet):
 *  1. Ceiling-mounted matte-anodized Museum Track Spotlight + feathered volumetric warm light beam.
 *  2. Sculpted Apple-inspired unibody aluminum minimalist remote control (Power disc + +/- dimmer rocker + LED pips).
 */
export function LightboxGalleryRig({
  lit,
  brightness,
  showRemote,
  onTogglePower,
  onStepBrightness,
  labels,
}: LightboxGalleryRigProps) {
  const effectivePower = lit ? Math.max(0.3, Math.min(1, brightness)) : 0;
  const activeStepIdx = LIGHTBOX_BRIGHTNESS_STEPS.findIndex(
    (v) => Math.abs(v - brightness) < 0.06
  );
  const levelCount = activeStepIdx >= 0 ? activeStepIdx + 1 : 2;

  return (
    <>
      {/* 1. PAGE-FIXED CEILING MUSEUM TRACK SPOTLIGHT + VOLUMETRIC LIGHT BEAM (never rotates with 3D box!) */}
      <div
        data-testid="museum-fixed-spotlight"
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 z-20 flex flex-col items-center overflow-hidden"
        style={{ height: '78vh' }}
      >
        {/* Subtle top ceiling track bar & machined anodized spotlight fixture */}
        <svg
          width="140"
          height="96"
          viewBox="0 0 140 96"
          fill="none"
          className="relative z-10 shrink-0 drop-shadow-[0_12px_20px_rgba(0,0,0,0.45)]"
        >
          <defs>
            <linearGradient id="ecm-track-rail" x1="0" y1="0" x2="140" y2="0" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#1b1e25" stopOpacity="0" />
              <stop offset="22%" stopColor="#2b303b" stopOpacity="0.95" />
              <stop offset="50%" stopColor="#454c5c" stopOpacity="1" />
              <stop offset="78%" stopColor="#2b303b" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#1b1e25" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="ecm-lamp-body" x1="48" y1="24" x2="92" y2="24" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#13161c" />
              <stop offset="28%" stopColor="#323846" />
              <stop offset="55%" stopColor="#1c2029" />
              <stop offset="85%" stopColor="#292e39" />
              <stop offset="100%" stopColor="#0f1116" />
            </linearGradient>
            <radialGradient id="ecm-lens-lit" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#fffef5" />
              <stop offset="55%" stopColor="#ffe8a8" />
              <stop offset="100%" stopColor="#e8a848" />
            </radialGradient>
            <radialGradient id="ecm-lens-off" cx="50%" cy="40%" r="55%">
              <stop offset="0%" stopColor="#2f3542" />
              <stop offset="100%" stopColor="#12151c" />
            </radialGradient>
          </defs>

          {/* Ceiling flush track rail */}
          <rect x="8" y="0" width="124" height="5" rx="2.5" fill="url(#ecm-track-rail)" />
          {/* Mounting collar */}
          <rect x="61" y="4" width="18" height="7" rx="2" fill="#232730" />
          {/* Slender precision drop stem */}
          <rect x="67.5" y="10" width="5" height="22" fill="#2d3340" />
          <rect x="68.5" y="10" width="1.5" height="22" fill="#525b6e" opacity="0.55" />
          {/* Articulated swivel knuckle */}
          <circle cx="70" cy="33" r="4.5" fill="#1e222b" stroke="#474f61" strokeWidth="1" />

          {/* Machined cylindrical gallery spotlight head */}
          <path
            d="M55 36 C55 34.3 56.3 33 58 33 H82 C83.7 33 85 34.3 85 36 L90 73 C90.2 75 88.6 77 86.5 77 H53.5 C51.4 77 49.8 75 50 73 L55 36 Z"
            fill="url(#ecm-lamp-body)"
          />
          {/* Subtle CNC heat-sink bevel rings */}
          <line x1="55.5" y1="43" x2="84.5" y2="43" stroke="#ffffff" strokeOpacity="0.10" strokeWidth="1" />
          <line x1="54.5" y1="47" x2="85.5" y2="47" stroke="#000000" strokeOpacity="0.45" strokeWidth="1" />
          <line x1="51.5" y1="71" x2="88.5" y2="71" stroke="#ffffff" strokeOpacity="0.14" strokeWidth="1" />

          {/* Recessed optical baffle rim */}
          <ellipse cx="70" cy="76" rx="19" ry="5.5" fill="#0d0f14" stroke="#444c5c" strokeOpacity="0.5" strokeWidth="1" />
          {/* Glowing frosted optical lens */}
          <ellipse
            cx="70"
            cy="76.5"
            rx="15.5"
            ry="4.2"
            fill={lit ? 'url(#ecm-lens-lit)' : 'url(#ecm-lens-off)'}
            style={{
              opacity: lit ? 0.72 + effectivePower * 0.28 : 1,
              transition: 'opacity 600ms ease',
            }}
          />
        </svg>

        {/* Soft glowing corona right under the spotlight lens */}
        <div
          className="transition-all duration-700 ease-out"
          style={{
            marginTop: '-24px',
            width: '120px',
            height: '44px',
            borderRadius: '9999px',
            background:
              'radial-gradient(ellipse at 50% 35%, rgba(255, 248, 214, 0.85) 0%, rgba(251, 198, 102, 0.36) 45%, rgba(251, 198, 102, 0) 78%)',
            filter: 'blur(8px)',
            opacity: effectivePower,
            transform: `scale(${0.75 + effectivePower * 0.35})`,
          }}
        />

        {/* Feathery Dual-Layer Volumetric Museum Light Cone pouring cleanly onto the rotating 3D shadowbox */}
        <div
          data-testid="museum-fixed-light-beam"
          className="relative flex w-full justify-center transition-opacity duration-700 ease-out"
          style={{
            marginTop: '-34px',
            height: '62vh',
            opacity: effectivePower,
          }}
        >
          {/* Wide atmospheric outer shaft */}
          <div
            style={{
              position: 'absolute',
              top: 0,
              width: 'min(880px, 78vw)',
              height: '100%',
              clipPath: 'polygon(48.2% 0%, 51.8% 0%, 96% 100%, 4% 100%)',
              background:
                'linear-gradient(180deg, rgba(255, 245, 212, 0.34) 0%, rgba(250, 214, 148, 0.14) 36%, rgba(242, 186, 102, 0.04) 72%, rgba(242, 186, 102, 0) 100%)',
              filter: 'blur(26px)',
              mixBlendMode: 'screen',
            }}
          />
          {/* Focused museum halogen inner core beam */}
          <div
            style={{
              position: 'absolute',
              top: 0,
              width: 'min(480px, 46vw)',
              height: '86%',
              clipPath: 'polygon(46.5% 0%, 53.5% 0%, 92% 100%, 8% 100%)',
              background:
                'linear-gradient(180deg, rgba(255, 250, 230, 0.42) 0%, rgba(253, 224, 165, 0.13) 44%, rgba(245, 196, 118, 0) 100%)',
              filter: 'blur(14px)',
              mixBlendMode: 'screen',
            }}
          />
        </div>
      </div>

      {/* 2. APPLE INDUSTRIAL DESIGN UNIBODY ALUMINUM MINIMALIST REMOTE CONTROL */}
      {showRemote && (
        <div
          data-testid="apple-lightbox-remote"
          className="pointer-events-auto fixed left-6 top-1/2 z-30 -translate-y-1/2 sm:left-8"
        >
          <div
            className="relative flex w-[66px] flex-col items-center rounded-[33px] px-2.5 pb-4 pt-3.5 transition-all duration-700 ease-out"
            style={
              lit
                ? {
                    // Space Black Anodized Titanium Unibody (dark gallery room)
                    background:
                      'linear-gradient(165deg, #343841 0%, #23262d 42%, #17191e 100%)',
                    boxShadow:
                      'inset 0 1px 1px rgba(255,255,255,0.22), inset 0 -1px 2px rgba(0,0,0,0.65), 0 24px 48px rgba(0,0,0,0.68), 0 0 0 1px rgba(255,255,255,0.12)',
                  }
                : {
                    // Natural Bead-Blasted Silver Aluminum Unibody (Apple TV Siri Remote aesthetic)
                    background:
                      'linear-gradient(165deg, #fbfcfd 0%, #eceef2 45%, #dcdfe6 100%)',
                    boxShadow:
                      'inset 0 1px 1px rgba(255,255,255,0.95), inset 0 -1px 2px rgba(15,23,42,0.10), 0 20px 42px rgba(15,23,42,0.15), 0 0 0 1px rgba(15,23,42,0.09)',
                  }
            }
          >
            {/* Laser-drilled pinpoint status micro-LED */}
            <div className="mb-3 flex items-center justify-center">
              <span
                className="h-1.5 w-1.5 rounded-full transition-all duration-500"
                style={
                  lit
                    ? {
                        backgroundColor: '#fde68a',
                        boxShadow: '0 0 8px 1px rgba(251, 191, 36, 0.85)',
                      }
                    : {
                        backgroundColor: 'rgba(15, 23, 42, 0.18)',
                        boxShadow: 'inset 0 1px 1px rgba(0,0,0,0.25)',
                      }
                }
              />
            </div>

            {/* Iconic Apple Machined Circular Concave Power Disc */}
            <button
              type="button"
              data-testid="lightbox-power-toggle"
              aria-pressed={lit}
              aria-label={lit ? labels.turnOff : labels.turnOn}
              title={lit ? labels.turnOff : labels.turnOn}
              onClick={onTogglePower}
              className="group relative flex h-11 w-11 items-center justify-center rounded-full transition-all duration-300 active:scale-[0.93]"
              style={
                lit
                  ? {
                      background:
                        'radial-gradient(circle at 50% 35%, #23262e 0%, #14161b 100%)',
                      boxShadow:
                        'inset 0 2px 5px rgba(0,0,0,0.75), inset 0 -1px 1px rgba(255,255,255,0.14), 0 0 0 1px rgba(251,191,36,0.34), 0 0 16px rgba(251,191,36,0.18)',
                    }
                  : {
                      background:
                        'radial-gradient(circle at 50% 30%, #e5e8ee 0%, #f8f9fb 100%)',
                      boxShadow:
                        'inset 0 2px 4px rgba(15,23,42,0.12), inset 0 -1px 1px rgba(255,255,255,0.95), 0 0 0 1px rgba(15,23,42,0.10)',
                    }
              }
            >
              <Power
                strokeWidth={1.7}
                className={`h-[18px] w-[18px] transition-all duration-300 ${
                  lit
                    ? 'text-amber-200 drop-shadow-[0_0_6px_rgba(251,191,36,0.85)] group-hover:text-amber-100'
                    : 'text-neutral-600 group-hover:text-neutral-950'
                }`}
              />
            </button>

            {/* Recessed Minimalist Vertical Dimmer Rocker Pill (+ / -) */}
            <div
              role="group"
              aria-label={labels.brightness}
              className="mt-3.5 flex w-9 flex-col overflow-hidden rounded-full transition-all duration-500"
              style={
                lit
                  ? {
                      background: 'linear-gradient(180deg, #1b1e24 0%, #13151a 100%)',
                      boxShadow:
                        'inset 0 1px 3px rgba(0,0,0,0.75), 0 1px 0 rgba(255,255,255,0.10), 0 0 0 1px rgba(255,255,255,0.08)',
                    }
                  : {
                      background: 'linear-gradient(180deg, #dfe2e9 0%, #edf0f5 100%)',
                      boxShadow:
                        'inset 0 1px 3px rgba(15,23,42,0.12), 0 1px 0 rgba(255,255,255,0.9), 0 0 0 1px rgba(15,23,42,0.08)',
                    }
              }
            >
              <button
                type="button"
                data-testid="lightbox-dim-up"
                aria-label={`${labels.brightness} +`}
                title={`${labels.brightness} +`}
                onClick={() => onStepBrightness(1)}
                className={`flex h-8 w-full items-center justify-center transition active:scale-90 ${
                  lit
                    ? 'text-white/70 hover:bg-white/6 hover:text-amber-100'
                    : 'text-neutral-600 hover:bg-black/5 hover:text-neutral-950'
                }`}
              >
                <Plus strokeWidth={1.75} className="h-3.5 w-3.5" />
              </button>
              <span
                className={`mx-2 h-px ${lit ? 'bg-white/10' : 'bg-black/10'}`}
              />
              <button
                type="button"
                data-testid="lightbox-dim-down"
                aria-label={`${labels.brightness} -`}
                title={`${labels.brightness} -`}
                onClick={() => onStepBrightness(-1)}
                className={`flex h-8 w-full items-center justify-center transition active:scale-90 ${
                  lit
                    ? 'text-white/70 hover:bg-white/6 hover:text-amber-100'
                    : 'text-neutral-600 hover:bg-black/5 hover:text-neutral-950'
                }`}
              >
                <Minus strokeWidth={1.75} className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* 3 Micro Laser-Etched Brightness Level Pips */}
            <div className="mt-3 flex items-center gap-1.5" aria-hidden="true">
              {[1, 2, 3].map((pip) => {
                const active = lit && pip <= levelCount;
                return (
                  <span
                    key={pip}
                    className="h-1 w-1 rounded-full transition-all duration-300"
                    style={
                      active
                        ? {
                            backgroundColor: '#fde68a',
                            boxShadow: '0 0 5px rgba(251, 191, 36, 0.85)',
                          }
                        : {
                            backgroundColor: lit
                              ? 'rgba(255,255,255,0.18)'
                              : 'rgba(15,23,42,0.18)',
                          }
                    }
                  />
                );
              })}
            </div>

            {/* Ultra-minimal laser-engraved status wordmark */}
            <span
              className={`mt-2.5 font-mono text-[8px] font-semibold tracking-[0.2em] uppercase transition-colors duration-500 ${
                lit ? 'text-white/45' : 'text-neutral-500/75'
              }`}
            >
              {lit ? 'ON' : 'OFF'}
            </span>
          </div>
        </div>
      )}
    </>
  );
}
