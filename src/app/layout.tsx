/**
 * [INPUT]: 依赖 next/font/google 字体、@vercel/analytics/next、@vercel/speed-insights/next、@/components/I18nProvider、@/lib/themes 的 DECONSTRUCT_LAYER_COUNT/THEMES、@/lib/ogCardModel 与 ./globals.css
 * [OUTPUT]: 导出站点 metadata（含 OpenGraph / Twitter 动态 /api/og 大图与 PWA 元信息）与默认 RootLayout，挂载全局字体变量、多语言上下文及零 Cookie 生产埋点
 * [POS]: app 根布局，包裹所有 App Router 页面并维持 SSR/CSR 一致水合壳层
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { Metadata } from 'next';
import { Fira_Mono, Merriweather, Open_Sans } from 'next/font/google';
import { Analytics } from '@vercel/analytics/next';
import { SpeedInsights } from '@vercel/speed-insights/next';
import { I18nProvider } from '@/components/I18nProvider';
import { buildOgImageUrl, SITE_URL } from '@/lib/ogCardModel';
import { DECONSTRUCT_LAYER_COUNT, THEMES } from '@/lib/themes';
import './globals.css';

const merriweather = Merriweather({
  subsets: ['latin'],
  weight: ['400', '700', '900'],
  variable: '--font-display',
  display: 'swap',
});

const openSans = Open_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-ui',
  display: 'swap',
});

const firaMono = Fira_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '700'],
  variable: '--font-code',
  display: 'swap',
});

const DEFAULT_OG_IMAGE = buildOgImageUrl();
const IS_VERCEL_RUNTIME = Boolean(process.env.VERCEL);

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  applicationName: 'EveryCityMap',
  title: 'Custom City Map & Poster Maker · 2D, 3D, Vector SVG & 8K PNG · EveryCityMap',
  description: `Create custom city maps and print-ready posters in ${THEMES.length} curated themes. Explore any city worldwide in 2D or 3D, peel a ${DECONSTRUCT_LAYER_COUNT}-layer relief diorama, build 1:1 3-city triptychs, and export 8K PNG, layered Vector SVG, or 300 DPI bleed PDF.`,
  appleWebApp: {
    capable: true,
    title: 'EveryCityMap',
    statusBarStyle: 'black-translucent',
  },
  openGraph: {
    type: 'website',
    siteName: 'EveryCityMap',
    title: 'EveryCityMap · Archival City Map & 3D Relief Poster Studio',
    description: `Design custom city maps in ${THEMES.length} art themes with 8K PNG, layered Vector SVG, 300 DPI bleed PDF, and 3-city triptychs.`,
    images: [
      {
        url: DEFAULT_OG_IMAGE,
        width: 1200,
        height: 630,
        alt: 'EveryCityMap — Custom City Map & Poster Studio',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'EveryCityMap · Custom City Map & 3D Relief Poster Studio',
    description: `Create custom city maps in ${THEMES.length} curated themes with 8K PNG, Vector SVG & 300 DPI print PDF.`,
    images: [DEFAULT_OG_IMAGE],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${merriweather.variable} ${openSans.variable} ${firaMono.variable} scroll-smooth`}
    >
      <body
        suppressHydrationWarning
        className="font-sans antialiased bg-[#fcfcfc] text-neutral-950 selection:bg-neutral-900 selection:text-white"
      >
        <I18nProvider>{children}</I18nProvider>
        {IS_VERCEL_RUNTIME && (
          <>
            <Analytics />
            <SpeedInsights />
          </>
        )}
      </body>
    </html>
  );
}
