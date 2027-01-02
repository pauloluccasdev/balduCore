import { requireCoach } from '../../../lib/server-auth';
import { ActivityHistory } from '../../../features/activities/activity-history';
export default async function Activities({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireCoach();
  return (
    <main id="dashboard" className="main-content" tabIndex={-1}>
      <header className="page-header">
        <div>
          <h1>Atividades dos Alunos</h1>
          <p className="subtitle">
            Consulte os treinos por aluno, modalidade ou período.
          </p>
        </div>
      </header>
      <ActivityHistory params={await searchParams} />
    </main>
  );
}
