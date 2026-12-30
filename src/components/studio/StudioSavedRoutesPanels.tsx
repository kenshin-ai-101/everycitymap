/**
 * [INPUT]: 依赖 react、lucide-react、@/lib/gpx 的 SAMPLE_ROUTES、@/lib/types 与 ../I18nProvider
 * [OUTPUT]: 对外提供 StudioSavedMapsPanel（收藏地图读写面板）与 StudioRoutesPanel（GPX 路线上传、轨迹色选与回放面板）
 * [POS]: components/studio 的收藏与路线侧边面板，由 StudioWorkspace 挂载
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useRef } from 'react';
import { Bookmark, Download, Pause, Play, Trash2, Upload, X } from 'lucide-react';
import { SAMPLE_ROUTES } from '@/lib/gpx';
import type { GpxRoute, SavedMap } from '@/lib/types';
import { useI18n } from '../I18nProvider';

const ROUTE_COLORS = ['#e14b32', '#2563eb', '#0d9488', '#d97706', '#7c3aed', '#ec4899'];

export function StudioSavedMapsPanel({
  savedMaps,
  isDarkUi,
  onSaveCurrent,
  onExportProject,
  onImportProject,
  onOpenSaved,
  onDeleteSaved,
  onClose,
}: {
  savedMaps: SavedMap[];
  isDarkUi: boolean;
  onSaveCurrent: () => void;
  onExportProject: () => void;
  onImportProject: (file: File) => void;
  onOpenSaved: (item: SavedMap) => void;
  onDeleteSaved: (id: string) => void;
  onClose: () => void;
}) {
  const { m } = useI18n();
  const projectInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">{m.studio.savedMapsTitle}</h2>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1 opacity-60 hover:bg-current/10 hover:opacity-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <button
        type="button"
        onClick={onSaveCurrent}
        className={`flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition ${
          isDarkUi
            ? 'bg-white text-neutral-950 hover:bg-neutral-200'
            : 'bg-neutral-950 text-white hover:bg-neutral-800'
        }`}
      >
        <Bookmark className="h-3.5 w-3.5" />
        <span>{m.studio.addCurrentMap}</span>
      </button>

      {/* Offline .everycitymap.json project file backup & restore */}
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          data-testid="export-project-json-btn"
          onClick={onExportProject}
          className={`flex items-center justify-center gap-1 rounded-xl border px-2 py-1.5 text-[11px] font-semibold transition ${
            isDarkUi
              ? 'border-white/15 bg-white/8 text-white hover:bg-white/15'
              : 'border-black/10 bg-black/[0.04] text-neutral-900 hover:bg-black/8'
          }`}
        >
          <Download className="h-3 w-3 shrink-0" />
          <span className="truncate">{m.studio.exportProjectBtn}</span>
        </button>
        <button
          type="button"
          data-testid="import-project-json-btn"
          onClick={() => projectInputRef.current?.click()}
          className={`flex items-center justify-center gap-1 rounded-xl border px-2 py-1.5 text-[11px] font-semibold transition ${
            isDarkUi
              ? 'border-white/15 bg-white/8 text-white hover:bg-white/15'
              : 'border-black/10 bg-black/[0.04] text-neutral-900 hover:bg-black/8'
          }`}
        >
          <Upload className="h-3 w-3 shrink-0" />
          <span className="truncate">{m.studio.importProjectBtn}</span>
        </button>
        <input
          ref={projectInputRef}
          type="file"
          accept=".json,application/json"
          data-testid="import-project-file-input"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onImportProject(f);
            e.target.value = '';
          }}
        />
      </div>

      {savedMaps.length === 0 ? (
        <p className="py-6 text-center text-xs opacity-55">{m.studio.noSavedMaps}</p>
      ) : (
        <div className="space-y-2">
          {savedMaps.map((sm) => (
            <div
              key={sm.id}
              className="group overflow-hidden rounded-xl border border-current/12 transition hover:border-current/30"
            >
              <button
                type="button"
                onClick={() => onOpenSaved(sm)}
                className="block w-full text-left"
              >
                {sm.thumbnail && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={sm.thumbnail} alt={sm.title} className="h-24 w-full object-cover" />
                )}
                <div className="flex items-center justify-between px-2.5 py-2">
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold">{sm.cityName}</div>
                    <div className="text-[10px] opacity-60">
                      {m.themes[sm.theme].name} · {sm.mode.toUpperCase()}
                    </div>
                  </div>
                </div>
              </button>
              <div className="flex justify-end border-t border-current/8 px-2 py-1">
                <button
                  type="button"
                  onClick={() => onDeleteSaved(sm.id)}
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] opacity-55 hover:bg-red-500/15 hover:text-red-500 hover:opacity-100"
                >
                  <Trash2 className="h-3 w-3" />
                  {m.common.remove}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function StudioRoutesPanel({
  activeRoute,
  routePlaying,
  routeProgress,
  isDarkUi,
  onUploadGpx,
  onClearRoute,
  onChangeRouteColor,
  onToggleRoutePlay,
  onLoadSampleRoute,
  onClose,
}: {
  activeRoute: GpxRoute | null;
  routePlaying: boolean;
  routeProgress: number;
  isDarkUi: boolean;
  onUploadGpx: (file: File) => void;
  onClearRoute: () => void;
  onChangeRouteColor: (color: string) => void;
  onToggleRoutePlay: () => void;
  onLoadSampleRoute: (route: GpxRoute) => void;
  onClose: () => void;
}) {
  const { m } = useI18n();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <div className="space-y-3.5">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">{m.studio.routesTitle}</h2>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1 opacity-60 hover:bg-current/10 hover:opacity-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".gpx,application/gpx+xml,text/xml"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onUploadGpx(f);
          e.target.value = '';
        }}
      />

      <button
        type="button"
        onClick={() => fileInputRef.current?.click()}
        className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-current/25 py-3 text-xs font-medium transition hover:border-current/55 hover:bg-current/5"
      >
        <Upload className="h-4 w-4" />
        <span>{m.studio.importGpx}</span>
      </button>

      {activeRoute && (
        <div className="space-y-2.5 rounded-xl border border-current/12 bg-current/5 p-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-xs font-semibold">{activeRoute.name}</div>
              <div className="mt-0.5 font-mono text-[11px] opacity-65">
                {activeRoute.distanceKm} km · +{activeRoute.elevationGainM}m {m.studio.elevUnit}
              </div>
            </div>
            <button
              type="button"
              onClick={onClearRoute}
              className="rounded p-1 opacity-60 hover:bg-current/10 hover:opacity-100"
              title={m.studio.clearRoute}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            {ROUTE_COLORS.map((col) => (
              <button
                key={col}
                type="button"
                onClick={() => onChangeRouteColor(col)}
                style={{ backgroundColor: col }}
                className={`h-5 w-5 rounded-full transition ${
                  activeRoute.color === col
                    ? 'ring-2 ring-current ring-offset-2 ring-offset-transparent'
                    : 'opacity-75 hover:opacity-100'
                }`}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={onToggleRoutePlay}
            aria-label={routePlaying ? m.studio.pauseJourney : m.studio.replayRoute}
            data-route-progress={Math.round(routeProgress * 100)}
            className={`flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold ${
              isDarkUi ? 'bg-white text-neutral-950' : 'bg-neutral-950 text-white'
            }`}
          >
            {routePlaying ? (
              <>
                <Pause className="h-3.5 w-3.5" />
                <span>{m.studio.pauseJourney}</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" />
                <span>{m.studio.replayRoute}</span>
              </>
            )}
          </button>
        </div>
      )}

      <div>
        <div className="mb-1.5 text-[10px] font-semibold tracking-wider uppercase opacity-50">
          {m.studio.featuredRuns}
        </div>
        <div className="space-y-1">
          {SAMPLE_ROUTES.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => onLoadSampleRoute(r)}
              className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs transition ${
                activeRoute?.id === r.id ? 'bg-current/10 font-semibold' : 'hover:bg-current/6'
              }`}
            >
              <span className="flex items-center gap-2 truncate">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: r.color }}
                />
                <span className="truncate">{r.name}</span>
              </span>
              <span className="ml-2 shrink-0 font-mono text-[10px] opacity-60">
                {r.distanceKm} km
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
