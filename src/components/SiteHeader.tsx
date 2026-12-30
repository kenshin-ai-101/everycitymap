/**
 * [INPUT]: 依赖 next/link、lucide-react、./BrandMark、./I18nProvider 与 ./LanguageSwitcher
 * [OUTPUT]: 导出 SiteHeader，提供首页/目录/指南/工具页共享顶部导航与语言切换入口
 * [POS]: components 的站级顶栏，覆盖除全屏 Studio 与 DeconstructView 外的全部页面
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import Link from 'next/link';
import { Compass, Dices, Layers, Ruler } from 'lucide-react';
import { BrandLockup } from './BrandMark';
import { useI18n } from './I18nProvider';
import { LanguageSwitcher } from './LanguageSwitcher';

interface SiteHeaderProps {
  overlay?: boolean;
  dark?: boolean;
}

export function SiteHeader({ overlay = false, dark = false }: SiteHeaderProps) {
  const { m } = useI18n();
  const linkClass = dark
    ? 'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-white/85 hover:bg-white/10 hover:text-white transition-colors'
    : 'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-neutral-800 hover:bg-black/6 hover:text-neutral-950 transition-colors';

  return (
    <header
      className={
        overlay
          ? 'pointer-events-auto flex items-center justify-between px-6 py-5 sm:px-9'
          : `sticky top-0 z-30 flex items-center justify-between border-b px-6 py-4 backdrop-blur-xl sm:px-9 ${
              dark
                ? 'border-white/10 bg-[#0d1015]/85 text-white'
                : 'border-black/8 bg-white/85 text-neutral-950'
            }`
      }
    >
      <Link href="/" aria-label="EveryCityMap home" className="shrink-0">
        <BrandLockup inverted={dark} />
      </Link>

      <nav
        aria-label="Primary navigation"
        className={`flex items-center gap-1 sm:gap-1.5 ${
          overlay
            ? dark
              ? 'rounded-full border border-white/15 bg-black/45 px-2 py-1 backdrop-blur-xl shadow-sm'
              : 'rounded-full border border-white/70 bg-white/72 px-2 py-1 backdrop-blur-xl shadow-sm'
            : ''
        }`}
      >
        <Link href="/random" className={linkClass}>
          <Dices className="h-3.5 w-3.5" strokeWidth={1.7} />
          <span>{m.nav.surpriseMe}</span>
        </Link>
        <Link href="/cities" className={linkClass}>
          <Compass className="h-3.5 w-3.5" strokeWidth={1.7} />
          <span>{m.nav.explore}</span>
        </Link>
        <Link href="/studio/shanghai?deconstruct=1" className={linkClass}>
          <Layers className="h-3.5 w-3.5" strokeWidth={1.7} />
          <span className="hidden sm:inline">{m.common.cityLayers}</span>
        </Link>
        <Link href="/tools/print-size-calculator" className={linkClass}>
          <Ruler className="h-3.5 w-3.5" strokeWidth={1.7} />
          <span className="hidden md:inline">{m.nav.printCalculator}</span>
        </Link>
        <span className={`mx-0.5 h-4 w-px ${dark ? 'bg-white/15' : 'bg-black/12'}`} />
        <LanguageSwitcher variant="header" dark={dark} align="right" />
      </nav>
    </header>
  );
}
