import { redirect } from 'next/navigation';
export default async function Monitoring({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const query = new URLSearchParams({ view: 'history' });
  for (const key of [
    'athleteId',
    'type',
    'from',
    'to',
    'read',
    'state',
    'page',
  ])
    if (typeof params[key] === 'string') query.set(key, params[key]);
  redirect(`/?${query}#pendencias`);
}
