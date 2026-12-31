/**
 * [INPUT]: 依赖 next/link、lucide-react、./SiteHeader、./ThemeSwatch、./I18nProvider、@/lib/themes 与 @/lib/types
 * [OUTPUT]: 导出 CityGuideWorkshops 与 CityGuideClient，渲染单个策展城市的四大工坊直达矩阵、22 主题、坐标与 8 层城市剖面指南交互页
 * [POS]: components 的城市指南客户端主体，由 app/city/[slug]/page.tsx 服务端注入静态城市与预编码工坊直达链接
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import Link from 'next/link';
import { ArrowRight, Columns3, Layers, Palette, SplitSquareHorizontal, Sparkles } from 'lucide-react';
import { SiteHeader } from '@/components/SiteHeader';
import { ThemeSwatch } from '@/components/ThemeSwatch';
import { useI18n } from '@/components/I18nProvider';
import { DECONSTRUCT_LAYERS, THEMES, getTheme } from '@/lib/themes';
import type { City, ThemeId } from '@/lib/types';

export interface CityGuideWorkshops {
  compareHref: string;
  ribbonHref: string;
  triptychHref: string;
  deconstructHref: string;
  partner1Name: string;
  partner2Name: string;
  ribbonThemes: ThemeId[];
  hasHistoricalPilot: boolean;
}

function formatCoordinates(lat: number, lng: number): string {
  const latDir = lat >= 0 ? 'N' : 'S';
  const lngDir = lng >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(4)}° ${latDir} · ${Math.abs(lng).toFixed(4)}° ${lngDir}`;
}

export function CityGuideClient({
  city,
  workshops,
}: {
  city: City;
  workshops: CityGuideWorkshops;
}) {
  const { m, fmt } = useI18n();
  const recThemeMeta = m.themes[city.recommendedTheme];

  return (
    <div className="min-h-screen bg-[#fcfcfc] text-neutral-950">
      <SiteHeader />

      <main className="mx-auto max-w-5xl px-6 py-14 sm:px-10">
        {/* Top Hero */}
        <div className="border-b border-black/8 pb-12">
          <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-neutral-500 uppercase">
            <span>{city.country}</span>
            <span>·</span>
            <span>{m.continents[city.continent]}</span>
            <span>·</span>
            <span className="font-mono font-normal">
              {formatCoordinates(city.lat, city.lng)}
            </span>
          </div>

          <h1 className="mt-3 font-serif text-4xl font-black tracking-tight sm:text-6xl">
            {fmt(m.cityGuide.createCustomMap, { city: city.name })}
          </h1>

          {city.nativeName !== city.name && (
            <div className="mt-2 font-serif text-2xl text-neutral-400">
              {city.nativeName}
            </div>
          )}

          <p className="mt-5 max-w-2xl text-base leading-relaxed text-neutral-600">
            {city.editorialNote ??
              fmt(m.cityGuide.defaultDescription, {
                city: city.name,
                tagline: city.tagline,
              })}
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link
              href={`/studio/${city.slug}?theme=${city.recommendedTheme}`}
              className="inline-flex items-center gap-2 rounded-full bg-neutral-950 px-6 py-3 text-sm font-semibold text-white transition hover:bg-neutral-800"
            >
              <span>{fmt(m.cityGuide.customizeInStudio, { city: city.name })}</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href={workshops.deconstructHref}
              className="inline-flex items-center gap-2 rounded-full border border-black/15 bg-white px-5 py-3 text-sm font-semibold text-neutral-900 transition hover:border-black/40"
            >
              <Layers className="h-4 w-4" />
              <span>{m.cityGuide.deconstructLayers}</span>
            </Link>
          </div>
        </div>

        {/* High-Conversion 4-Workshop Instant Matrix */}
        <section
          data-testid="city-guide-workshop-matrix"
          className="border-b border-black/8 py-12"
        >
          <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-neutral-500 uppercase">
            <Sparkles className="h-3.5 w-3.5" />
            <span>{m.cityGuide.workshopsKicker}</span>
          </div>
          <h2 className="mt-2 font-serif text-2xl font-bold">
            {fmt(m.cityGuide.workshopsTitle, { city: city.name })}
          </h2>

          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Link
              href={workshops.compareHref}
              data-testid="guide-launch-compare"
              className="group flex flex-col justify-between rounded-2xl border border-black/10 bg-white p-5 transition hover:border-neutral-950 hover:shadow-md"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-neutral-950/6 px-2.5 py-1 text-[11px] font-semibold text-neutral-800">
                    <SplitSquareHorizontal className="h-3.5 w-3.5" />
                    <span>{city.name} vs {workshops.partner1Name}</span>
                  </span>
                  <ArrowRight className="h-4 w-4 text-neutral-400 transition-transform group-hover:translate-x-0.5 group-hover:text-neutral-950" />
                </div>
                <h3 className="mt-3 font-serif text-lg font-bold">
                  {m.cityGuide.workshopCompareTitle}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-neutral-600">
                  {fmt(m.cityGuide.workshopCompareDesc, {
                    city: city.name,
                    partner: workshops.partner1Name,
                  })}
                </p>
              </div>
            </Link>

            <Link
              href={workshops.ribbonHref}
              data-testid="guide-launch-ribbon"
              className="group flex flex-col justify-between rounded-2xl border border-black/10 bg-white p-5 transition hover:border-neutral-950 hover:shadow-md"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5">
                    {workshops.ribbonThemes.map((tId) => (
                      <span
                        key={tId}
                        className="h-3.5 w-5 rounded-sm ring-1 ring-black/15"
                        style={{ backgroundColor: getTheme(tId).palette.background }}
                      />
                    ))}
                  </span>
                  <ArrowRight className="h-4 w-4 text-neutral-400 transition-transform group-hover:translate-x-0.5 group-hover:text-neutral-950" />
                </div>
                <h3 className="mt-3 font-serif text-lg font-bold">
                  {m.cityGuide.workshopRibbonTitle}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-neutral-600">
                  {fmt(m.cityGuide.workshopRibbonDesc, { city: city.name })}
                </p>
              </div>
            </Link>

            <Link
              href={workshops.triptychHref}
              data-testid="guide-launch-triptych"
              className="group flex flex-col justify-between rounded-2xl border border-black/10 bg-white p-5 transition hover:border-neutral-950 hover:shadow-md"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-neutral-950/6 px-2.5 py-1 text-[11px] font-semibold text-neutral-800">
                    <Columns3 className="h-3.5 w-3.5" />
                    <span>
                      {city.name} · {workshops.partner1Name} · {workshops.partner2Name}
                    </span>
                  </span>
                  <ArrowRight className="h-4 w-4 text-neutral-400 transition-transform group-hover:translate-x-0.5 group-hover:text-neutral-950" />
                </div>
                <h3 className="mt-3 font-serif text-lg font-bold">
                  {m.cityGuide.workshopTriptychTitle}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-neutral-600">
                  {fmt(m.cityGuide.workshopTriptychDesc, {
                    city: city.name,
                    partner1: workshops.partner1Name,
                    partner2: workshops.partner2Name,
                  })}
                </p>
              </div>
            </Link>

            <Link
              href={workshops.deconstructHref}
              data-testid="guide-launch-3d"
              className="group flex flex-col justify-between rounded-2xl border border-black/10 bg-white p-5 transition hover:border-neutral-950 hover:shadow-md"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-neutral-950/6 px-2.5 py-1 text-[11px] font-semibold text-neutral-800">
                    <Layers className="h-3.5 w-3.5" />
                    <span>
                      {workshops.hasHistoricalPilot ? '3D Slab · Historical' : '8 Layers · 30m DEM'}
                    </span>
                  </span>
                  <ArrowRight className="h-4 w-4 text-neutral-400 transition-transform group-hover:translate-x-0.5 group-hover:text-neutral-950" />
                </div>
                <h3 className="mt-3 font-serif text-lg font-bold">
                  {m.cityGuide.workshop3dTitle}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-neutral-600">
                  {fmt(m.cityGuide.workshop3dDesc, { city: city.name })}
                </p>
              </div>
            </Link>
          </div>
        </section>

        {/* 8 Styles Quick Launcher */}
        <section className="border-b border-black/8 py-12">
          <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-neutral-500 uppercase">
            <Palette className="h-3.5 w-3.5" />
            <span>{m.cityGuide.themesKicker}</span>
          </div>
          <h2 className="mt-2 font-serif text-2xl font-bold">
            {fmt(m.cityGuide.openIn8Styles, { city: city.name })}
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-neutral-600">
            {m.cityGuide.recommendedStart}{' '}
            <strong className="text-neutral-950">{recThemeMeta.name}</strong> (
            {recThemeMeta.subtitle}). {fmt(m.cityGuide.clickAnyTheme, { city: city.name })}
          </p>

          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {THEMES.map((t) => {
              const tm = m.themes[t.id];
              return (
                <Link
                  key={t.id}
                  href={`/studio/${city.slug}?theme=${t.id}`}
                  className="group flex items-center gap-3 rounded-2xl border border-black/10 bg-white p-3.5 transition hover:border-neutral-950 hover:shadow-sm"
                >
                  <ThemeSwatch themeId={t.id} size="md" />
                  <div className="min-w-0">
                    <div className="truncate text-xs font-bold">{tm.name}</div>
                    <div className="truncate text-[11px] text-neutral-500">
                      {tm.subtitle}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        {/* City Characteristics (when available) */}
        {city.characteristics && (
          <section className="border-b border-black/8 py-12">
            <div className="text-xs font-semibold tracking-wider text-neutral-500 uppercase">
              {m.cityGuide.characteristicsKicker}
            </div>
            <h2 className="mt-2 font-serif text-2xl font-bold">
              {fmt(m.cityGuide.characteristicsTitle, { city: city.name })}
            </h2>
            <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
              {[
                [m.cityGuide.primaryForm, ...city.characteristics.primaryForm],
                [m.cityGuide.streetRhythm, ...city.characteristics.streetRhythm],
                [m.cityGuide.bestAnchor, ...city.characteristics.bestAnchor],
              ].map(([kicker, title, desc]) => (
                <div
                  key={kicker}
                  className="rounded-2xl border border-black/8 bg-white p-5"
                >
                  <div className="text-[11px] font-semibold tracking-wider text-neutral-400 uppercase">
                    {kicker}
                  </div>
                  <div className="mt-1.5 font-serif text-lg font-bold">
                    {title}
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-neutral-600">
                    {desc}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* City section promo */}
        <section className="py-12">
          <div className="text-xs font-semibold tracking-wider text-neutral-500 uppercase">
            {m.cityGuide.deconstructKicker}
          </div>
          <h2 className="mt-2 font-serif text-2xl font-bold">
            {fmt(m.cityGuide.deconstructTitle, { city: city.name })}
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-neutral-600">
            {fmt(m.cityGuide.deconstructDesc, { city: city.name })}
          </p>

          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {DECONSTRUCT_LAYERS.map((layer) => {
              const lm = m.strata[layer.id];
              return (
                <div
                  key={layer.id}
                  className="rounded-2xl border border-black/8 bg-white p-4"
                >
                  <div className="flex items-center gap-2 text-xs font-bold">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: layer.dotColor }}
                    />
                    <span className="font-mono text-neutral-400">
                      {layer.index}
                    </span>
                    <span>{lm.name}</span>
                  </div>
                  <p className="mt-1 text-xs text-neutral-500">
                    {lm.description}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="mt-7">
            <Link
              href={workshops.deconstructHref}
              className="inline-flex items-center gap-2 rounded-full bg-neutral-950 px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-neutral-800"
            >
              <span>{fmt(m.cityGuide.openInDeconstruct, { city: city.name })}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
