'use client';
import { useConfirmation } from '../../components/confirmation';
import { notifyError, notifySuccess } from '../../components/toast';
import { RowActions } from '../../components/row-actions';
import { Pagination } from '../../components/pagination';
import { Select } from '../../components/select';
import { useEffect, useState } from 'react';
import { Card, Badge } from '../../components/ui';
import { mutate } from '../../lib/client-api';
import { sports, sources, formatNumber, duration } from '../activities/types';
import { eventLabels } from '../analysis/types';
import {
  type FeedbackWorkspace,
  type FeedbackContent,
  type History,
  type Revision,
  type PointScope,
  categories,
  origins,
  verdictLabels,
  scopeLabel,
} from './types';
async function read<T>(path: string): Promise<T> {
  const response = await fetch(`/api${path}`, { cache: 'no-store' });
  if (!response.ok)
    throw new Error(
      response.status === 404
        ? 'Nota indisponível para este acompanhamento.'
        : 'Não foi possível carregar os registros. Tente novamente.',
    );
  return response.json();
}
function RevisionView({ item }: { item: Revision }) {
  return (
    <article
      className="feedback-revision"
      aria-label={`Conteúdo da revisão ${item.version}`}
    >
      <h3>Revisão {item.version} · somente leitura</h3>
      <p className="muted small">
        {new Date(item.createdAt).toLocaleString('pt-BR', {
          timeZone: 'America/Sao_Paulo',
        })}{' '}
        · Autor (treinador): {item.authorName ?? 'Treinador responsável'} ·
        revisão da atividade: {item.inputRevision}
      </p>
      <p className="muted small">
        {item.analysisId
          ? 'Avaliação vinculada à análise desta revisão da atividade.'
          : 'Sem avaliação de análise associada.'}
      </p>
      {(
        [
          ['execution', 'Análise da execução'],
          ['observations', 'Observações'],
          ['decisions', 'Decisões técnicas'],
        ] as const
      ).map(([field, label]) => (
        <div key={field}>
          <h4>{label}</h4>
          <p className="feedback-text">
            {item.content[field] || 'Não informado'}
          </p>
        </div>
      ))}
      <h4>Pontos de atenção</h4>
      {!item.content.points.length && <p>Nenhum ponto registrado.</p>}
      {item.content.points.map((point) => (
        <p key={point.id} className="feedback-text">
          {categories[point.category]} · {scopeLabel(point.scope)} ·{' '}
          {origins[point.source]}: {point.note}
        </p>
      ))}
      <h4>Avaliações de eventos determinísticos</h4>
      {!item.content.verdicts.length && <p>Nenhuma avaliação registrada.</p>}
      {item.content.verdicts.map((v) => (
        <p key={v.eventId}>
          {v.eventId}: {verdictLabels[v.verdict]}
        </p>
      ))}
    </article>
  );
}
export function FeedbackEditor({
  initial,
  initialHistory,
}: {
  initial: FeedbackWorkspace;
  initialHistory: History;
}) {
  const [section, setSection] = useState('Observações');
  const confirm = useConfirmation();
  const [data, setData] = useState(initial);
  const [draft, setDraft] = useState<FeedbackContent>(initial.content);
  const [version, setVersion] = useState(initial.version);
  const [saved, setSaved] = useState(JSON.stringify(initial.content));
  const [history, setHistory] = useState(initialHistory);
  const [view, setView] = useState<Revision | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);

  const [category, setCategory] = useState<keyof typeof categories | ''>('');
  const [source, setSource] = useState<keyof typeof origins | ''>('');
  const [scopeKind, setScopeKind] = useState<'whole' | 'time' | 'distance'>(
    'whole',
  );
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [note, setNote] = useState('');
  const dirty = JSON.stringify(draft) !== saved;
  const unsavedPoint = Boolean(note || category || source || from || to);
  const hasChanges = dirty || unsavedPoint || confirmed;
  const base = `/activities/${data.activity.id}/feedback`;
  useEffect(() => {
    if (!hasChanges) return;
    const leave = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    let approved: HTMLAnchorElement | null = null;
    const click = async (event: MouseEvent) => {
      const target =
        event.target instanceof Element
          ? event.target.closest<HTMLAnchorElement>('a[href]')
          : null;
      if (
        !target ||
        target === approved ||
        target.target === '_blank' ||
        target.hasAttribute('download') ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.altKey ||
        event.button !== 0
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      if (
        (await confirm({
          title: 'Sair sem salvar?',
          description: 'As alterações feitas nesta nota serão perdidas.',
          action: 'Sair sem salvar',
        })) &&
        target.isConnected
      ) {
        approved = target;
        target.click();
        approved = null;
      }
    };
    window.addEventListener('beforeunload', leave);
    document.addEventListener('click', click, true);
    return () => {
      window.removeEventListener('beforeunload', leave);
      document.removeEventListener('click', click, true);
    };
  }, [hasChanges, confirm]);
  function update(
    field: 'execution' | 'observations' | 'decisions',
    value: string,
  ) {
    setDraft((prev) => ({ ...prev, [field]: value }));
  }
  function addPoint() {
    if (!category || !source || !note.trim()) {
      notifyError('Escolha categoria, origem e descreva o contexto do ponto.');
      return;
    }
    if (draft.points.length >= 20) {
      notifyError('Limite de 20 pontos por revisão.');
      return;
    }
    const scope: PointScope =
      scopeKind === 'whole'
        ? { kind: 'whole' }
        : { kind: scopeKind, from: Number(from), to: Number(to) };
    if (
      scope.kind !== 'whole' &&
      (!from ||
        !to ||
        !Number.isFinite(scope.from) ||
        !Number.isFinite(scope.to) ||
        scope.from < 0 ||
        scope.from >= scope.to)
    ) {
      notifyError('Informe um intervalo válido com início menor que fim.');
      return;
    }
    setDraft((prev) => ({
      ...prev,
      points: [
        ...prev.points,
        { id: crypto.randomUUID(), category, source, note: note.trim(), scope },
      ],
    }));
    setNote('');
    setCategory('');
    setSource('');
    setFrom('');
    setTo('');
  }
  async function save() {
    if (unsavedPoint) {
      notifyError(
        'Adicione o ponto em edição ou limpe seus campos antes de salvar a nota.',
      );
      return;
    }
    setBusy(true);

    try {
      const result = await mutate(base, 'PUT', {
        expectedVersion: version,
        inputRevision: data.activity.revision,
        inputHash: data.activity.dataHash,
        analysisId: draft.verdicts.length ? data.analysis.id : null,
        confirmContext: confirmed,
        content: draft,
      });
      setVersion(result.version);
      setSaved(JSON.stringify(draft));
      setConfirmed(false);
      setData((prev) => ({ ...prev, obsolete: false }));
      notifySuccess(`Nota salva. Revisão ${result.version}.`);
      try {
        setHistory(await read<History>(`${base}/revisions`));
      } catch {
        notifyError(
          'Nota salva, mas o histórico não pôde ser atualizado. Consulte-o novamente.',
        );
      }
    } catch (cause) {
      notifyError(
        cause instanceof Error
          ? cause.message
          : 'Não foi possível salvar. Seu texto foi preservado.',
      );
    } finally {
      setBusy(false);
    }
  }
  async function reload() {
    if (
      hasChanges &&
      !(await confirm({
        title: 'Recarregar versão salva?',
        description:
          'As alterações locais serão substituídas pela última versão salva da nota.',
        action: 'Recarregar',
      }))
    )
      return;
    setLoading(true);

    try {
      const [next, revisions] = await Promise.all([
        read<FeedbackWorkspace>(base),
        read<History>(`${base}/revisions`),
      ]);
      setData(next);
      setDraft(next.content);
      setSaved(JSON.stringify(next.content));
      setVersion(next.version);
      setHistory(revisions);
      setConfirmed(false);
      setView(null);
      setNote('');
      setCategory('');
      setSource('');
      setFrom('');
      setTo('');
      notifySuccess('Versão salva recarregada.');
    } catch (cause) {
      notifyError((cause as Error).message);
    } finally {
      setLoading(false);
    }
  }
  async function events(page: number) {
    setLoading(true);

    try {
      const next = await read<FeedbackWorkspace>(`${base}?page=${page}`);
      if (
        next.activity.revision !== data.activity.revision ||
        next.activity.dataHash !== data.activity.dataHash ||
        next.analysis.id !== data.analysis.id
      )
        throw new Error(
          'Contexto atualizado. Recarregue a nota antes de continuar.',
        );
      setData((prev) => ({ ...prev, analysis: next.analysis }));
    } catch (cause) {
      notifyError((cause as Error).message);
    } finally {
      setLoading(false);
    }
  }
  async function showHistory(
    page: number,
    revision?: number,
    limit = history.limit,
  ) {
    setLoading(true);

    try {
      if (revision)
        setView(await read<Revision>(`${base}/revisions/${revision}`));
      else
        setHistory(
          await read<History>(`${base}/revisions?page=${page}&limit=${limit}`),
        );
    } catch (cause) {
      notifyError((cause as Error).message);
    } finally {
      setLoading(false);
    }
  }
  const disabled = busy || loading;
  return (
    <main className="main-content" id="dashboard" tabIndex={-1}>
      <header className="page-header">
        <div>
          <h1>Notas do treinador</h1>
          <p className="subtitle">
            {data.activity.athleteName} ·{' '}
            {data.activity.name || sports[data.activity.sport]} ·{' '}
            {new Date(data.activity.startedAt).toLocaleDateString('pt-BR', {
              timeZone: 'America/Sao_Paulo',
            })}
            {data.activity.durationSeconds != null &&
              ' · ' + duration(data.activity.durationSeconds)}
          </p>
        </div>
      </header>
      {data.activity.isSynthetic && (
        <p className="demo-notice">
          Atividade sintética de teste · {sources[data.activity.source]}
        </p>
      )}

      {data.obsolete && (
        <Card title="Contexto atualizado">
          <p>
            Esta nota foi registrada para uma revisão anterior da atividade.
            Consulte o histórico antes de revisar suas observações.
          </p>
          <button
            type="button"
            className="button"
            disabled={disabled || confirmed}
            onClick={() => {
              setDraft((prev) => ({ ...prev, points: [], verdicts: [] }));
              setConfirmed(true);
              notifySuccess(
                'Novo contexto confirmado. Pontos e avaliações anteriores foram retirados desta edição. Revise os textos e adicione somente pontos atuais.',
              );
            }}
          >
            Confirmar novo contexto e retirar pontos e avaliações antigos
          </button>
        </Card>
      )}
      <section className="feedback-editor-panel">
        <div
          className="feedback-section-switch"
          role="group"
          aria-label="Seções das notas"
        >
          {['Observações', 'Detalhes técnicos', 'Histórico'].map((label) => (
            <button
              key={label}
              type="button"
              aria-pressed={section === label}
              onClick={() => setSection(label)}
            >
              {label}
            </button>
          ))}
        </div>
        {section !== 'Histórico' && (
          <fieldset
            className="feedback-fieldset"
            disabled={disabled || (data.obsolete && !confirmed)}
          >
            <legend className="sr-only">Notas e avaliação da atividade</legend>
            {section === 'Observações' ? (
              <label className="form-field">
                Observações
                <textarea
                  rows={5}
                  maxLength={4000}
                  value={draft.observations}
                  onChange={(e) => update('observations', e.target.value)}
                />
              </label>
            ) : (
              <>
                <div className="profile-stack">
                  <Card title="Análise da execução">
                    <label className="form-field">
                      Como o aluno executou a atividade?
                      <textarea
                        rows={5}
                        maxLength={4000}
                        value={draft.execution}
                        onChange={(e) => update('execution', e.target.value)}
                        placeholder="Regularidade, ritmo e eventos observados."
                      />
                    </label>
                  </Card>
                  <Card
                    title="Pontos de atenção do treino"
                    aside={
                      <span className="muted small">
                        {draft.points.length}/20
                      </span>
                    }
                  >
                    <p className="muted small">
                      Sensores não confirmam causas ou sensações. Registre a
                      origem e o contexto informado.
                    </p>
                    <div className="feedback-point-form">
                      <label className="form-field">
                        Categoria
                        <Select
                          aria-label="Categoria"
                          value={category}
                          onChange={(e) =>
                            setCategory(e.target.value as typeof category)
                          }
                        >
                          <option value="">Selecione</option>
                          {Object.entries(categories).map(([key, label]) => (
                            <option key={key} value={key}>
                              {label}
                            </option>
                          ))}
                        </Select>
                      </label>
                      <label className="form-field">
                        Origem do contexto
                        <Select
                          aria-label="Origem do contexto"
                          value={source}
                          onChange={(e) =>
                            setSource(e.target.value as typeof source)
                          }
                        >
                          <option value="">Selecione</option>
                          {Object.entries(origins).map(([key, label]) => (
                            <option key={key} value={key}>
                              {label}
                            </option>
                          ))}
                        </Select>
                      </label>
                      <label className="form-field">
                        Escopo
                        <Select
                          aria-label="Escopo"
                          value={scopeKind}
                          onChange={(e) => {
                            setScopeKind(e.target.value as typeof scopeKind);
                            setFrom('');
                            setTo('');
                          }}
                        >
                          <option value="whole">Atividade inteira</option>
                          <option value="distance">
                            Intervalo em metros (km × 1000)
                          </option>
                          <option value="time">
                            Intervalo em segundos decorridos
                          </option>
                        </Select>
                      </label>
                      {scopeKind !== 'whole' && (
                        <div className="feedback-range">
                          <label className="form-field">
                            Início ({scopeKind === 'time' ? 's' : 'm'})
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={from}
                              onChange={(e) => setFrom(e.target.value)}
                            />
                          </label>
                          <label className="form-field">
                            Fim ({scopeKind === 'time' ? 's' : 'm'})
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={to}
                              onChange={(e) => setTo(e.target.value)}
                            />
                          </label>
                        </div>
                      )}
                      <label className="form-field">
                        Contexto do ponto
                        <textarea
                          rows={2}
                          maxLength={1000}
                          value={note}
                          onChange={(e) => setNote(e.target.value)}
                        />
                      </label>
                      <div className="feedback-links">
                        <button
                          type="button"
                          className="button"
                          onClick={addPoint}
                        >
                          Adicionar ponto
                        </button>
                        <button
                          type="button"
                          className="button"
                          onClick={() => {
                            setNote('');
                            setCategory('');
                            setSource('');
                            setFrom('');
                            setTo('');
                          }}
                        >
                          Limpar ponto em edição
                        </button>
                      </div>
                    </div>
                    {!draft.points.length && (
                      <p className="empty-state">
                        Nenhum ponto de atenção registrado.
                      </p>
                    )}
                    {draft.points.map((point) => (
                      <article key={point.id} className="feedback-point">
                        <h3>
                          {categories[point.category]}{' '}
                          <Badge>{scopeLabel(point.scope)}</Badge>
                        </h3>
                        <p className="muted small">{origins[point.source]}</p>
                        <p className="feedback-text">{point.note}</p>
                        <button
                          type="button"
                          className="button"
                          onClick={() =>
                            setDraft((prev) => ({
                              ...prev,
                              points: prev.points.filter(
                                (p) => p.id !== point.id,
                              ),
                            }))
                          }
                          aria-label={`Remover ponto ${categories[point.category]}`}
                        >
                          Remover
                        </button>
                      </article>
                    ))}
                  </Card>
                  <Card title="Decisões para os próximos treinos">
                    <label className="form-field">
                      Decisões técnicas
                      <textarea
                        rows={5}
                        maxLength={4000}
                        value={draft.decisions}
                        onChange={(e) => update('decisions', e.target.value)}
                      />
                    </label>
                    <p className="muted small">
                      Registro técnico; não publica ou prescreve treinos.
                    </p>
                  </Card>
                </div>
                {data.analysis.total > 0 && (
                  <div className="profile-stack">
                    <Card
                      title="Validação dos eventos"
                      aside={<Badge>{draft.verdicts.length} avaliados</Badge>}
                    >
                      <p className="muted small">
                        Avalie os eventos determinísticos com base nas
                        evidências. Hipóteses de IA estão pendentes.
                      </p>
                      <p>
                        {data.analysis.summary ??
                          'Sem análise concluída. Você pode registrar suas observações.'}
                      </p>
                      {data.analysis.total === 0 && (
                        <p className="empty-state">
                          Nenhum evento disponível para avaliação.
                        </p>
                      )}
                      {data.analysis.events.map((event) => (
                        <article key={event.id} className="feedback-point">
                          <h3>{eventLabels[event.type]}</h3>
                          <div className="status-description">
                            <Badge>
                              Voltas {event.previous.ordinal + 1} →{' '}
                              {event.current.ordinal + 1}
                            </Badge>
                            <p className="muted small">
                              Regra {data.analysis.version} ·{' '}
                              {event.direction === 'increase'
                                ? 'aumento'
                                : 'redução'}{' '}
                              de {formatNumber(Math.abs(event.delta))}{' '}
                              {event.type === 'pace_change'
                                ? 's/km'
                                : event.type === 'heart_rate_change'
                                  ? 'bpm'
                                  : 'ciclos/min'}
                            </p>
                          </div>
                          <p>
                            Anterior:{' '}
                            {event.type === 'pace_change'
                              ? `${formatNumber(event.previous.durationSeconds)} s / ${formatNumber(event.previous.distanceMeters)} m`
                              : event.type === 'heart_rate_change'
                                ? formatNumber(
                                    event.previous.heartRateBpm,
                                    ' bpm',
                                  )
                                : formatNumber(
                                    event.previous.cadenceRpm,
                                    ' ciclos/min',
                                  )}{' '}
                            · Atual:{' '}
                            {event.type === 'pace_change'
                              ? `${formatNumber(event.current.durationSeconds)} s / ${formatNumber(event.current.distanceMeters)} m`
                              : event.type === 'heart_rate_change'
                                ? formatNumber(
                                    event.current.heartRateBpm,
                                    ' bpm',
                                  )
                                : formatNumber(
                                    event.current.cadenceRpm,
                                    ' ciclos/min',
                                  )}
                          </p>
                          <label className="form-field">
                            Avaliação de {eventLabels[event.type]} · split{' '}
                            {event.current.ordinal + 1}
                            <Select
                              aria-label={`Avaliação de ${eventLabels[event.type]} · volta ${event.current.ordinal + 1}`}
                              value={
                                draft.verdicts.find(
                                  (v) => v.eventId === event.id,
                                )?.verdict ?? ''
                              }
                              onChange={(e) => {
                                const value = e.target.value as
                                  keyof typeof verdictLabels | '';
                                if (
                                  value &&
                                  !draft.verdicts.some(
                                    (v) => v.eventId === event.id,
                                  ) &&
                                  draft.verdicts.length >= 100
                                ) {
                                  notifyError(
                                    'Limite de 100 avaliações por revisão.',
                                  );
                                  return;
                                }
                                setDraft((prev) => ({
                                  ...prev,
                                  verdicts: [
                                    ...prev.verdicts.filter(
                                      (v) => v.eventId !== event.id,
                                    ),
                                    ...(value
                                      ? [{ eventId: event.id, verdict: value }]
                                      : []),
                                  ],
                                }));
                              }}
                            >
                              <option value="">Não avaliado</option>
                              {Object.entries(verdictLabels).map(
                                ([key, label]) => (
                                  <option key={key} value={key}>
                                    {label}
                                  </option>
                                ),
                              )}
                            </Select>
                          </label>
                        </article>
                      ))}
                      {data.analysis.total > 50 && (
                        <nav
                          className="pagination"
                          aria-label="Páginas de eventos"
                        >
                          <button
                            type="button"
                            className="button"
                            disabled={data.analysis.page === 1}
                            onClick={() => void events(data.analysis.page - 1)}
                          >
                            Eventos anteriores
                          </button>
                          <span>
                            Página {data.analysis.page} · {data.analysis.total}{' '}
                            eventos
                          </span>
                          <button
                            type="button"
                            className="button"
                            disabled={
                              data.analysis.page * 50 >= data.analysis.total
                            }
                            onClick={() => void events(data.analysis.page + 1)}
                          >
                            Próximos eventos
                          </button>
                        </nav>
                      )}
                    </Card>
                  </div>
                )}
              </>
            )}
            <div className="feedback-save">
              <small className="muted">
                Nota interna, visível apenas ao treinador no BalduCore.
              </small>
              <span className="muted small">
                {unsavedPoint
                  ? 'Adicione ou limpe o ponto em edição antes de salvar.'
                  : hasChanges
                    ? 'Há alterações não salvas. Preencha somente o que for útil.'
                    : ''}
              </span>
              <button
                type="button"
                className="button primary-button"
                disabled={(!dirty && !confirmed) || unsavedPoint}
                onClick={() => void save()}
              >
                {busy ? 'Salvando…' : 'Salvar nota'}
              </button>
            </div>
          </fieldset>
        )}
        {section === 'Histórico' && (
          <>
            <div className="feedback-links">
              <button
                type="button"
                className="button"
                disabled={disabled}
                onClick={() => void reload()}
              >
                Recarregar versão salva
              </button>
            </div>
            <Card title="Histórico de notas">
              {!history.total && (
                <p className="empty-state">Nenhuma revisão salva.</p>
              )}
              <div
                className="table-scroll"
                tabIndex={0}
                role="region"
                aria-label="Histórico de revisões da nota"
              >
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Revisão</th>
                      <th>Data</th>
                      <th>Contexto da atividade</th>
                      <th>Ações</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.items.map((item) => (
                      <tr key={item.version}>
                        <td>{item.version}</td>
                        <td>
                          {new Date(item.createdAt).toLocaleString('pt-BR', {
                            timeZone: 'America/Sao_Paulo',
                          })}
                        </td>
                        <td>
                          Revisão {item.inputRevision}
                          {item.inputHash !== data.activity.dataHash ||
                          item.inputRevision !== data.activity.revision
                            ? ' · anterior'
                            : ' · atual'}
                        </td>
                        <td>
                          <RowActions label={`Revisão ${item.version}`}>
                            <button
                              type="button"
                              className="button"
                              disabled={disabled}
                              onClick={() =>
                                void showHistory(history.page, item.version)
                              }
                            >
                              Abrir revisão {item.version}
                            </button>
                          </RowActions>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination
                label="Páginas do histórico"
                page={history.page}
                total={history.total}
                limit={history.limit}
                onLimit={(n) => void showHistory(1, undefined, n)}
                busy={disabled}
                onPage={(n) => void showHistory(n)}
              />
              {view && (
                <>
                  <button
                    type="button"
                    className="button"
                    onClick={() => setView(null)}
                  >
                    Fechar revisão
                  </button>
                  <RevisionView item={view} />
                </>
              )}
            </Card>
          </>
        )}
      </section>
    </main>
  );
}
