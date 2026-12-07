import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowRight, Layers, Palette } from 'lucide-react';
import { SiteHeader } from '@/components/SiteHeader';
import { ThemeSwatch } from '@/components/ThemeSwatch';
import { CURATED_CITIES, getCityBySlug } from '@/lib/cities';
import { DECONSTRUCT_LAYERS, getTheme, THEMES } from '@/lib/themes';

function formatCoordinates(lat: number, lng: number): string {
  const latDir = lat >= 0 ? 'N' : 'S';
  const lngDir = lng >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(4)}° ${latDir} · ${Math.abs(lng).toFixed(4)}° ${lngDir}`;
}

export function generateStaticParams() {
  return CURATED_CITIES.map((c) => ({ slug: c.slug }));
}

export default async function CityGuidePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const city = getCityBySlug(slug);
  if (!city) notFound();

  const recTheme = getTheme(city.recommendedTheme);

  return (
    <div className="min-h-screen bg-[#fcfcfc] text-neutral-950">
      <SiteHeader />

      <main className="mx-auto max-w-5xl px-6 py-14 sm:px-10">
        {/* Top Hero */}
        <div className="border-b border-black/8 pb-12">
          <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-neutral-500 uppercase">
            <span>{city.country}</span>
            <span>·</span>
            <span>{city.continent}</span>
            <span>·</span>
            <span className="font-mono font-normal">
              {formatCoordinates(city.lat, city.lng)}
            </span>
          </div>

          <h1 className="mt-3 font-serif text-4xl font-black tracking-tight sm:text-6xl">
            Create a custom {city.name} map.
          </h1>

          {city.nativeName !== city.name && (
            <div className="mt-2 font-serif text-2xl text-neutral-400">
              {city.nativeName}
            </div>
          )}

          <p className="mt-5 max-w-2xl text-base leading-relaxed text-neutral-600">
            {city.editorialNote ??
              `Explore ${city.name} (${city.tagline.toLowerCase()}) in 2D or 3D, switch freely across eight gallery-grade cartographic themes, isolate six urban layers, and export print-ready PNG posters directly in your browser.`}
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link
              href={`/studio/${city.slug}?theme=${city.recommendedTheme}`}
              className="inline-flex items-center gap-2 rounded-full bg-neutral-950 px-6 py-3 text-sm font-semibold text-white transition hover:bg-neutral-800"
            >
              <span>Customize {city.name} in Studio</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href={`/studio/${city.slug}?theme=${city.recommendedTheme}&deconstruct=1`}
              className="inline-flex items-center gap-2 rounded-full border border-black/15 bg-white px-5 py-3 text-sm font-semibold text-neutral-900 transition hover:border-black/40"
            >
              <Layers className="h-4 w-4" />
              <span>6-Layer Deconstruct</span>
            </Link>
          </div>
        </div>

        {/* 8 Styles Quick Launcher */}
        <section className="border-b border-black/8 py-12">
          <div className="flex items-center gap-2 text-xs font-semibold tracking-wider text-neutral-500 uppercase">
            <Palette className="h-3.5 w-3.5" />
            <span>00 · Eight signature themes</span>
          </div>
          <h2 className="mt-2 font-serif text-2xl font-bold">
            Open {city.name} in any of 8 styles
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-neutral-600">
            Recommended starting point:{' '}
            <strong className="text-neutral-950">{recTheme.name}</strong> ({recTheme.subtitle}). Click any theme below to launch {city.name} straight into Studio.
          </p>

          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {THEMES.map((t) => (
              <Link
                key={t.id}
                href={`/studio/${city.slug}?theme=${t.id}`}
                className="group flex items-center gap-3 rounded-2xl border border-black/10 bg-white p-3.5 transition hover:border-neutral-950 hover:shadow-sm"
              >
                <ThemeSwatch themeId={t.id} size="md" />
                <div className="min-w-0">
                  <div className="truncate text-xs font-bold">{t.name}</div>
                  <div className="truncate text-[11px] text-neutral-500">
                    {t.subtitle}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* City Characteristics (when available) */}
        {city.characteristics && (
          <section className="border-b border-black/8 py-12">
            <div className="text-xs font-semibold tracking-wider text-neutral-500 uppercase">
              01 · City map characteristics
            </div>
            <h2 className="mt-2 font-serif text-2xl font-bold">
              Three decisions that make {city.name} recognizable before a label is added.
            </h2>
            <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
              {[
                ['Primary form', ...city.characteristics.primaryForm],
                ['Street rhythm', ...city.characteristics.streetRhythm],
                ['Best anchor', ...city.characteristics.bestAnchor],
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

        {/* 6-Layer Deconstruct Promo */}
        <section className="py-12">
          <div className="text-xs font-semibold tracking-wider text-neutral-500 uppercase">
            02 · Deconstruct · 6-Layer Map Anatomy
          </div>
          <h2 className="mt-2 font-serif text-2xl font-bold">
            Split {city.name} into 6 separate map layers
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-neutral-600">
            Peel {city.name} into an interactive 3D exploded stack, Cascade view, or Unfold 6 sheet — and export all six registered PNG plates in a ZIP pack for Figma, Photoshop, or framed wall art.
          </p>

          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {DECONSTRUCT_LAYERS.map((layer) => (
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
                  <span>{layer.name}</span>
                </div>
                <p className="mt-1 text-xs text-neutral-500">
                  {layer.description}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-7">
            <Link
              href={`/studio/${city.slug}?theme=${city.recommendedTheme}&deconstruct=1`}
              className="inline-flex items-center gap-2 rounded-full bg-neutral-950 px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-neutral-800"
            >
              <span>Open {city.name} in 6-Layer Deconstruct</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
