'use client';
import { useState } from 'react';
import Link from 'next/link';
import { ThemeToggle } from '../../components/theme-toggle';
import { sports, formatNumber } from '../activities/types';
import { labels } from '../monitoring/types';
import type { DashboardData } from './types';
export function Dashboard({
  initial,
  initialError,
  query,
}: {
  initial: DashboardData | null;
  initialError: string;
  coachName: string;
  query: string;
}) {
  const [data, setData] = useState(initial);
  const [error, setError] = useState(initialError);
  const [busy, setBusy] = useState(false);
  async function refresh() {
    setBusy(true);
    setError('');
    try {
      const response = await fetch(`/api/dashboard?${query}`, {
        cache: 'no-store',
      });
      if (response.status === 401) {
        window.location.assign('/login');
        return;
      }
      if (!response.ok)
        throw new Error('Não foi possível atualizar. Tente novamente.');
      setData(await response.json());
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="main-content simple-home" id="dashboard" tabIndex={-1}>
      <header className="page-header">
        <h1>Início</h1>
        <div className="header-actions">
          <button
            className="button"
            onClick={() => void refresh()}
            disabled={busy}
          >
            {busy ? 'Atualizando…' : 'Atualizar'}
          </button>
          <ThemeToggle />
        </div>
      </header>
      {error && (
        <p role="alert" className="form-error">
          {error}
          {data && ' Exibindo a última consulta.'}
        </p>
      )}
      {data && (
        <>
          <section aria-labelledby="pending-title" className="work-section">
            <div className="section-heading">
              <h2 id="pending-title">
                Precisa de atenção{' '}
                <span className="muted">({data.monitoring.total})</span>
              </h2>
              <Link href="/?view=history#pendencias" className="small">
                Ver histórico
              </Link>
            </div>
            {!data.monitoring.total ? (
              <p className="empty-state">Nenhuma pendência no período.</p>
            ) : (
              <ul className="work-list">
                {data.monitoring.items.map((item) => {
                  const activity = data.activities.items.find((candidate) =>
                    item.href.includes(candidate.id),
                  );
                  return (
                    <li key={item.id}>
                      <Link className="work-link" href={item.href}>
                        <span>
                          <strong>{item.athleteName}</strong>
                          <small>
                            {item.kind === 'feedback_pending'
                              ? 'Aguardando avaliação'
                              : (labels[item.kind] ??
                                'Verificar acompanhamento')}
                            {activity && (
                              <>
                                {' '}
                                · {sports[activity.sport]} ·{' '}
                                {formatNumber(
                                  activity.distanceMeters,
                                  ' km',
                                  1000,
                                )}{' '}
                                ·{' '}
                                {new Date(
                                  activity.startedAt,
                                ).toLocaleDateString('pt-BR', {
                                  timeZone: 'UTC',
                                })}{' '}
                                (UTC)
                              </>
                            )}
                          </small>
                        </span>
                        <span className="work-action">
                          {item.kind === 'feedback_pending'
                            ? 'Avaliar'
                            : 'Verificar'}{' '}
                          →
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
            {data.monitoring.total > data.monitoring.items.length && (
              <Link href="/?view=history#pendencias" className="button">
                Ver todas as pendências
              </Link>
            )}
          </section>
          <section aria-labelledby="recent-title" className="work-section">
            <div className="section-heading">
              <h2 id="recent-title">Atividades recentes</h2>
              <Link href="/atividades" className="small">
                Ver histórico
              </Link>
            </div>
            {!data.activities.items.length ? (
              <p className="empty-state">
                As atividades dos seus alunos aparecerão aqui.
              </p>
            ) : (
              <ul className="work-list">
                {data.activities.items.map((item) => (
                  <li key={item.id}>
                    <Link className="work-link" href={`/atividades/${item.id}`}>
                      <span>
                        <strong>{item.athleteName}</strong>
                        <small>
                          {sports[item.sport]} ·{' '}
                          {new Date(item.startedAt).toLocaleDateString(
                            'pt-BR',
                            { timeZone: 'UTC' },
                          )}{' '}
                          (UTC){item.isSynthetic ? ' · teste' : ''}
                        </small>
                      </span>
                      <span>
                        {formatNumber(item.distanceMeters, ' km', 1000)}{' '}
                        <span className="work-action">→</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <p className="small muted">
            Últimos {data.filters.period} dias ·{' '}
            <Link href="/alunos">{data.athletes.total} alunos</Link>
          </p>
        </>
      )}
    </main>
  );
}
