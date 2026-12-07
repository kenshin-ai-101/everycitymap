import { notFound } from 'next/navigation';
import { CityGuideClient } from '@/components/CityGuideClient';
import { CURATED_CITIES, getCityBySlug } from '@/lib/cities';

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

  return <CityGuideClient city={city} />;
}
