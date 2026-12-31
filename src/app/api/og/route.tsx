/**
 * [INPUT]: 依赖 next/og 的 ImageResponse、@/lib/apiGuard 的边缘缓存与限流器、@/lib/ogCardModel 的卡片数据模型、./ogCardViews 与 ./ogStudioViews 的 Satori 卡片渲染器
 * [OUTPUT]: 对外提供 GET 处理器，在边缘生成 1200×630 PNG 社交分享 OG 大图（支持品牌主卡、65 城单城卡、三城联画卡、多主题色带卡、分屏对比卡与打印计算器卡）
 * [POS]: app/api/og 动态社交分享图路由，供全站 OpenGraph / Twitter Card 消费，带 CDN 7 天缓存与滑动窗口限流
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import { ImageResponse } from 'next/og';
import {
  EDGE_CACHE_POLICIES,
  SlidingWindowRateLimiter,
  buildEdgeCacheHeaders,
  buildRateLimitHeaders,
  createRateLimitedResponse,
  resolveClientIp,
} from '@/lib/apiGuard';
import { resolveOgCardModel } from '@/lib/ogCardModel';
import {
  renderBrandOgCard,
  renderCityOgCard,
  renderTriptychOgCard,
} from './ogCardViews';
import {
  renderCalculatorOgCard,
  renderCompareOgCard,
  renderDeconstructOgCard,
  renderRibbonOgCard,
} from './ogStudioViews';

const ogLimiter = new SlidingWindowRateLimiter(120, 60_000);

export async function GET(request: Request) {
  const ip = resolveClientIp(request);
  const rl = ogLimiter.check(ip);
  if (!rl.allowed) return createRateLimitedResponse(rl);

  const { searchParams } = new URL(request.url);
  const model = resolveOgCardModel({
    city: searchParams.get('city'),
    theme: searchParams.get('theme'),
    mode: searchParams.get('mode'),
    cities: searchParams.get('cities'),
    themes: searchParams.get('themes'),
    mat: searchParams.get('mat'),
    cm: searchParams.get('cm'),
    rtheme: searchParams.get('rtheme'),
    rcity: searchParams.get('rcity'),
    rname: searchParams.get('rname'),
    split: searchParams.get('split'),
    layout: searchParams.get('layout'),
    axis: searchParams.get('axis'),
    mask: searchParams.get('mask'),
    title: searchParams.get('title'),
  });

  const headers = buildEdgeCacheHeaders(
    EDGE_CACHE_POLICIES.ogCard,
    buildRateLimitHeaders(rl)
  );

  let element: React.ReactElement;
  if (model.variant === 'deconstruct' && model.deconstruct) {
    element = renderDeconstructOgCard(model);
  } else if (model.variant === 'calculator') {
    element = renderCalculatorOgCard(model);
  } else if (model.variant === 'compare' && model.compare) {
    element = renderCompareOgCard(model);
  } else if (model.variant === 'ribbon' && model.ribbonBands) {
    element = renderRibbonOgCard(model);
  } else if (model.variant === 'triptych' && model.triptychCities) {
    element = renderTriptychOgCard(model);
  } else if (model.variant === 'city') {
    element = renderCityOgCard(model);
  } else {
    element = renderBrandOgCard(model);
  }

  return new ImageResponse(element, { width: 1200, height: 630, headers });
}
