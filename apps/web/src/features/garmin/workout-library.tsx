'use client';
import { useEffect, useState } from 'react';
import { BookOpen, Pencil, Plus, Trash2 } from 'lucide-react';
import { Card } from '../../components/ui';
import { Select } from '../../components/select';
import { useConfirmation } from '../../components/confirmation';
import { notifyError, notifySuccess } from '../../components/toast';
import { mutate } from '../../lib/client-api';
import { WorkoutPreview, sports, volume, type Entry } from './workout-preview';

export type Model = Pick<Entry, 'id' | 'name'> & {
  version: number;
  details: NonNullable<Entry['details']>;
};
type Result = { items: Model[]; total: number };
export function WorkoutLibrary({
  onEdit,
  onUse,
  locked,
}: {
  onEdit?: (model?: Model) => void;
  onUse?: (model: Model) => void;
  locked: boolean;
}) {
  const confirm = useConfirmation();
  const [q, setQ] = useState('');
  const [sport, setSport] = useState('');
  const [page, setPage] = useState(1);
  const [retry, setRetry] = useState(0);
  const [deleting, setDeleting] = useState(false);
  const [result, setResult] = useState<{ key: string; data?: Result }>();
  const params = new URLSearchParams({
    q,
    page: String(page),
    ...(sport && { sport }),
  }).toString();
  const key = params + ':' + retry;
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch('/api/workout-templates?' + params, {
          signal: controller.signal,
          cache: 'no-store',
        });
        if (!response.ok) throw new Error();
        const data: Result = await response.json();
        if (!controller.signal.aborted) setResult({ key, data });
      } catch {
        if (!controller.signal.aborted) setResult({ key });
      }
    }, 180);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [params, key]);
  async function remove(model: Model) {
    if (
      !(await confirm({
        title: 'Excluir modelo?',
        description:
          '“' +
          model.name +
          '” será removido da biblioteca. Os treinos agendados serão mantidos.',
        action: 'Excluir modelo',
      }))
    )
      return;
    setDeleting(true);
    try {
      await mutate(
        '/workout-templates/' + model.id + '?version=' + model.version,
        'DELETE',
      );
      notifySuccess('Modelo excluído.');
      if (result?.data?.items.length === 1 && page > 1) setPage(page - 1);
    } catch (error) {
      notifyError(
        error instanceof Error
          ? error.message
          : 'Não foi possível excluir o modelo.',
      );
    } finally {
      setDeleting(false);
      setRetry((v) => v + 1);
    }
  }
  const data = result?.data;
  return (
    <Card
      title="Biblioteca de treinos"
      className="workout-library"
      aside={
        onEdit && (
          <button
            className="button primary-button"
            disabled={locked || deleting}
            onClick={() => onEdit()}
          >
            <Plus size={16} aria-hidden />
            Novo modelo
          </button>
        )
      }
    >
      <div className="athlete-filters template-filters">
        <label>
          Buscar modelo
          <input
            type="search"
            placeholder="Nome do treino"
            maxLength={100}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
          />
        </label>
        <label>
          Modalidade
          <Select
            aria-label="Modalidade dos modelos"
            value={sport}
            onChange={(e) => {
              setSport(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Todas</option>
            {Object.entries(sports).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </label>
      </div>
      {!onUse && (
        <p className="muted">
          Para agendar um modelo, selecione um aluno com envio de treinos
          autorizado na Garmin.
        </p>
      )}
      {result?.key !== key ? (
        <p role="status">Carregando modelos…</p>
      ) : !data ? (
        <div role="alert">
          Não foi possível carregar a biblioteca.{' '}
          <button className="button" onClick={() => setRetry((v) => v + 1)}>
            Tentar novamente
          </button>
        </div>
      ) : (
        <>
          {!data.items.length && (
            <div className="template-empty">
              <BookOpen aria-hidden size={26} />
              <strong>
                {q || sport
                  ? 'Nenhum modelo encontrado'
                  : 'Sua biblioteca está vazia'}
              </strong>
              <p className="muted">
                {q || sport
                  ? 'Tente outro nome ou modalidade.'
                  : 'Crie um modelo ou salve um treino do calendário para reutilizar com outros alunos.'}
              </p>
            </div>
          )}
          {data.items.map((model) => (
            <article className="template-row" key={model.id}>
              <details>
                <summary>
                  <strong>{model.name}</strong>
                  <span>
                    {sports[model.details.sport]} · {volume(model.details)}
                    {model.details.poolLength
                      ? ' · Piscina de ' + model.details.poolLength + ' m'
                      : ''}
                  </span>
                </summary>
                <WorkoutPreview details={model.details} />
              </details>
              <div>
                {onEdit && (
                  <>
                    {' '}
                    <button
                      className="icon-button"
                      disabled={locked || deleting}
                      title="Editar modelo"
                      aria-label={'Editar ' + model.name}
                      onClick={() => onEdit(model)}
                    >
                      <Pencil size={16} />
                    </button>
                    <button
                      className="icon-button"
                      disabled={locked || deleting}
                      title="Excluir modelo"
                      aria-label={'Excluir ' + model.name}
                      onClick={() => remove(model)}
                    >
                      <Trash2 size={16} />
                    </button>
                  </>
                )}{' '}
                {onUse && (
                  <button
                    className="button"
                    disabled={locked || deleting}
                    onClick={() => onUse(model)}
                  >
                    Usar modelo
                  </button>
                )}
              </div>
            </article>
          ))}
          {(data.total > 5 || page > 1) && (
            <div className="template-pages">
              <button
                className="button"
                disabled={page === 1}
                onClick={() => setPage(page - 1)}
              >
                Anterior
              </button>
              <span>Página {page}</span>
              <button
                className="button"
                disabled={page * 5 >= data.total}
                onClick={() => setPage(page + 1)}
              >
                Próxima
              </button>
            </div>
          )}
        </>
      )}
    </Card>
  );
}
