/**
 * [INPUT]: 依赖 next/link 与 lucide-react
 * [OUTPUT]: 默认导出 NotFound，提供品牌风格 404 兜底页并引导访客返回首页、城市目录或直接进入 Studio
 * [POS]: app 全局 404 路由边界，承接失效城市 slug 或错拼路径，避免自然流量流失
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
import Link from 'next/link';
import { ArrowRight, Compass, MapPin } from 'lucide-react';

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#faf8f4] px-6 py-20 text-neutral-950">
      <div className="w-full max-w-lg rounded-3xl border border-black/10 bg-white p-10 text-center shadow-sm">
        <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-neutral-950 text-white">
          <Compass className="h-5 w-5" />
        </div>
        <p className="mt-5 font-mono text-xs font-semibold tracking-[0.22em] text-neutral-400 uppercase">
          404 · OFF THE CHART
        </p>
        <h1 className="mt-2 font-serif text-3xl font-black tracking-tight sm:text-4xl">
          Coordinates not found
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-neutral-600">
          This city page or route does not exist yet — jump into Studio to search any city or coordinate on Earth.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/studio/tokyo"
            className="inline-flex items-center gap-2 rounded-full bg-neutral-950 px-6 py-2.5 text-xs font-semibold text-white transition hover:bg-neutral-800"
          >
            <MapPin className="h-3.5 w-3.5" />
            <span>Open Map Studio</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link
            href="/cities"
            className="inline-flex items-center gap-2 rounded-full border border-black/15 px-5 py-2.5 text-xs font-semibold text-neutral-900 transition hover:border-black/40"
          >
            Explore 65+ Cities
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-full px-4 py-2.5 text-xs font-medium text-neutral-500 transition hover:text-neutral-950"
          >
            Homepage
          </Link>
        </div>
      </div>
    </main>
  );
}
