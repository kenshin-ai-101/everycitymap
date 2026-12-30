/**
 * [INPUT]: 依赖 lucide-react、@/lib/customStoryPins 的颜色/图标配置与 ../I18nProvider
 * [OUTPUT]: 对外提供 StudioStoryPinsPanel，提供自由打点、地图中心落钉、旅程连线开关、纪念卡片编辑与一键进入 3D 沙盘空间标注入口
 * [POS]: components/studio 的自定义地标钉与旅程故事线侧边面板，由 StudioWorkspace 挂载
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import {
  ArrowDown,
  ArrowUp,
  Box,
  Crosshair,
  MapPinPlus,
  MousePointerClick,
  Trash2,
  X,
} from 'lucide-react';
import {
  STORY_PIN_COLORS,
  STORY_PIN_ICON_SYMBOLS,
  STORY_PIN_ICONS,
  STORY_PIN_MAX,
  type CustomStoryPin,
} from '@/lib/customStoryPins';
import { useI18n } from '../I18nProvider';

export interface StudioStoryPinsPanelProps {
  pins: CustomStoryPin[];
  showJourneyLine: boolean;
  pinPlacementMode: boolean;
  isDarkUi: boolean;
  onTogglePlacementMode: () => void;
  onDropAtCenter: () => void;
  onToggleJourneyLine: () => void;
  onUpdatePin: (id: string, patch: Partial<Omit<CustomStoryPin, 'id'>>) => void;
  onDeletePin: (id: string) => void;
  onMovePin: (id: string, dir: -1 | 1) => void;
  onFlyToPin: (pin: CustomStoryPin) => void;
  onOpen3dSlab: () => void;
  onClose: () => void;
}

export function StudioStoryPinsPanel({
  pins,
  showJourneyLine,
  pinPlacementMode,
  isDarkUi,
  onTogglePlacementMode,
  onDropAtCenter,
  onToggleJourneyLine,
  onUpdatePin,
  onDeletePin,
  onMovePin,
  onFlyToPin,
  onOpen3dSlab,
  onClose,
}: StudioStoryPinsPanelProps) {
  const { m } = useI18n();
  const atLimit = pins.length >= STORY_PIN_MAX;

  const inputCls = isDarkUi
    ? 'w-full rounded-lg border border-white/12 bg-white/6 px-2.5 py-1.5 text-[11px] text-white placeholder:text-white/35 focus:border-white/35 focus:outline-none'
    : 'w-full rounded-lg border border-black/10 bg-black/[0.03] px-2.5 py-1.5 text-[11px] text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900/35 focus:outline-none';

  return (
    <div data-testid="story-pins-panel">
      <div
        className={`sticky -top-4 z-10 -mx-4 -mt-4 mb-3 flex items-center justify-between border-b px-4 pt-4 pb-2.5 backdrop-blur-xl ${
          isDarkUi ? 'border-white/10 bg-[#12161f]/95' : 'border-black/6 bg-white/95'
        }`}
      >
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold">{m.studio.pinsTitle}</h2>
          {pins.length > 0 && (
            <span
              className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                isDarkUi ? 'bg-white/12 text-white/85' : 'bg-black/8 text-neutral-700'
              }`}
            >
              {pins.length}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={m.common.close}
          className="rounded-lg p-1 opacity-60 hover:bg-current/10 hover:opacity-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Placement action buttons */}
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          disabled={atLimit}
          data-testid="toggle-pin-drop-mode"
          onClick={onTogglePlacementMode}
          className={`flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-[11px] font-semibold transition disabled:opacity-40 ${
            pinPlacementMode
              ? 'border-rose-500 bg-rose-500 text-white shadow-sm'
              : isDarkUi
                ? 'border-white/15 bg-white/8 text-white hover:bg-white/15'
                : 'border-black/10 bg-black/[0.04] text-neutral-900 hover:bg-black/8'
          }`}
        >
          <MousePointerClick className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{m.studio.pinsDropMode}</span>
        </button>

        <button
          type="button"
          disabled={atLimit}
          data-testid="drop-center-pin-btn"
          onClick={onDropAtCenter}
          className={`flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 text-[11px] font-semibold transition disabled:opacity-40 ${
            isDarkUi
              ? 'border-white/15 bg-white/8 text-white hover:bg-white/15'
              : 'border-black/10 bg-black/[0.04] text-neutral-900 hover:bg-black/8'
          }`}
        >
          <MapPinPlus className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{m.studio.pinsDropCenter}</span>
        </button>
      </div>

      {/* Journey line toggle */}
      <div
        className={`mt-2.5 flex items-center justify-between rounded-xl border px-3 py-2 ${
          isDarkUi ? 'border-white/10 bg-white/[0.04]' : 'border-black/8 bg-black/[0.025]'
        }`}
      >
        <span className="text-[11px] font-medium">{m.studio.pinsJourneyLine}</span>
        <button
          type="button"
          role="switch"
          data-testid="journey-line-toggle"
          aria-checked={showJourneyLine}
          onClick={onToggleJourneyLine}
          className={`relative inline-flex h-[18px] w-8 shrink-0 items-center rounded-full transition-colors ${
            showJourneyLine
              ? isDarkUi
                ? 'bg-white'
                : 'bg-neutral-950'
              : isDarkUi
                ? 'bg-white/20'
                : 'bg-neutral-300'
          }`}
        >
          <span
            className={`inline-block h-3.5 w-3.5 rounded-full transition-transform ${
              isDarkUi ? 'bg-neutral-950' : 'bg-white'
            } ${showJourneyLine ? 'translate-x-[15px]' : 'translate-x-[2px]'}`}
          />
        </button>
      </div>

      {/* Pin items list */}
      <div data-testid="story-pins-list" className="mt-3 space-y-2.5">
        {pins.length === 0 ? (
          <div
            className={`rounded-xl border border-dashed p-3.5 text-center text-[11px] leading-relaxed ${
              isDarkUi
                ? 'border-white/15 text-white/60'
                : 'border-black/15 text-neutral-500'
            }`}
          >
            {m.studio.pinsEmpty}
          </div>
        ) : (
          pins.map((pin, idx) => (
            <div
              key={pin.id}
              data-testid="story-pin-item"
              className={`rounded-xl border p-2.5 ${
                isDarkUi
                  ? 'border-white/12 bg-white/[0.04]'
                  : 'border-black/8 bg-black/[0.02]'
              }`}
            >
              <div className="mb-2 flex items-center justify-between gap-1.5">
                <button
                  type="button"
                  onClick={() => onFlyToPin(pin)}
                  title={`${pin.lat.toFixed(4)}, ${pin.lng.toFixed(4)}`}
                  className="flex min-w-0 items-center gap-1.5 text-left"
                >
                  <span
                    className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white shadow-sm"
                    style={{ backgroundColor: pin.color }}
                  >
                    {pin.icon === 'pin' ? idx + 1 : STORY_PIN_ICON_SYMBOLS[pin.icon]}
                  </span>
                  <span className="truncate font-mono text-[10px] opacity-60">
                    {pin.lat.toFixed(3)}, {pin.lng.toFixed(3)}
                  </span>
                </button>
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => onFlyToPin(pin)}
                    className="rounded p-1 opacity-60 hover:bg-current/10 hover:opacity-100"
                    aria-label="Center pin"
                  >
                    <Crosshair className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => onMovePin(pin.id, -1)}
                    className="rounded p-1 opacity-60 hover:bg-current/10 hover:opacity-100 disabled:opacity-25"
                    aria-label="Move up"
                  >
                    <ArrowUp className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === pins.length - 1}
                    onClick={() => onMovePin(pin.id, 1)}
                    className="rounded p-1 opacity-60 hover:bg-current/10 hover:opacity-100 disabled:opacity-25"
                    aria-label="Move down"
                  >
                    <ArrowDown className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    data-testid="delete-story-pin-btn"
                    onClick={() => onDeletePin(pin.id)}
                    className="rounded p-1 text-rose-500 opacity-75 hover:bg-rose-500/15 hover:opacity-100"
                    aria-label={m.common.remove}
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <input
                  type="text"
                  data-testid="story-pin-title-input"
                  value={pin.title}
                  onChange={(e) => onUpdatePin(pin.id, { title: e.target.value })}
                  placeholder={m.studio.pinsTitlePlaceholder}
                  className={inputCls}
                />
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="text"
                    data-testid="story-pin-date-input"
                    value={pin.date}
                    onChange={(e) => onUpdatePin(pin.id, { date: e.target.value })}
                    placeholder={m.studio.pinsDatePlaceholder}
                    className={inputCls}
                  />
                  <div className="flex items-center justify-between gap-0.5 rounded-lg border border-current/10 px-1 py-0.5">
                    {STORY_PIN_ICONS.map((iconId) => (
                      <button
                        key={iconId}
                        type="button"
                        onClick={() => onUpdatePin(pin.id, { icon: iconId })}
                        className={`flex h-5 w-5 items-center justify-center rounded text-[10px] transition ${
                          pin.icon === iconId
                            ? isDarkUi
                              ? 'bg-white text-neutral-950'
                              : 'bg-neutral-950 text-white'
                            : 'opacity-55 hover:opacity-100'
                        }`}
                      >
                        {STORY_PIN_ICON_SYMBOLS[iconId]}
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  type="text"
                  data-testid="story-pin-note-input"
                  value={pin.note}
                  onChange={(e) => onUpdatePin(pin.id, { note: e.target.value })}
                  placeholder={m.studio.pinsNotePlaceholder}
                  className={inputCls}
                />
                <div className="flex items-center gap-1.5 pt-0.5">
                  {STORY_PIN_COLORS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => onUpdatePin(pin.id, { color: hex })}
                      style={{ backgroundColor: hex }}
                      aria-label={hex}
                      className={`h-4 w-4 rounded-full border transition-transform ${
                        pin.color === hex
                          ? 'scale-115 border-white ring-2 ring-current/40'
                          : 'border-white/40 opacity-75 hover:opacity-100'
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Direct launch to 3D Paper Slab with user's custom landmarks */}
      {pins.length > 0 && (
        <button
          type="button"
          data-testid="pins-open-3d-btn"
          onClick={onOpen3dSlab}
          className={`mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-[11px] font-semibold transition ${
            isDarkUi
              ? 'bg-white text-neutral-950 hover:bg-neutral-200'
              : 'bg-neutral-950 text-white hover:bg-neutral-800'
          }`}
        >
          <Box className="h-3.5 w-3.5" />
          <span>{m.studio.pinsOpen3d}</span>
        </button>
      )}
    </div>
  );
}
