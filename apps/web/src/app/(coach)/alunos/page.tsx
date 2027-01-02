import { Search, Sparkles, Watch } from 'lucide-react';
import { AthleteActions } from '../../../features/athletes/athlete-actions';
import { Pagination } from '../../../components/pagination';
import { Select } from '../../../components/select';
import { connectionLabel } from '../../../features/garmin/types';
import Link from 'next/link';
import { requireCoach, serverApi } from '../../../lib/server-auth';
import { Card, Badge } from '../../../components/ui';
import { CreateAthlete } from '../../../features/athletes/create-athlete';
import { statusLabel, type Athlete } from '../../../features/athletes/types';
export default async function Athletes({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    status?: string;
    limit?: string;
    page?: string;
  }>;
}) {
  const session = await requireCoach();
  const query = await searchParams;
  const params = new URLSearchParams();
  for (const key of ['q', 'status', 'limit', 'page'] as const)
    if (typeof query[key] === 'string' && query[key])
      params.set(key, query[key]);
  const response = await serverApi(`/athletes?${params}`);
  const invalid = response.status === 400;
  if (response.status === 401) {
    await requireCoach();
  }
  if (!response.ok && !invalid) throw new Error('Falha ao carregar alunos.');
  const data: { items: Athlete[]; total: number; page: number; limit: number } =
    invalid
      ? { items: [], total: 0, page: 1, limit: 5 }
      : await response.json();
  function pageHref(page: number) {
    const next = new URLSearchParams(params);
    next.set('page', String(page));
    return `/alunos?${next}`;
  }
  return (
    <main className="main-content students-home" id="dashboard" tabIndex={-1}>
      <header className="page-header">
        <h1>Alunos</h1>
        <div className="header-actions">
          <CreateAthlete invite={Boolean(session.emailInvitations)} />
        </div>
      </header>
      <div className="students-index">
        <form
          key={params.toString()}
          className="athlete-filters"
          action="/alunos"
        >
          <label>
            Buscar aluno
            <input
              name="q"
              maxLength={120}
              defaultValue={query.q}
              placeholder="Nome ou e-mail"
            />
          </label>
          <label>
            Vínculo
            <Select
              aria-label="Vínculo"
              name="status"
              defaultValue={query.status ?? ''}
            >
              <option value="">Todos os vínculos</option>
              <option value="pending">Pendente</option>
              <option value="active">Ativo</option>
              <option value="ended">Encerrado</option>
            </Select>
          </label>
          <button className="button primary-button">
            <Search size={16} aria-hidden />
            Buscar
          </button>
          <Link className="button button-quiet" href="/alunos">
            Limpar filtros
          </Link>
        </form>
        <Card
          title={
            query.q || query.status ? 'Resultados da busca' : 'Lista de alunos'
          }
          aside={
            <Badge>
              {data.total} {data.total === 1 ? 'aluno' : 'alunos'}
            </Badge>
          }
        >
          {invalid ? (
            <p role="alert" className="form-error">
              Filtros inválidos. Limpe os filtros e tente novamente.
            </p>
          ) : !data.items.length ? (
            <div className="empty-state">
              <h3>
                {query.q || query.status
                  ? 'Nenhum aluno encontrado.'
                  : 'Seu acompanhamento começa com o primeiro aluno.'}
              </h3>
              <p>
                {query.q || query.status
                  ? 'Ajuste a busca ou limpe os filtros.'
                  : 'Use Novo aluno para cadastrar o nome e o e-mail de quem você acompanha.'}
              </p>
            </div>
          ) : (
            <div
              className="student-list"
              role="region"
              aria-label="Lista de alunos"
            >
              <table>
                <thead>
                  <tr>
                    <th scope="col">Aluno</th>
                    <th scope="col">Vínculo</th>
                    <th scope="col">Garmin</th>
                    <th scope="col">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((athlete) => {
                    const status = athlete.relationship?.status ?? 'pending';
                    const garmin = athlete.relationship?.garminConnection;
                    const initials = athlete.name
                      .trim()
                      .split(/\s+/)
                      .slice(0, 2)
                      .map((word) => word[0])
                      .join('');
                    return (
                      <tr key={athlete.id}>
                        <td>
                          <Link
                            className="student-identity"
                            href={'/alunos/' + athlete.id}
                          >
                            <span className="athlete-monogram" aria-hidden>
                              {initials}
                            </span>
                            <span>
                              <strong>{athlete.name}</strong>
                              <small>{athlete.email}</small>
                            </span>
                          </Link>
                        </td>
                        <td>
                          <Badge
                            tone={
                              status === 'active'
                                ? 'success'
                                : status === 'pending'
                                  ? 'warning'
                                  : 'neutral'
                            }
                          >
                            {statusLabel[status]}
                          </Badge>
                        </td>
                        <td>
                          <span className="student-device">
                            <Watch size={16} aria-hidden />
                            <span>
                              <span className="student-device-label">
                                Garmin ·{' '}
                              </span>
                              {connectionLabel(
                                garmin?.status ?? 'not_connected',
                                garmin?.isSynthetic ?? true,
                              )}
                            </span>
                          </span>
                        </td>
                        <td>
                          <div className="student-actions">
                            {status === 'active' && (
                              <Link
                                className="button"
                                href={'/assistente?aluno=' + athlete.id}
                              >
                                <Sparkles size={16} aria-hidden />
                                Acompanhar com IA
                                <span className="sr-only">
                                  {' '}
                                  · {athlete.name}
                                </span>
                              </Link>
                            )}
                            <AthleteActions
                              id={athlete.id}
                              name={athlete.name}
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {data.total > 0 && (
            <Pagination
              label="Paginação"
              page={data.page}
              total={data.total}
              limit={data.limit}
              href={pageHref}
            />
          )}
        </Card>
      </div>
    </main>
  );
}
