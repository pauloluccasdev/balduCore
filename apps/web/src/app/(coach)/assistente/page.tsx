import Link from 'next/link';
import { requireCoach, serverApi } from '../../../lib/server-auth';
import { Card } from '../../../components/ui';
import { Select } from '../../../components/select';
import { DateInput } from '../../../components/date-input';
import { GroupWeek } from '../../../features/assistant/group-week';
import { Investigation } from '../../../features/assistant/investigation';
import type { Athlete } from '../../../features/athletes/types';

export default async function Assistant({
  searchParams,
}: {
  searchParams: Promise<{
    modo?: string;
    aluno?: string;
    dia?: string;
    treino?: string;
  }>;
}) {
  await requireCoach();
  const params = await searchParams;
  const group = params.modo === 'grupo';
  const athletes: Pick<Athlete, 'id' | 'name'>[] = [];
  for (let page = 1; ; page++) {
    const response = await serverApi(
      '/athletes?limit=100&status=active&page=' + page,
    );
    if (!response.ok) throw new Error('Falha ao carregar alunos ativos.');
    const data: { items: Athlete[]; total: number } = await response.json();
    athletes.push(...data.items.map(({ id, name }) => ({ id, name })));
    if (!data.items.length || athletes.length >= data.total) break;
  }
  const athlete = athletes.find((a) => a.id === params.aluno);
  const today = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/Sao_Paulo',
  }).format(new Date());
  const day =
    params.dia &&
    /^\d{4}-\d{2}-\d{2}$/.test(params.dia) &&
    Number.isFinite(Date.parse(params.dia)) &&
    new Date(params.dia).toISOString().slice(0, 10) === params.dia
      ? params.dia
      : today;
  return (
    <main className="main-content" id="dashboard" tabIndex={-1}>
      <header className="page-header">
        <div>
          <h1>Assistente IA</h1>
          <p className="subtitle">
            Prepare uma semana de treinos ou investigue os registros de um
            aluno.
          </p>
        </div>
      </header>
      <nav className="athlete-sections" aria-label="Ferramentas do treinador">
        <Link
          scroll={false}
          aria-current={!group ? 'page' : undefined}
          href="/assistente"
        >
          Investigar treino
        </Link>
        <Link
          scroll={false}
          aria-current={group ? 'page' : undefined}
          href="/assistente?modo=grupo"
        >
          Planejar semana do grupo
        </Link>
      </nav>
      <div className="assistant-stack">
        {!athletes.length ? (
          <Card title="Alunos ativos">
            <p>Os alunos com vínculo ativo aparecerão aqui.</p>
          </Card>
        ) : group ? (
          <GroupWeek athletes={athletes} today={today} />
        ) : (
          <>
            <Card title="Aluno e período">
              <form
                className="athlete-filters assistant-query"
                action="/assistente"
              >
                <label>
                  Aluno
                  <Select
                    name="aluno"
                    required
                    defaultValue={athlete?.id ?? ''}
                  >
                    <option value="">Selecione o aluno</option>
                    {athletes.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </Select>
                </label>
                <label>
                  Data de referência
                  <DateInput
                    name="dia"
                    aria-label="Dia da semana analisada"
                    defaultValue={day}
                    required
                  />
                </label>
                <button className="button primary-button">
                  Analisar semana
                </button>
              </form>
            </Card>
            {athlete && (
              <Investigation
                athlete={athlete}
                day={day}
                selected={params.treino}
              />
            )}
          </>
        )}
      </div>
    </main>
  );
}
