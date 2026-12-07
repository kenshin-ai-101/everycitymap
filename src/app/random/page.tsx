'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { getRandomCity } from '@/lib/cities';

export default function RandomCityPage() {
  const router = useRouter();
  useEffect(() => {
    const city = getRandomCity();
    router.replace(`/studio/${city.slug}?theme=${city.recommendedTheme}`);
  }, [router]);

  return (
    <div className="flex h-screen items-center justify-center bg-[#fcfcfc] text-xs text-neutral-500">
      Picking a city…
    </div>
  );
}
