/**
 * [INPUT]: 依赖 @/lib/themes 的 getTheme 与 @/lib/types 的 ThemeId
 * [OUTPUT]: 对外提供 HomeHeroBackdrop 组件（零 MapLibre 依赖的首页 SSR/首屏主题化建筑底图预览）
 * [POS]: components 的首页首屏瞬时视觉占位画布，在 HomeExperience 渐进挂载实时 3D MapLibre 期间呈现主题同色系城市肌理并平滑淡出
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { getTheme } from '@/lib/themes';
import type { ThemeId } from '@/lib/types';

interface HomeHeroBackdropProps {
  citySlug: string;
  themeId: ThemeId;
  hidden: boolean;
}

/**
 * Theme-reactive architectural isometric SVG canvas painted at t=0ms (SSR & first paint),
 * keeping the 1.08 MB maplibre-gl chunk off the homepage critical path until idle or interaction.
 */
export function HomeHeroBackdrop({
  citySlug,
  themeId,
  hidden,
}: HomeHeroBackdropProps) {
  const theme = getTheme(themeId);
  const p = theme.palette;
  const seed = citySlug.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const flip = seed % 2 === 0 ? 1 : -1;

  return (
    <div
      data-testid="hero-static-preview"
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 z-[1] transition-opacity duration-500 ${
        hidden ? 'opacity-0' : 'opacity-100'
      }`}
      style={{ backgroundColor: p.background }}
    >
      <svg
        viewBox="0 0 1440 900"
        className="h-full w-full"
        preserveAspectRatio="xMidYMid slice"
      >
        <rect width="1440" height="900" fill={p.background} />

        {/* Urban parks & wooded canopy */}
        <path
          d={
            flip > 0
              ? 'M-40,70 L460,30 L390,340 L-20,290 Z'
              : 'M980,40 L1480,80 L1460,360 L1020,310 Z'
          }
          fill={p.park}
          opacity="0.86"
        />
        <path
          d={
            flip > 0
              ? 'M960,540 L1480,480 L1480,920 L890,920 Z'
              : 'M-40,540 L520,590 L470,920 L-40,920 Z'
          }
          fill={p.wood}
          opacity="0.72"
        />

        {/* Institutional / civic districts */}
        <rect
          x={flip > 0 ? 590 : 470}
          y={210}
          width={310}
          height={190}
          rx={18}
          fill={p.zoneInstitutional}
          opacity="0.65"
        />

        {/* Signature river / harbor channel */}
        <path
          d={
            flip > 0
              ? 'M-60,810 C320,690 540,510 860,440 C1140,380 1280,220 1500,60'
              : 'M-60,120 C280,260 520,390 830,470 C1120,545 1290,710 1500,840'
          }
          fill="none"
          stroke={p.water}
          strokeWidth="128"
          strokeLinecap="round"
        />
        <path
          d={
            flip > 0
              ? 'M-60,810 C320,690 540,510 860,440 C1140,380 1280,220 1500,60'
              : 'M-60,120 C280,260 520,390 830,470 C1120,545 1290,710 1500,840'
          }
          fill="none"
          stroke={p.waterStroke}
          strokeWidth="3"
          opacity="0.45"
        />

        {/* Tilted isometric street grid */}
        <g
          stroke={p.roadMinor}
          strokeWidth="1.4"
          opacity="0.68"
          transform="skewX(-14) scale(1.06, 0.92) translate(95, 42)"
        >
          {Array.from({ length: 24 }).map((_, i) => (
            <line
              key={`v-${i}`}
              x1={i * 68}
              y1={-40}
              x2={i * 68 + 80 * flip}
              y2={940}
            />
          ))}
          {Array.from({ length: 15 }).map((_, i) => (
            <line
              key={`h-${i}`}
              x1={-60}
              y1={i * 64}
              x2={1500}
              y2={i * 64 - 38 * flip}
            />
          ))}
        </g>

        {/* Isometric extruded 3D downtown massing */}
        <g opacity="0.86">
          {[
            [560, 410, 74, 42, 68],
            [652, 370, 62, 46, 118],
            [738, 425, 86, 46, 86],
            [842, 368, 70, 42, 134],
            [932, 438, 78, 44, 74],
            [470, 488, 68, 40, 56],
            [690, 515, 82, 44, 92],
            [808, 520, 66, 38, 64],
          ].map(([bx, by, bw, bh, tall], idx) => (
            <g key={idx}>
              <polygon
                points={`${bx},${by} ${bx + bw},${by - 18} ${bx + bw},${by - 18 - tall} ${bx},${by - tall}`}
                fill={p.buildingMid}
                stroke={p.buildingStroke}
                strokeWidth="1.1"
              />
              <polygon
                points={`${bx},${by - tall} ${bx + bw},${by - 18 - tall} ${bx + bw - bh},${by - 36 - tall} ${bx - bh},${by - 18 - tall}`}
                fill={p.buildingTall}
                stroke={p.buildingStroke}
                strokeWidth="1.1"
              />
            </g>
          ))}
        </g>

        {/* Primary & motorway corridors */}
        <g stroke={p.roadPrimary} strokeWidth="3.2" opacity="0.88">
          <path d="M0,295 L1440,195" fill="none" />
          <path d="M320,0 L590,900" fill="none" />
          <path d="M880,0 L1050,900" fill="none" />
        </g>
        <g stroke={p.roadMotorway} strokeWidth="5.2" opacity="0.92">
          <path d="M0,565 Q680,475 1440,595" fill="none" />
          <path d="M580,0 Q710,410 645,900" fill="none" />
        </g>
      </svg>
    </div>
  );
}
