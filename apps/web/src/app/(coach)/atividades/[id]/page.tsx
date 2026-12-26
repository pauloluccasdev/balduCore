import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireCoach, serverApi } from '../../../../lib/server-auth';
import { AnalysisWorkspace } from '../../../../features/analysis/workspace';
import { FeedbackEditor } from '../../../../features/feedback/workspace';
import { ActivityData } from '../../../../features/activities/activity-data';
import type { Workspace } from '../../../../features/analysis/types';
import type {
  FeedbackWorkspace,
  History,
} from '../../../../features/feedback/types';
import { sports, sources } from '../../../../features/activities/types';
import { Card } from '../../../../components/ui';
import { ThemeToggle } from '../../../../components/theme-toggle';
export default async function Activity({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireCoach();
  const { id } = await params;
  const search = await searchParams;
  const base = `/activities/${encodeURIComponent(id)}`;
  const [analysis, feedback, revisions] = await Promise.all([
    serverApi(`${base}/analysis`),
    serverApi(`${base}/feedback`),
    serverApi(`${base}/feedback/revisions`),
  ]);
  if (analysis.status === 404) notFound();
  if (!analysis.ok) throw new Error('Não foi possível carregar a atividade.');
  const workspace: Workspace = await analysis.json();
  const initial: FeedbackWorkspace | null = feedback.ok
    ? await feedback.json()
    : null;
  const history: History | null = revisions.ok ? await revisions.json() : null;
  const activity = workspace.activity;
  return (
    <main
      id="dashboard"
      className="main-content unified-activity"
      tabIndex={-1}
    >
      <header className="page-header">
        <div>
          <Link className="small muted" href={`/alunos/${activity.athleteId}`}>
            ← {activity.athleteName}
          </Link>
          <h1>{sports[activity.sport] ?? activity.sport}</h1>
          <p className="subtitle">
            {new Date(activity.startedAt).toLocaleString('pt-BR', {
              timeZone: 'UTC',
            })}{' '}
            UTC · {sources[activity.source] ?? activity.source}
          </p>
        </div>
        <div className="header-actions">
          <a className="button primary-button" href="#avaliacao">
            Registrar avaliação
          </a>
          <ThemeToggle />
        </div>
      </header>
      <AnalysisWorkspace initial={workspace} embedded />
      {initial && history ? (
        <FeedbackEditor initial={initial} initialHistory={history} embedded />
      ) : (
        <section id="avaliacao">
          <p role="status">
            Não foi possível carregar a avaliação. Recarregue a página para
            tentar novamente.
          </p>
        </section>
      )}
      <Card
        title="Dados recebidos"
        collapsible
        defaultOpen={!!(search.samples || search.splits)}
      >
        <ActivityData params={params} searchParams={searchParams} />
      </Card>
    </main>
  );
}
