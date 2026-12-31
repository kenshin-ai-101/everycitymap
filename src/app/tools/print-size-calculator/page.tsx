/**
 * [INPUT]: 依赖 next、@/components/PrintSizeCalculatorClient、@/lib/ogCardModel 与 @/lib/structuredData
 * [OUTPUT]: 导出路由 metadata（含专属打印计算器 OG 预览）与默认 PrintSizeCalculatorPage，服务端直出 HowTo + WebApplication JSON-LD 并渲染 PrintSizeCalculatorClient
 * [POS]: app/tools/print-size-calculator 独立工具路由，辅助用户规划挂墙印刷分辨率与 300 DPI 规格
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import type { Metadata } from 'next';
import { PrintSizeCalculatorClient } from '@/components/PrintSizeCalculatorClient';
import { buildOgImageUrl } from '@/lib/ogCardModel';
import { buildPrintCalculatorJsonLd, serializeJsonLd } from '@/lib/structuredData';

const calculatorOgUrl = buildOgImageUrl({ mode: 'calculator' });

export const metadata: Metadata = {
  title: 'Print Size & 300 DPI Resolution Calculator · EveryCityMap',
  description:
    'Convert between poster print sizes (inches & cm) and exact pixel dimensions at 150, 240, or 300 DPI for framed gallery city maps, Vector SVG, and 3mm bleed PDFs.',
  alternates: { canonical: '/tools/print-size-calculator' },
  openGraph: {
    title: 'Print Size & 300 DPI Resolution Calculator · EveryCityMap',
    description:
      'Calculate exact gallery poster print dimensions, effective PPI, and 300 DPI pixel specs for framed wall art.',
    images: [
      {
        url: calculatorOgUrl,
        width: 1200,
        height: 630,
        alt: 'EveryCityMap Print Size & 300 DPI Resolution Calculator',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Print Size & 300 DPI Resolution Calculator · EveryCityMap',
    description:
      'Calculate exact gallery poster print dimensions and 300 DPI pixel specs.',
    images: [calculatorOgUrl],
  },
};

export default function PrintSizeCalculatorPage() {
  const jsonLd = serializeJsonLd(buildPrintCalculatorJsonLd());
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd }}
      />
      <PrintSizeCalculatorClient />
    </>
  );
}
