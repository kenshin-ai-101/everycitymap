/**
 * [INPUT]: 依赖 next/link、lucide-react、@/lib/atmosphere、@/lib/types、../BrandMark、../LanguageSwitcher 与 ../I18nProvider
 * [OUTPUT]: 对外提供 LeftPanelId 类型与 StudioLeftDock（Studio 左侧纵向工具坞）
 * [POS]: components/studio 的左侧导航与工具入口栏，由 StudioWorkspace 挂载
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import Link from 'next/link';
import {
  Columns2,
  Download,
  FolderHeart,
  Layers,
  LocateFixed,
  MapPin,
  Palette,
  Route,
  Search,
  Share2,
  Sun,
  Telescope,
  TreePine,
} from 'lucide-react';
import { formatMinutesHHMM } from '@/lib/atmosphere';
import type { ThemeId } from '@/lib/types';
import { BrandIcon } from '../BrandMark';
import { useI18n } from '../I18nProvider';
import { LanguageSwitcher } from '../LanguageSwitcher';

export type LeftPanelId =
  | null
  | 'theme'
  | 'layers'
  | 'atmosphere'
  | 'saved'
  | 'routes'
  | 'stories'
  | 'pins';

export interface StudioLeftDockProps {
  dockClass: string;
  dockBtn: (active?: boolean) => string;
  isDarkUi: boolean;
  themeId: ThemeId;
  atmosphereMinutes: number;
  activePanel: LeftPanelId;
  searchOpen: boolean;
  shareOpen: boolean;
  compareOpen: boolean;
  storyPinsCount: number;
  hasActiveRoute: boolean;
  hasActiveThematic: boolean;
  holidayShortcutActive: boolean;
  onTogglePanel: (panel: Exclude<LeftPanelId, null>) => void;
  onToggleCompare: () => void;
  onOpenSearch: () => void;
  onLocateMe: () => void;
  onOpenShare: () => void;
  onOpenHolidayExport: () => void;
  onOpenDownloadExport: () => void;
}

export function StudioLeftDock({
  dockClass,
  dockBtn,
  isDarkUi,
  themeId,
  atmosphereMinutes,
  activePanel,
  searchOpen,
  shareOpen,
  compareOpen,
  storyPinsCount,
  hasActiveRoute,
  hasActiveThematic,
  holidayShortcutActive,
  onTogglePanel,
  onToggleCompare,
  onOpenSearch,
  onLocateMe,
  onOpenShare,
  onOpenHolidayExport,
  onOpenDownloadExport,
}: StudioLeftDockProps) {
  const { m, fmt } = useI18n();

  return (
    <aside
      className={`fixed left-4 top-4 z-20 flex flex-col items-center gap-0.5 rounded-2xl p-1.5 ${dockClass}`}
      aria-label={m.studio.toolsAria}
    >
      <Link
        href="/"
        title={m.studio.homeTooltip}
        aria-label={m.studio.homeTooltip}
        className={dockBtn(false)}
      >
        <BrandIcon size={20} />
      </Link>

      <button
        type="button"
        onClick={onOpenSearch}
        title={m.studio.searchTooltip}
        aria-label={m.studio.searchTooltip}
        className={dockBtn(searchOpen)}
      >
        <Search className="h-[18px] w-[18px]" strokeWidth={1.8} />
      </button>

      <button
        type="button"
        onClick={() => onTogglePanel('routes')}
        title={m.studio.routesTooltip}
        aria-label={m.studio.routesTooltip}
        className={dockBtn(activePanel === 'routes' || hasActiveRoute)}
      >
        <Route className="h-[18px] w-[18px]" strokeWidth={1.8} />
      </button>

      <button
        type="button"
        onClick={onLocateMe}
        title={m.studio.locateTooltip}
        aria-label={m.studio.locateTooltip}
        className={dockBtn(false)}
      >
        <LocateFixed className="h-[18px] w-[18px]" strokeWidth={1.8} />
      </button>

      <div className="my-1 h-px w-6 bg-current opacity-12" />

      <button
        type="button"
        onClick={() => onTogglePanel('theme')}
        title={fmt(m.studio.themeTooltip, { theme: m.themes[themeId].name })}
        aria-label={m.studio.themeTitle}
        className={dockBtn(activePanel === 'theme')}
      >
        <Palette className="h-[18px] w-[18px]" strokeWidth={1.8} />
      </button>

      <button
        type="button"
        onClick={() => onTogglePanel('layers')}
        title={m.studio.layersTooltip}
        aria-label={m.studio.layersTitle}
        className={dockBtn(activePanel === 'layers')}
      >
        <Layers className="h-[18px] w-[18px]" strokeWidth={1.8} />
      </button>

      <button
        type="button"
        onClick={() => onTogglePanel('atmosphere')}
        title={fmt(m.studio.atmosphereTooltip, { time: formatMinutesHHMM(atmosphereMinutes) })}
        aria-label={m.studio.atmosphereTitle}
        className={dockBtn(activePanel === 'atmosphere')}
      >
        <Sun className="h-[18px] w-[18px]" strokeWidth={1.8} />
      </button>

      <button
        type="button"
        onClick={() => onTogglePanel('stories')}
        title={m.thematic.tooltip}
        aria-label={m.thematic.title}
        data-testid="thematic-dock-button"
        className={dockBtn(activePanel === 'stories' || hasActiveThematic)}
      >
        <Telescope className="h-[18px] w-[18px]" strokeWidth={1.8} />
      </button>

      <button
        type="button"
        onClick={() => onTogglePanel('pins')}
        title={m.studio.pinsTooltip}
        aria-label={m.studio.pinsTitle}
        data-testid="pins-dock-button"
        className={`relative ${dockBtn(activePanel === 'pins' || storyPinsCount > 0)}`}
      >
        <MapPin className="h-[18px] w-[18px]" strokeWidth={1.8} />
        {storyPinsCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white shadow">
            {storyPinsCount}
          </span>
        )}
      </button>

      <button
        type="button"
        onClick={onToggleCompare}
        title={m.studio.compareTooltip}
        aria-label={m.studio.compareTitle}
        data-testid="compare-dock-button"
        className={dockBtn(compareOpen)}
      >
        <Columns2 className="h-[18px] w-[18px]" strokeWidth={1.8} />
      </button>

      <div className="my-1 h-px w-6 bg-current opacity-12" />

      <button
        type="button"
        onClick={() => onTogglePanel('saved')}
        title={m.studio.savedTooltip}
        aria-label={m.studio.savedTooltip}
        className={dockBtn(activePanel === 'saved')}
      >
        <FolderHeart className="h-[18px] w-[18px]" strokeWidth={1.8} />
      </button>

      <button
        type="button"
        onClick={onOpenShare}
        title={m.studio.shareTooltip}
        aria-label={m.common.share}
        className={dockBtn(shareOpen)}
      >
        <Share2 className="h-[18px] w-[18px]" strokeWidth={1.8} />
      </button>

      <button
        type="button"
        onClick={onOpenHolidayExport}
        title={m.studio.holidayTooltip}
        aria-label={m.studio.holidayTooltip}
        className={`flex h-9 w-9 items-center justify-center rounded-xl transition ${
          holidayShortcutActive
            ? 'border border-emerald-500/45 bg-emerald-50 text-emerald-700'
            : isDarkUi
              ? 'text-emerald-400 hover:bg-emerald-500/15'
              : 'text-emerald-700 hover:bg-emerald-50'
        }`}
      >
        <TreePine className="h-[18px] w-[18px]" strokeWidth={1.85} />
      </button>

      <button
        type="button"
        onClick={onOpenDownloadExport}
        title={m.studio.downloadTooltip}
        aria-label={m.common.download}
        className={`mt-0.5 flex h-9 w-9 items-center justify-center rounded-xl transition ${
          isDarkUi
            ? 'bg-white text-neutral-950 hover:bg-neutral-200'
            : 'bg-neutral-950 text-white hover:bg-neutral-800'
        }`}
      >
        <Download className="h-[18px] w-[18px]" strokeWidth={2} />
      </button>

      <div className="my-1 h-px w-6 bg-current opacity-12" />

      <LanguageSwitcher variant="dock" dark={isDarkUi} />
    </aside>
  );
}
