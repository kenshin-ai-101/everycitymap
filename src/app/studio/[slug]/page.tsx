/**
 * [INPUT]: 依赖 next、@/components/StudioWorkspace、@/lib/cities 与 @/lib/ogCardModel
 * [OUTPUT]: 导出 generateMetadata（按城市与主题生成动态 /api/og 社交预览卡）与默认 StudioCityPage
 * [POS]: app/studio/[slug] 路由入口，驱动指定城市与分享链接的地图工作台加载
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { Metadata } from 'next';
import { StudioWorkspace } from '@/components/StudioWorkspace';
import { getCityBySlug } from '@/lib/cities';
import { buildOgImageUrl, resolveOgCardModel } from '@/lib/ogCardModel';
import type { CompareMode, DeconstructLayout, PlateMaskShape, SectionAxisId } from '@/lib/types';

interface StudioPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{
    theme?: string;
    mode?: string;
    cities?: string;
    themes?: string;
    angle?: string;
    mat?: string;
    cm?: string;
    rtheme?: string;
    rcity?: string;
    rname?: string;
    split?: string;
    layout?: string;
    axis?: string;
    mask?: string;
    title?: string;
    panel?: string;
    deconstruct?: string;
    lat?: string;
    lng?: string;
    name?: string;
    country?: string;
    poi?: string;
  }>;
}

export async function generateMetadata({
  params,
  searchParams,
}: StudioPageProps): Promise<Metadata> {
  const { slug } = await params;
  const query = await searchParams;
  const curated = getCityBySlug(slug);
  const label =
    query.name?.trim() ||
    curated?.name ||
    decodeURIComponent(slug).replace(/[-_]+/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase());

  const canonicalPath = `/studio/${curated?.slug ?? encodeURIComponent(slug)}`;

  if (query.mode === 'deconstruct' || query.deconstruct === '1') {
    const ogModel = resolveOgCardModel({
      mode: 'deconstruct',
      city: curated?.slug ?? slug,
      theme: query.theme ?? curated?.recommendedTheme,
      layout: query.layout,
      axis: query.axis,
      mask: query.mask,
    });
    const dec = ogModel.deconstruct;
    const ogUrl = buildOgImageUrl({
      mode: 'deconstruct',
      city: curated?.slug ?? slug,
      theme: query.theme ?? curated?.recommendedTheme,
      layout: dec?.layout as DeconstructLayout | undefined,
      axis: dec?.axis as SectionAxisId | undefined,
      mask: dec?.mask as PlateMaskShape | undefined,
    });
    const layoutName = dec?.layoutLabel ?? '3D Terrain Diorama';
    const title = `${label} · ${layoutName} · EveryCityMap`;
    const description = `Explore ${label} as an interactive ${dec?.layerCount ?? 8}-layer ${layoutName} with 30m DEM elevation relief, historical time slider, 8K PNG, and 300 DPI bleed PDF.`;
    return {
      title,
      description,
      alternates: { canonical: canonicalPath },
      openGraph: {
        title,
        description,
        images: [{ url: ogUrl, width: 1200, height: 630, alt: `${label} ${layoutName} 3D section preview` }],
      },
      twitter: {
        card: 'summary_large_image',
        title,
        description,
        images: [ogUrl],
      },
    };
  }

  if (query.mode === 'compare') {
    const compareMode: CompareMode =
      query.cm === 'daynight' || query.cm === 'growth' || query.cm === 'cities'
        ? query.cm
        : 'theme';
    const parsedSplit = Number(query.split);
    const splitPct = Number.isFinite(parsedSplit) ? parsedSplit : undefined;
    const ogModel = resolveOgCardModel({
      mode: 'compare',
      city: curated?.slug ?? slug,
      theme: query.theme ?? curated?.recommendedTheme,
      cm: compareMode,
      rtheme: query.rtheme,
      rcity: query.rcity,
      rname: query.rname,
      split: query.split,
    });
    const ogUrl = buildOgImageUrl({
      mode: 'compare',
      city: curated?.slug ?? slug,
      theme: query.theme ?? curated?.recommendedTheme,
      compareMode,
      rightTheme: query.rtheme,
      rightCity: query.rcity,
      rightName: query.rname,
      splitPct,
    });
    const cmp = ogModel.compare;
    const title =
      compareMode === 'cities' && cmp
        ? `${label} vs ${cmp.rightCity.name} · 1:1 Scale Compare · EveryCityMap`
        : compareMode === 'growth'
          ? `${label} · 1975 vs 2020 Urban Growth Compare · EveryCityMap`
          : compareMode === 'daynight'
            ? `${label} · Day vs Night Map Compare · EveryCityMap`
            : cmp
              ? `${label} · ${cmp.leftCity.themeName} vs ${cmp.rightCity.themeName} Compare · EveryCityMap`
              : `${label} · Split-Screen Map Compare · EveryCityMap`;
    const description = `Interactive split-screen map comparison for ${label}: drag the curtain, compare at 1:1 true scale, and export 4K/8K PNG or 300 DPI bleed PDF.`;
    return {
      title,
      description,
      alternates: { canonical: canonicalPath },
      openGraph: {
        title,
        description,
        images: [{ url: ogUrl, width: 1200, height: 630, alt: `${label} split-screen map comparison` }],
      },
      twitter: {
        card: 'summary_large_image',
        title,
        description,
        images: [ogUrl],
      },
    };
  }

  if (query.mode === 'ribbon') {
    const ribbonThemes = (query.themes ?? 'paper,terracotta,sunset,midnight,noir')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 6);
    const ogUrl = buildOgImageUrl({
      mode: 'ribbon',
      city: curated?.slug ?? slug,
      themes: ribbonThemes,
      angle: query.angle === 'vertical' ? 'vertical' : 'diagonal',
      darkFrame: query.mat === 'dark',
    });
    const title = `${label} · ${Math.max(2, ribbonThemes.length)}-Theme Ribbon Poster · EveryCityMap`;
    const description = `Multi-theme spectrum ribbon map collage of ${label} in 4K offscreen vector quality, room mockup previews, and 300 DPI print PDF.`;
    return {
      title,
      description,
      alternates: { canonical: canonicalPath },
      openGraph: {
        title,
        description,
        images: [{ url: ogUrl, width: 1200, height: 630, alt: `${label} theme ribbon collage` }],
      },
      twitter: {
        card: 'summary_large_image',
        title,
        description,
        images: [ogUrl],
      },
    };
  }

  if (query.mode === 'triptych') {
    const rawCities = (query.cities ?? `${slug},paris,newyork`)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 3);
    const cityLabels = rawCities.map((c) => getCityBySlug(c)?.name ?? c);
    const heading = query.title?.trim() || cityLabels.join(' · ');
    const ogUrl = buildOgImageUrl({
      mode: 'triptych',
      cities: rawCities,
      theme: query.theme ?? curated?.recommendedTheme,
      title: query.title,
    });
    const title = `${heading} · 3-City Triptych · EveryCityMap`;
    const description = `1:1 true-scale 3-city triptych poster featuring ${cityLabels.join(', ')}. Preview in real rooms and export 4K/8K PNG or 300 DPI print PDF.`;
    return {
      title,
      description,
      alternates: { canonical: canonicalPath },
      openGraph: {
        title,
        description,
        images: [{ url: ogUrl, width: 1200, height: 630, alt: `${heading} city triptych preview` }],
      },
      twitter: {
        card: 'summary_large_image',
        title,
        description,
        images: [ogUrl],
      },
    };
  }

  const ogUrl = buildOgImageUrl({
    city: curated?.slug ?? slug,
    theme: query.theme ?? curated?.recommendedTheme,
  });
  const title = `${label} Map Studio · EveryCityMap`;
  const description = `Customize ${label} in 22 map themes, 3D terrain relief, 3-city triptychs, 8K PNG, Vector SVG, and 300 DPI print PDF.`;
  return {
    title,
    description,
    alternates: { canonical: canonicalPath },
    openGraph: {
      title,
      description,
      images: [{ url: ogUrl, width: 1200, height: 630, alt: `${label} custom map preview` }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [ogUrl],
    },
  };
}

export default async function StudioCityPage({
  params,
  searchParams,
}: StudioPageProps) {
  const { slug } = await params;
  const query = await searchParams;
  return <StudioWorkspace initialSlug={slug} initialQuery={query} />;
}
