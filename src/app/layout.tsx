/**
 * [INPUT]: 依赖 next/font/google 字体、@/components/I18nProvider、@/lib/themes 的 DECONSTRUCT_LAYER_COUNT 与 ./globals.css
 * [OUTPUT]: 导出站点 metadata 与默认 RootLayout，挂载全局字体变量与多语言上下文
 * [POS]: app 根布局，包裹所有 App Router 页面并维持 SSR/CSR 一致水合壳层
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { Metadata } from 'next';
import { Fira_Mono, Merriweather, Open_Sans } from 'next/font/google';
import { I18nProvider } from '@/components/I18nProvider';
import { DECONSTRUCT_LAYER_COUNT } from '@/lib/themes';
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

export const metadata: Metadata = {
  title: 'Custom City Map & Poster Maker · 2D, 3D & 8000px PNG · EveryCityMap',
  description:
    `Create custom city maps and printable posters in eight signature themes. Explore any city worldwide in 2D or 3D, peel a ${DECONSTRUCT_LAYER_COUNT}-layer city section from underground metro to the street network, import GPX routes, and export high-resolution PNGs up to 8000px.`,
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
      </body>
    </html>
  );
}
