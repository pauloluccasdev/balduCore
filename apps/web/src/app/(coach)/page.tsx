import { ReviewQueue } from '../../features/dashboard/review-queue';
import { requireCoach, serverApi } from '../../lib/server-auth';
import { Dashboard } from '../../features/dashboard/dashboard';
import type { DashboardData } from '../../features/dashboard/types';
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const session = await requireCoach();
  const params = await searchParams;
  const query = new URLSearchParams();
  for (const key of ['period', 'sport'])
    if (typeof params[key] === 'string' && params[key])
      query.set(key, params[key]);
  const [response, inbox] = await Promise.all([
    serverApi(`/dashboard?${query}`),
    serverApi('/monitoring/inbox'),
  ]);
  const reviews = inbox.ok ? await inbox.json() : null;
  const initial: DashboardData | null = response.ok
    ? await response.json()
    : null;
  const error = response.ok
    ? ''
    : response.status === 400
      ? 'Filtros inválidos. Escolha 7, 30 ou 90 dias e uma modalidade válida.'
      : 'Não foi possível carregar o dashboard. Tente novamente.';
  return (
    <Dashboard
      reviewQueue={<ReviewQueue key={initial?.generatedAt} data={reviews} />}
      key={query.toString()}
      emailInvitations={Boolean(session.emailInvitations)}
      initial={initial}
      initialError={error}
      coachName={session.coach.name}
      query={query.toString()}
    />
  );
}
