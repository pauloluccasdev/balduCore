import Link from 'next/link';
import { Card } from '../../../components/ui';
import { AthleteSelector } from '../../../features/assistant/athlete-selector';
import { activeAthletes } from '../../../features/athletes/active-athletes';
import { TrainingForm } from '../../../features/garmin/training-form';
import type { GarminSnapshot } from '../../../features/garmin/types';
import { requireCoach, serverApi } from '../../../lib/server-auth';

export default async function Planning({
  searchParams,
}: {
  searchParams: Promise<{ aluno?: string }>;
}) {
  await requireCoach();
  const { aluno } = await searchParams;
  const athletes = await activeAthletes();
  const athlete = athletes.find((a) => a.id === aluno);
  const response = athlete
    ? await serverApi('/athletes/' + encodeURIComponent(athlete.id) + '/garmin')
    : null;
  const garmin: GarminSnapshot | null = response?.ok
    ? await response.json()
    : null;
  return (
    <main
      className="main-content planning-home"
      id="dashboard"
      tabIndex={-1}
      data-planning-athlete={athlete?.id}
    >
      <header className="page-header">
        <h1>Planejamento</h1>
      </header>
      <div className="assistant-stack">
        {!!athletes.length && (
          <div className="athlete-filters assistant-query">
            <AthleteSelector
              athletes={athletes}
              context={{ aluno: athlete?.id ?? '' }}
              path="/planejamento"
            />
            {athlete && (
              <Link className="button" href={'/alunos/' + athlete.id}>
                Ver perfil
              </Link>
            )}
          </div>
        )}
        {!athlete ? (
          <Card title="Agenda de treinos">
            {aluno && <p role="alert">Aluno indisponível para planejamento.</p>}
            <p className="muted">
              {athletes.length
                ? 'Selecione um aluno para consultar a semana e prescrever treinos.'
                : 'Os alunos com vínculo ativo aparecerão aqui.'}
            </p>
          </Card>
        ) : garmin?.trainingAvailable ? (
          <TrainingForm
            key={athlete.id}
            athleteId={athlete.id}
            athleteName={athlete.name}
          />
        ) : (
          <Card
            title="Conexão Garmin"
            aside={
              <Link
                className="button"
                href={'/alunos/' + athlete.id + '?secao=conexao'}
              >
                Ver conexão
              </Link>
            }
          >
            {garmin ? (
              <p>
                Para prescrever treinos, o aluno precisa conectar a Garmin e
                autorizar o envio de treinos.
              </p>
            ) : (
              <p role="alert">Não foi possível consultar a conexão Garmin.</p>
            )}
          </Card>
        )}
      </div>
    </main>
  );
}
