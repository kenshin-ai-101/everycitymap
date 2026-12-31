/**
 * [INPUT]: 依赖 react、next/link 与 lucide-react
 * [OUTPUT]: 默认导出 RouteError，提供生产运行时错误恢复边界（支持一键重试与返回首页）
 * [POS]: app 全局运行时错误边界，捕获渲染异常并向用户呈现优雅的品牌恢复界面
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import Link from 'next/link';
import { RotateCcw, Home } from 'lucide-react';

export default function RouteError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#faf8f4] px-6 py-20 text-neutral-950">
      <div className="w-full max-w-lg rounded-3xl border border-black/10 bg-white p-10 text-center shadow-sm">
        <p className="font-mono text-xs font-semibold tracking-[0.22em] text-neutral-400 uppercase">
          RENDERING INTERRUPTED
        </p>
        <h1 className="mt-2 font-serif text-3xl font-black tracking-tight">
          Something went off course
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-neutral-600">
          A map tile or WebGL2 render hiccup interrupted this view. Retry to recover immediately, or return to the homepage.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex items-center gap-2 rounded-full bg-neutral-950 px-6 py-2.5 text-xs font-semibold text-white transition hover:bg-neutral-800"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Try again</span>
          </button>
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-full border border-black/15 px-5 py-2.5 text-xs font-semibold text-neutral-900 transition hover:border-black/40"
          >
            <Home className="h-3.5 w-3.5" />
            <span>Return home</span>
          </Link>
        </div>
      </div>
    </main>
  );
}
