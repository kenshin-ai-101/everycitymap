import { StudioWorkspace } from '@/components/StudioWorkspace';

interface StudioPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{
    theme?: string;
    mode?: string;
    panel?: string;
    deconstruct?: string;
    lat?: string;
    lng?: string;
    name?: string;
    country?: string;
    poi?: string;
  }>;
}

export default async function StudioCityPage({
  params,
  searchParams,
}: StudioPageProps) {
  const { slug } = await params;
  const query = await searchParams;
  return <StudioWorkspace initialSlug={slug} initialQuery={query} />;
}
