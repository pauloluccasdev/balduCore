'use client';
import { Bell, Activity, CircleAlert, SlidersHorizontal } from 'lucide-react';
import { notifySuccess } from '../../components/toast';
import { RowActions } from '../../components/row-actions';
import { Pagination } from '../../components/pagination';
import { DateInput } from '../../components/date-input';
import { Select } from '../../components/select';
import { useState } from 'react';
import Link from 'next/link';
import { Card, Badge } from '../../components/ui';
import { mutate } from '../../lib/client-api';
import { AthleteFilter } from './athlete-filter';
import { labels, type AthleteOptions, type MonitoringList } from './types';
export function MonitoringWorkspace({
  initial,
  initialError,
  options,
  query,
}: {
  initial: MonitoringList | null;
  initialError: string;
  options: AthleteOptions;
  query: string;
}) {
  const [data, setData] = useState(initial);
  const [error, setError] = useState(initialError);
  const [busy, setBusy] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);
  const activeFilters = [
    'athleteId',
    'type',
    'from',
    'to',
    'read',
    'state',
  ].filter((key) => {
    const value = new URLSearchParams(query).get(key);
    return value && value !== 'all';
  }).length;
  const filters =
    data?.filters ?? Object.fromEntries(new URLSearchParams(query));
  const pageHref = (page: number) => {
    const next = new URLSearchParams(query);
    next.set('page', String(page));
    return `/monitoramento?${next}`;
  };
  async function refresh() {
    const response = await fetch(`/api/monitoring?${query}`, {
      cache: 'no-store',
    });
    if (response.status === 401) {
      setData(null);
      window.location.assign('/login');
      throw new Error('Sua sessão expirou. Entre novamente.');
    }
    if (!response.ok) {
      const result = await response.json().catch(() => null);
      throw new Error(
        result?.message ??
          'Não foi possível atualizar a central. Tente novamente.',
      );
    }
    setData(await response.json());
  }
  async function update() {
    setBusy('refresh');
    setError('');

    try {
      await refresh();
      notifySuccess('Central atualizada.');
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(null);
    }
  }
  async function mark(id: string, version: number, read: boolean) {
    setBusy(id);
    setError('');

    try {
      await mutate(`/monitoring/${id}/read`, 'PATCH', {
        expectedVersion: version,
        read,
      });
      try {
        await refresh();
        notifySuccess(
          read ? 'Item marcado como lido.' : 'Item marcado como não lido.',
        );
      } catch {
        setError(
          'Marcação salva, mas a lista não pôde ser atualizada. Use Atualizar central.',
        );
      }
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(null);
    }
  }
  return (
    <main id="dashboard" className="main-content" tabIndex={-1}>
      <header className="page-header">
        <div>
          <h1>Notificações</h1>
          {data && (
            <p className="subtitle">
              {data.unread === 1 ? '1 não lida' : data.unread + ' não lidas'}
            </p>
          )}
        </div>
        <div className="notification-controls">
          <button
            type="button"
            className="button"
            aria-expanded={showFilters}
            aria-controls="notification-filters"
            onClick={() => setShowFilters(!showFilters)}
          >
            <SlidersHorizontal size={16} />
            Filtros{activeFilters ? ' (' + activeFilters + ')' : ''}
          </button>
          <button
            type="button"
            className="button"
            disabled={busy !== null}
            onClick={() => void update()}
          >
            {busy === 'refresh' ? 'Atualizando…' : 'Atualizar'}
          </button>
        </div>
      </header>
      <div id="notification-filters" hidden={!showFilters}>
        <form className="activity-filters monitoring-filters" method="get">
          <AthleteFilter
            initial={options}
            selectedId={filters.athleteId ?? ''}
            refreshToken={data?.queriedAt ?? ''}
          />
          <label>
            Categoria
            <Select
              aria-label="Categoria"
              name="type"
              defaultValue={filters.type ?? ''}
            >
              <option value="">Todas as categorias</option>
              {Object.entries(labels).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </Select>
          </label>
          <label>
            Leitura
            <Select
              aria-label="Leitura"
              name="read"
              defaultValue={filters.read ?? 'all'}
            >
              <option value="all">Todos</option>
              <option value="unread">Não lidos</option>
              <option value="read">Lidos</option>
            </Select>
          </label>
          <label>
            Estado
            <Select
              aria-label="Estado"
              name="state"
              defaultValue={filters.state ?? 'all'}
            >
              <option value="all">Todos</option>
              <option value="active">Ativos</option>
              <option value="resolved">Resolvidos / contexto anterior</option>
            </Select>
          </label>
          <label>
            De
            <DateInput
              aria-label="De"
              name="from"
              defaultValue={filters.from ?? ''}
            />
          </label>
          <label>
            Até
            <DateInput
              aria-label="Até"
              name="to"
              defaultValue={filters.to ?? ''}
            />
          </label>
          <button type="submit" className="button primary">
            Aplicar filtros
          </button>
          <Link className="button" href="/monitoramento">
            Limpar filtros
          </Link>
        </form>
      </div>
      {error && (
        <p role="alert" className="form-error">
          {error}
          {data &&
            ' Os dados abaixo correspondem à última consulta bem-sucedida.'}
        </p>
      )}
      {data ? (
        <>
          <Card title="Caixa de entrada" aside={<Badge>{data.total}</Badge>}>
            {!data.items.length ? (
              <div className="empty-state">
                <h3>Nenhum item nestes filtros</h3>
                <p>
                  Atividades e análises publicadas alimentam a central. Ajuste o
                  período ou os filtros; itens exigem acompanhamento ativo e
                  aceites válidos.
                </p>
                <Link className="button" href="/atividades">
                  Ver atividades
                </Link>
              </div>
            ) : (
              <ul className="notification-list">
                {data.items.map((item) => {
                  const failure = item.kind.endsWith('_failure');
                  const Icon = failure
                    ? CircleAlert
                    : item.kind === 'activity_available'
                      ? Activity
                      : Bell;
                  return (
                    <li key={item.id} data-unread={!item.read}>
                      <span
                        className="notification-icon"
                        data-warning={failure && item.state === 'active'}
                      >
                        <Icon size={18} />
                      </span>
                      <div className="notification-copy">
                        <Link href={item.href}>{labels[item.kind]}</Link>
                        <small>
                          <Link href={`/alunos/${item.athleteId}`}>
                            {item.athleteName}
                          </Link>{' '}
                          ·{' '}
                          {new Date(item.updatedAt).toLocaleString('pt-BR', {
                            timeZone: 'America/Sao_Paulo',
                            dateStyle: 'short',
                            timeStyle: 'short',
                          })}
                          {item.timeBasis === 'reconstructed' &&
                            ' · data reconstruída'}
                        </small>
                        {item.state === 'resolved' && <Badge>Resolvido</Badge>}
                        {item.recovering && (
                          <Badge>Recuperação em andamento</Badge>
                        )}
                        {item.isSynthetic && (
                          <Badge>Dados sintéticos de teste</Badge>
                        )}
                      </div>
                      <span className="sr-only">
                        {item.read ? 'Lido' : 'Não lido'}
                      </span>
                      <RowActions
                        label={labels[item.kind] + ' · ' + item.athleteName}
                      >
                        <Link href={item.href}>
                          Abrir{' '}
                          {item.kind === 'activity_available'
                            ? 'atividade'
                            : 'detalhes'}
                        </Link>
                        <button
                          type="button"
                          disabled={busy !== null}
                          onClick={() =>
                            void mark(item.id, item.version, !item.read)
                          }
                        >
                          {item.read
                            ? 'Marcar como não lido'
                            : 'Marcar como lido'}
                        </button>
                      </RowActions>
                    </li>
                  );
                })}
              </ul>
            )}
            <Pagination
              label="Páginas da central"
              page={data.page}
              total={data.total}
              limit={data.limit}
              href={pageHref}
            />
          </Card>
        </>
      ) : (
        <Card title="Central indisponível">
          <p>
            A lista e os indicadores não foram carregados. Ajuste os filtros ou
            tente atualizar novamente.
          </p>
        </Card>
      )}
    </main>
  );
}
