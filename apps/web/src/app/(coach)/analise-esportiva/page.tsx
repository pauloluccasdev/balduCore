import { redirect } from 'next/navigation';
export default async function AnalysisIndex({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const query = new URLSearchParams();
  for (const key of ['q', 'athleteId', 'page', 'from', 'to', 'sport'])
    if (typeof params[key] === 'string') query.set(key, params[key]);
  redirect(`/atividades?${query}`);
}
