/**
 * [INPUT]: 依赖 @/lib/cities 的 getRandomCity，依赖 next/navigation 的 useRouter，依赖 @/components/I18nProvider 的 useI18n
 * [OUTPUT]: 对外提供 /random 默认页面组件
 * [POS]: app 的随机城市跳转页，客户端 replace 到 /studio/[slug]
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 */
'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { getRandomCity } from '@/lib/cities';
import { useI18n } from '@/components/I18nProvider';

export default function RandomCityPage() {
  const router = useRouter();
  const { m } = useI18n();
  useEffect(() => {
    const city = getRandomCity();
    router.replace(`/studio/${city.slug}?theme=${city.recommendedTheme}`);
  }, [router]);

  return (
    <div className="flex h-screen items-center justify-center bg-[#fcfcfc] text-xs text-neutral-500">
      {m.common.pickingCity}
    </div>
  );
}
