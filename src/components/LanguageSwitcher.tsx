/**
 * [INPUT]: 依赖 @/lib/i18n/runtime 的 LOCALE_OPTIONS 与 ./I18nProvider 的 useI18n
 * [OUTPUT]: 导出 LanguageSwitcher，以 header / pill / dock 三种形态提供 8 语言切换下拉
 * [POS]: components 中唯一调用 setLocale 的交互入口，挂载于 SiteHeader、StudioWorkspace 与 DeconstructView
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Globe } from 'lucide-react';
import { LOCALE_OPTIONS } from '@/lib/i18n/runtime';
import { useI18n } from './I18nProvider';

interface LanguageSwitcherProps {
  /** header: site navbar pill; pill: floating frosted glass pill (3D/Studio); dock: compact square dock button */
  variant?: 'header' | 'pill' | 'dock';
  dark?: boolean;
  align?: 'left' | 'right';
  menuDirection?: 'down' | 'up';
  className?: string;
}

export function LanguageSwitcher({
  variant = 'header',
  dark = false,
  align = 'right',
  menuDirection = 'down',
  className = '',
}: LanguageSwitcherProps) {
  const { locale, localeOption, setLocale, m } = useI18n();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const triggerClass =
    variant === 'dock'
      ? `flex h-9 w-9 items-center justify-center rounded-xl transition-colors ${
          open
            ? dark
              ? 'bg-white/20 text-white'
              : 'bg-black/10 text-neutral-950'
            : dark
              ? 'text-white/80 hover:bg-white/12 hover:text-white'
              : 'text-neutral-700 hover:bg-black/7 hover:text-neutral-950'
        }`
      : variant === 'pill'
        ? `inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition hover:scale-[1.01] ${
            dark
              ? 'border border-white/15 bg-[#151922]/85 text-white shadow-xl backdrop-blur-xl'
              : 'border border-black/8 bg-white/90 text-neutral-900 shadow-[0_6px_26px_rgba(15,23,42,0.10)] backdrop-blur-xl'
          }`
        : `inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-medium transition ${
            dark
              ? 'border border-white/15 bg-white/8 text-white/90 hover:bg-white/16 hover:text-white'
              : 'border border-black/10 bg-black/[0.035] text-neutral-700 hover:bg-black/[0.08] hover:text-neutral-950'
          }`;

  const menuPosition =
    variant === 'dock'
      ? 'left-12 bottom-0'
      : `${menuDirection === 'up' ? 'bottom-full mb-2' : 'top-full mt-2'} ${
          align === 'left' ? 'left-0' : 'right-0'
        }`;

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${m.common.language}: ${localeOption.label}`}
        title={`${m.common.language}: ${localeOption.label}`}
        data-testid="language-switcher-trigger"
        className={triggerClass}
      >
        <Globe className={variant === 'dock' ? 'h-[17px] w-[17px]' : 'h-3.5 w-3.5 opacity-80'} strokeWidth={1.85} />
        {variant !== 'dock' && (
          <>
            <span className="hidden sm:inline">{localeOption.label}</span>
            <span className="sm:hidden">{localeOption.shortLabel}</span>
            <ChevronDown
              className={`h-3 w-3 opacity-60 transition-transform ${
                open ? 'rotate-180' : ''
              }`}
            />
          </>
        )}
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={m.common.language}
          data-testid="language-switcher-menu"
          className={`absolute z-50 w-[172px] rounded-2xl p-1.5 shadow-2xl backdrop-blur-2xl ${menuPosition} ${
            dark
              ? 'border border-white/15 bg-[#161a23]/96 text-white'
              : 'border border-black/10 bg-white/98 text-neutral-900'
          }`}
        >
          {LOCALE_OPTIONS.map((opt) => {
            const active = opt.code === locale;
            return (
              <button
                key={opt.code}
                type="button"
                role="option"
                aria-selected={active}
                data-locale-option={opt.code}
                onClick={() => {
                  setLocale(opt.code);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition ${
                  active
                    ? dark
                      ? 'bg-white/16 font-semibold text-white'
                      : 'bg-neutral-950 font-semibold text-white'
                    : dark
                      ? 'text-white/80 hover:bg-white/10 hover:text-white'
                      : 'text-neutral-700 hover:bg-neutral-100 hover:text-neutral-950'
                }`}
              >
                <span className="flex items-center gap-2 truncate">
                  <span
                    className={`inline-flex h-5 w-6 shrink-0 items-center justify-center rounded-md font-mono text-[10px] font-semibold ${
                      active
                        ? dark
                          ? 'bg-white/20 text-white'
                          : 'bg-white/18 text-white'
                        : dark
                          ? 'bg-white/8 text-white/65'
                          : 'bg-neutral-100 text-neutral-500'
                    }`}
                  >
                    {opt.shortLabel}
                  </span>
                  <span className="truncate">{opt.label}</span>
                </span>
                {active && <Check className="h-3.5 w-3.5 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
