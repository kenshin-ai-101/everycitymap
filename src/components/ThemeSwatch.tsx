/**
 * [INPUT]: 依赖 @/lib/themes 的 getTheme、./I18nProvider 的 useI18n 与 @/lib/types 的 ThemeId
 * [OUTPUT]: 导出 ThemeSwatch，按 sm / md / card 三档形态渲染主题缩略色块与迷你制图预览
 * [POS]: components 的主题色板预览原语，被 StudioWorkspace、DeconstructView、HomeExperience 与 CityGuideClient 复用
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { getTheme } from '@/lib/themes';
import { useI18n } from './I18nProvider';
import type { ThemeId } from '@/lib/types';

interface ThemeSwatchProps {
  themeId: ThemeId;
  size?: 'sm' | 'md' | 'card';
  active?: boolean;
  onClick?: () => void;
}

/** Authentic mini-map cartographic artwork swatch for each of the 8 themes */
export function ThemeSwatch({
  themeId,
  size = 'md',
  active = false,
  onClick,
}: ThemeSwatchProps) {
  const { m } = useI18n();
  const theme = getTheme(themeId);
  const themeMeta = m.themes[themeId];
  const p = theme.palette;

  if (size === 'sm') {
    // Circular split dot used in Studio Theme Panel
    return (
      <span
        className="inline-flex h-5 w-5 shrink-0 overflow-hidden rounded-full border border-black/15 shadow-xs"
        aria-hidden="true"
      >
        <svg viewBox="0 0 24 24" className="h-full w-full">
          <rect width="24" height="24" fill={p.background} />
          <path d="M0,15 Q10,12 15,0 L24,0 L24,9 Q14,18 6,24 L0,24 Z" fill={p.water} />
          <path d="M1,6 L23,19" stroke={p.roadMotorway} strokeWidth="2.4" />
          <path d="M16,1 L8,23" stroke={p.roadPrimary} strokeWidth="1.2" />
        </svg>
      </span>
    );
  }

  const dims = size === 'card' ? 'h-12 w-12 rounded-xl' : 'h-10 w-10 rounded-lg';

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={themeMeta.name}
      title={`${themeMeta.name} · ${themeMeta.subtitle}`}
      className={`group relative overflow-hidden ${dims} shrink-0 transition-all duration-150 ${
        active
          ? 'ring-2 ring-neutral-900 ring-offset-2 ring-offset-white/80 scale-[1.04] shadow-md'
          : 'ring-1 ring-black/15 hover:scale-[1.06] hover:ring-black/35 shadow-sm'
      }`}
    >
      <svg viewBox="0 0 48 48" className="h-full w-full block">
        <rect width="48" height="48" fill={p.background} />
        {/* Parks */}
        <path d="M2,2 L22,2 L17,15 L2,12 Z" fill={p.park} />
        <path d="M31,31 L46,28 L46,46 L29,46 Z" fill={p.wood} />
        {/* Urban Zone */}
        <rect x="24" y="8" width="14" height="10" rx="2" fill={p.zoneInstitutional} opacity="0.85" />
        {/* River curve */}
        <path
          d="M-4,42 C12,34 18,22 28,15 C36,9 42,6 52,-2"
          fill="none"
          stroke={p.water}
          strokeWidth="9.5"
          strokeLinecap="round"
        />
        <path
          d="M-4,42 C12,34 18,22 28,15 C36,9 42,6 52,-2"
          fill="none"
          stroke={p.waterStroke}
          strokeWidth="0.9"
          opacity="0.5"
        />
        {/* Secondary grid */}
        <g stroke={p.roadMinor} strokeWidth="0.9" opacity="0.85">
          <line x1="6" y1="0" x2="18" y2="48" />
          <line x1="16" y1="0" x2="28" y2="48" />
          <line x1="28" y1="0" x2="39" y2="48" />
          <line x1="0" y1="16" x2="48" y2="10" />
          <line x1="0" y1="29" x2="48" y2="23" />
          <line x1="0" y1="39" x2="48" y2="34" />
        </g>
        {/* Primary arteries */}
        <path d="M0,21 L48,14" stroke={p.roadPrimary} strokeWidth="1.6" />
        <path d="M12,0 L26,48" stroke={p.roadMotorway} strokeWidth="2.1" />
        <path d="M0,33 L48,40" stroke={p.roadMotorway} strokeWidth="1.7" />
      </svg>
    </button>
  );
}
