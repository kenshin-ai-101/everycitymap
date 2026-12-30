/**
 * [INPUT]: 依赖 react、lucide-react 与 ./I18nProvider 的 useI18n
 * [OUTPUT]: 导出 ScreenSelectionRect 与 AreaCropOverlay，提供 3D 城市剖面拆解前的交互式区域框选覆盖层
 * [POS]: components 的 Studio 框选器，由 StudioWorkspace 挂载，输出屏幕矩形并换算地理边界
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useCallback, useEffect, useState } from 'react';
import { Crop, Layers, Loader2, Move, RotateCcw } from 'lucide-react';
import { useI18n } from './I18nProvider';

export interface ScreenSelectionRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

interface AreaCropOverlayProps {
  applying?: boolean;
  progressText?: string;
  onCancel: () => void;
  onApply: (rect: ScreenSelectionRect) => void;
}

type DragMode =
  | null
  | 'nw'
  | 'ne'
  | 'sw'
  | 'se'
  | 'move'
  | 'draw';

interface BoxState {
  left: number;
  top: number;
  width: number;
  height: number;
}

function computeDefaultBox(vw: number, vh: number): BoxState {
  const maxH = Math.max(260, Math.round(vh * 0.72));
  const maxW = Math.max(320, Math.round(vw * 0.74));
  let width = Math.round((maxH * 4) / 3);
  let height = maxH;
  if (width > maxW) {
    width = maxW;
    height = Math.round((maxW * 3) / 4);
  }
  const left = Math.round((vw - width) / 2);
  const top = Math.max(48, Math.round((vh - height) / 2) - 10);
  return { left, top, width, height };
}

/**
 * Interactive map region box-selection overlay for the city-section deconstruct.
 * Matches everycitymap.com's Area framing mode AND adds corner resize + Draw Box marquee
 * selection so users can either pan/zoom the live map into the bright 4:3 frame OR freely
 * box-select any exact sub-region on the map and render it into the 3D city-section stack.
 */
export function AreaCropOverlay({
  applying = false,
  progressText,
  onCancel,
  onApply,
}: AreaCropOverlayProps) {
  const { m } = useI18n();
  const [box, setBox] = useState<BoxState>(() => {
    if (typeof window === 'undefined') {
      return { left: 220, top: 80, width: 1000, height: 700 };
    }
    return computeDefaultBox(window.innerWidth, window.innerHeight);
  });
  const [drawMode, setDrawMode] = useState(false);
  const [dragging, setDragging] = useState<DragMode>(null);
  const [isCustomResized, setIsCustomResized] = useState(false);

  // Recenter nicely on window resize if user hasn't custom-resized
  useEffect(() => {
    const onResize = () => {
      if (!isCustomResized) {
        setBox(computeDefaultBox(window.innerWidth, window.innerHeight));
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [isCustomResized]);

  const startHandleDrag = useCallback(
    (mode: Exclude<DragMode, null | 'draw'>, e: React.PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setDragging(mode);
      setIsCustomResized(true);

      const startX = e.clientX;
      const startY = e.clientY;
      const startBox = { ...box };
      const minW = 160;
      const minH = 120;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const pad = 20;

      const onMove = (ev: PointerEvent) => {
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;

        if (mode === 'move') {
          const nextLeft = Math.max(
            pad,
            Math.min(vw - pad - startBox.width, startBox.left + dx)
          );
          const nextTop = Math.max(
            pad,
            Math.min(vh - 96 - startBox.height, startBox.top + dy)
          );
          setBox({ ...startBox, left: nextLeft, top: nextTop });
          return;
        }

        let left = startBox.left;
        let top = startBox.top;
        let right = startBox.left + startBox.width;
        let bottom = startBox.top + startBox.height;

        if (mode === 'nw' || mode === 'sw') {
          left = Math.max(pad, Math.min(right - minW, startBox.left + dx));
        }
        if (mode === 'ne' || mode === 'se') {
          right = Math.min(vw - pad, Math.max(left + minW, right + dx));
        }
        if (mode === 'nw' || mode === 'ne') {
          top = Math.max(pad, Math.min(bottom - minH, startBox.top + dy));
        }
        if (mode === 'sw' || mode === 'se') {
          bottom = Math.min(vh - 96, Math.max(top + minH, bottom + dy));
        }

        setBox({
          left: Math.round(left),
          top: Math.round(top),
          width: Math.round(right - left),
          height: Math.round(bottom - top),
        });
      };

      const onUp = () => {
        setDragging(null);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [box]
  );

  // Freehand marquee box draw on map when "Draw Box" mode is active
  const handleDrawPointerDown = useCallback((e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const anchorX = e.clientX;
    const anchorY = e.clientY;
    setDragging('draw');
    setIsCustomResized(true);

    const onMove = (ev: PointerEvent) => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const curX = Math.max(20, Math.min(vw - 20, ev.clientX));
      const curY = Math.max(20, Math.min(vh - 96, ev.clientY));
      const left = Math.min(anchorX, curX);
      const top = Math.min(anchorY, curY);
      const width = Math.max(60, Math.abs(curX - anchorX));
      const height = Math.max(45, Math.abs(curY - anchorY));
      setBox({
        left: Math.round(left),
        top: Math.round(top),
        width: Math.round(width),
        height: Math.round(height),
      });
    };

    const onUp = () => {
      setDragging(null);
      setDrawMode(false);
      setBox((cur) => ({
        ...cur,
        width: Math.max(160, cur.width),
        height: Math.max(120, cur.height),
      }));
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }, []);

  const handleResetBox = () => {
    setIsCustomResized(false);
    setDrawMode(false);
    setBox(computeDefaultBox(window.innerWidth, window.innerHeight));
  };

  const handleApplyClick = () => {
    onApply({
      left: box.left,
      top: box.top,
      right: box.left + box.width,
      bottom: box.top + box.height,
    });
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-30 select-none">
      {/* Freehand Draw Box capture layer when Draw Box toggle is enabled */}
      {drawMode && (
        <div
          onPointerDown={handleDrawPointerDown}
          className="pointer-events-auto fixed inset-0 z-30 cursor-crosshair"
        />
      )}

      {/* Bright Cutout Frame with Translucent Dark Outer Scrim */}
      <div
        style={{
          left: box.left,
          top: box.top,
          width: box.width,
          height: box.height,
          boxShadow: '0 0 0 9999px rgba(10, 12, 16, 0.56)',
        }}
        className="pointer-events-none fixed rounded-[2px] border-[1.5px] border-white/95 transition-shadow"
      >
        {/* Top-left subtle guide text right above frame (matching everycitymap.com) */}
        <div className="absolute -top-7 left-0 whitespace-nowrap text-xs font-medium text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.75)]">
          {drawMode ? m.areaCrop.subtitle : m.areaCrop.hint}
        </div>

        {/* Subtle rule-of-thirds alignment grid visible while resizing or moving */}
        {dragging && (
          <div className="pointer-events-none absolute inset-0">
            <div className="absolute left-1/3 top-0 bottom-0 w-px bg-white/35" />
            <div className="absolute left-2/3 top-0 bottom-0 w-px bg-white/35" />
            <div className="absolute top-1/3 left-0 right-0 h-px bg-white/35" />
            <div className="absolute top-2/3 left-0 right-0 h-px bg-white/35" />
          </div>
        )}

        {/* Top-center mini drag handle to reposition the selection box directly */}
        <button
          type="button"
          title={m.deconstruct.move}
          onPointerDown={(e) => startHandleDrag('move', e)}
          className="pointer-events-auto absolute -top-3 left-1/2 flex h-6 -translate-x-1/2 cursor-move items-center gap-1 rounded-full border border-black/15 bg-white/95 px-2.5 text-[10px] font-medium text-neutral-800 shadow-md backdrop-blur-md hover:bg-white"
        >
          <Move className="h-3 w-3 opacity-65" />
          <span>{m.deconstruct.move}</span>
        </button>

        {/* 4 Interactive Corner Resize Handles */}
        {(
          [
            ['nw', '-left-2 -top-2 cursor-nwse-resize', 'border-l-[3px] border-t-[3px]'],
            ['ne', '-right-2 -top-2 cursor-nesw-resize', 'border-r-[3px] border-t-[3px]'],
            ['sw', '-bottom-2 -left-2 cursor-nesw-resize', 'border-b-[3px] border-l-[3px]'],
            ['se', '-bottom-2 -right-2 cursor-nwse-resize', 'border-b-[3px] border-r-[3px]'],
          ] as const
        ).map(([corner, posCls, borderCls]) => (
          <div
            key={corner}
            onPointerDown={(e) => startHandleDrag(corner, e)}
            title="Drag corner to resize selected area"
            className={`pointer-events-auto absolute z-40 flex h-5 w-5 items-center justify-center ${posCls}`}
          >
            <span
              className={`h-3.5 w-3.5 border-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.6)] ${borderCls}`}
            />
          </div>
        ))}
      </div>

      {/* Bottom Floating Action Pill (Exact alignment to reference Area mode) */}
      <div className="pointer-events-auto fixed bottom-5 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-full border border-black/10 bg-white/96 py-1.5 pl-4 pr-1.5 text-xs text-neutral-900 shadow-[0_12px_36px_rgba(0,0,0,0.28)] backdrop-blur-xl">
        <span className="hidden font-medium text-neutral-600 sm:inline">
          {m.areaCrop.title}
        </span>

        <span className="hidden h-4 w-px bg-black/10 sm:inline-block" />

        <button
          type="button"
          onClick={() => setDrawMode((v) => !v)}
          title={m.areaCrop.subtitle}
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 font-medium transition ${
            drawMode
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-neutral-700 hover:bg-black/6'
          }`}
        >
          <Crop className="h-3.5 w-3.5" />
          <span>{m.deconstruct.area}</span>
        </button>

        {isCustomResized && (
          <button
            type="button"
            onClick={handleResetBox}
            title={m.common.reset}
            className="rounded-full p-1.5 text-neutral-500 hover:bg-black/6 hover:text-neutral-900"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        )}

        <button
          type="button"
          disabled={applying}
          onClick={onCancel}
          className="rounded-full px-3 py-1.5 font-medium text-neutral-600 transition hover:bg-black/6 hover:text-neutral-950 disabled:opacity-50"
        >
          {m.common.cancel}
        </button>

        <button
          type="button"
          disabled={applying}
          onClick={handleApplyClick}
          className="inline-flex items-center gap-1.5 rounded-full bg-neutral-950 px-4 py-1.5 font-semibold text-white transition hover:bg-neutral-800 disabled:opacity-70"
        >
          {applying ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>{progressText || m.areaCrop.rebuilding}</span>
            </>
          ) : (
            <>
              <Layers className="h-3.5 w-3.5" />
              <span>{m.areaCrop.apply}</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
