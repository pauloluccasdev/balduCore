'use client';
import { useEffect, useState } from 'react';
import { Plus, UsersRound } from 'lucide-react';
import { Card } from '../../components/ui';
import { DateInput } from '../../components/date-input';
import { useConfirmation } from '../../components/confirmation';
import { notifyError, notifySuccess } from '../../components/toast';
import { mutate } from '../../lib/client-api';
import { WorkoutLibrary, type Model } from './workout-library';
import { WorkoutEditor } from './workout-editor';

type Student = { id: string; name: string };
type Group = {
  id: string;
  name: string;
  version: number;
  members: { athleteId: string }[];
};
const path = '/training-groups';
const url = (group: Group) =>
  path + '/' + group.id + '?version=' + group.version;
const fail = (error: unknown) =>
  notifyError(
    error instanceof Error
      ? error.message
      : 'Não foi possível atualizar o grupo.',
  );

export function TrainingGroups({
  athletes,
  onLock,
  onSent,
}: {
  athletes: Student[];
  onLock: (value: boolean) => void;
  onSent: () => void;
}) {
  const confirm = useConfirmation();
  const [groups, setGroups] = useState<Group[]>();
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<
    { mode: 'edit'; group?: Group } | { mode: 'prepare'; group: Group }
  >();
  function change(next?: typeof view) {
    setView(next);
    onLock(!!next);
  }
  function refresh() {
    setGroups(undefined);
    setError(false);
    setRetry((v) => v + 1);
    change();
  }
  useEffect(() => {
    const ctrl = new AbortController();
    async function load() {
      try {
        const response = await fetch('/api' + path, {
          signal: ctrl.signal,
          cache: 'no-store',
        });
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!ctrl.signal.aborted) setGroups(data);
      } catch {
        if (!ctrl.signal.aborted) setError(true);
      }
    }
    void load();
    return () => ctrl.abort();
  }, [retry]);
  async function remove(group: Group) {
    if (
      !(await confirm({
        title: 'Excluir grupo?',
        description: 'Os alunos e os treinos já agendados serão mantidos.',
        action: 'Excluir grupo',
      }))
    )
      return;
    setBusy(true);
    try {
      await mutate(url(group), 'DELETE');
      notifySuccess('Grupo excluído.');
      refresh();
    } catch (error) {
      fail(error);
    } finally {
      setBusy(false);
    }
  }
  if (view?.mode === 'edit')
    return (
      <EditGroup
        group={view.group}
        athletes={athletes}
        onCancel={() => change()}
        onSaved={refresh}
      />
    );
  if (view?.mode === 'prepare')
    return (
      <PrepareGroup
        group={view.group}
        athletes={athletes.filter((a) =>
          view.group.members.some((m) => m.athleteId === a.id),
        )}
        onBack={refresh}
        onSent={onSent}
      />
    );
  return (
    <Card
      title="Grupos de treino"
      className="workout-library"
      aside={
        <button
          className="button primary-button"
          disabled={!athletes.length || busy}
          onClick={() => change({ mode: 'edit' })}
        >
          <Plus size={16} />
          Novo grupo
        </button>
      }
    >
      {error ? (
        <div role="alert">
          Não foi possível carregar os grupos.{' '}
          <button className="button" onClick={refresh}>
            Tentar novamente
          </button>
        </div>
      ) : !groups ? (
        <p role="status">Carregando grupos…</p>
      ) : groups.length === 0 ? (
        <div className="template-empty">
          <UsersRound aria-hidden />
          <strong>Nenhum grupo cadastrado</strong>
          <p className="muted">
            {athletes.length
              ? 'Agrupe alunos para preparar o mesmo treino e revisar cada envio.'
              : 'Você precisa de alunos com vínculo ativo para criar um grupo.'}
          </p>
        </div>
      ) : (
        groups.map((group) => (
          <article className="template-row" key={group.id}>
            <div>
              <strong>{group.name}</strong>
              <span className="muted">
                {group.members.length}{' '}
                {group.members.length === 1 ? 'aluno ativo' : 'alunos ativos'}
              </span>
            </div>
            <div>
              <button
                className="button"
                disabled={busy}
                onClick={() => change({ mode: 'edit', group })}
              >
                Editar
              </button>
              <button
                className="button"
                disabled={busy}
                onClick={() => remove(group)}
              >
                Excluir
              </button>
              <button
                className="button primary-button"
                disabled={busy || !group.members.length}
                onClick={() => change({ mode: 'prepare', group })}
              >
                Preparar treino
              </button>
            </div>
          </article>
        ))
      )}
    </Card>
  );
}

function EditGroup({
  athletes,
  group,
  onCancel,
  onSaved,
}: {
  athletes: Student[];
  group?: Group;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const [ids, setIds] = useState(group?.members.map((m) => m.athleteId) ?? []);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const filtered = athletes.filter((a) =>
    a.name.toLowerCase().includes(q.trim().toLowerCase()),
  );
  return (
    <Card title={group ? 'Editar grupo' : 'Novo grupo'}>
      <form
        className="athlete-form"
        onSubmit={async (event) => {
          event.preventDefault();
          if (busy) return;
          const name = new FormData(event.currentTarget).get('name');
          setBusy(true);
          try {
            await mutate(group ? url(group) : path, group ? 'PUT' : 'POST', {
              name,
              athleteIds: ids,
            });
            notifySuccess('Grupo salvo.');
            onSaved();
          } catch (error) {
            fail(error);
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="athlete-filters template-filters">
          <label>
            Nome do grupo
            <input
              defaultValue={group?.name}
              placeholder="Ex.: Corrida 5 km"
              name="name"
              required
              maxLength={80}
            />
          </label>
          <label>
            Buscar aluno
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </label>
        </div>
        <fieldset disabled={busy}>
          <legend>Alunos ativos · {ids.length} de 200 selecionados</legend>
          <div className="training-members">
            {!filtered.length && <p>Nenhum aluno encontrado.</p>}
            {filtered.map((a) => (
              <label key={a.id}>
                <input
                  type="checkbox"
                  checked={ids.includes(a.id)}
                  disabled={!ids.includes(a.id) && ids.length >= 200}
                  onChange={(e) =>
                    setIds(
                      e.target.checked
                        ? [...ids, a.id]
                        : ids.filter((id) => id !== a.id),
                    )
                  }
                />
                {a.name}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="garmin-plan-footer">
          <button
            type="button"
            className="button"
            disabled={busy}
            onClick={onCancel}
          >
            Cancelar
          </button>
          <button
            className="button primary-button"
            disabled={busy || !ids.length}
          >
            Salvar grupo
          </button>
        </div>
      </form>
    </Card>
  );
}

function PrepareGroup({
  group,
  athletes,
  onBack,
  onSent,
}: {
  group: Group;
  athletes: Student[];
  onBack: () => void;
  onSent: () => void;
}) {
  const confirm = useConfirmation();
  const [model, setModel] = useState<Model>();
  const [date, setDate] = useState('');
  const [sent, setSent] = useState<Record<string, string>>({});
  const [review, setReview] = useState<Student>();
  const [checking, setChecking] = useState(false);
  const [individualDate, setIndividualDate] = useState('');
  const [requestId, setRequestId] = useState('');
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(false);
  const count = Object.keys(sent).length;
  async function open(student: Student) {
    setChecking(true);
    try {
      const response = await fetch('/api/athletes/' + student.id + '/garmin', {
        cache: 'no-store',
      });
      if (!response.ok)
        throw new Error('Não foi possível consultar a conexão Garmin.');
      if (!(await response.json()).trainingAvailable)
        throw new Error(
          student.name + ' precisa autorizar o envio de treinos na Garmin.',
        );
      setRequestId('');
      setIndividualDate(date);
      setReview(student);
    } catch (error) {
      fail(error);
    } finally {
      setChecking(false);
    }
  }
  if (review && model)
    return (
      <WorkoutEditor
        recipient={review.name}
        athleteId={review.id}
        copy={model}
        date={individualDate}
        setDate={setIndividualDate}
        requestId={requestId}
        setRequestId={setRequestId}
        busy={busy}
        setBusy={setBusy}
        importPending={pending}
        setImportPending={setPending}
        onCancel={async () => {
          if (
            await confirm({
              title: 'Voltar ao grupo?',
              description:
                'Os ajustes desta revisão serão descartados. Os treinos já enviados serão mantidos.',
              action: 'Voltar ao grupo',
            })
          )
            setReview(undefined);
        }}
        onScheduled={(day) => {
          setSent({ ...sent, [review.id]: day });
          setReview(undefined);
          onSent();
        }}
      />
    );
  return (
    <>
      <Card
        title={group.name}
        className="workout-library"
        aside={
          <button
            className="button"
            disabled={checking}
            onClick={async () => {
              if (
                !model ||
                count === athletes.length ||
                (await confirm({
                  title: 'Encerrar revisão?',
                  description:
                    'O progresso desta revisão será fechado. Treinos enviados continuarão na Garmin.',
                  action: 'Encerrar revisão',
                }))
              )
                onBack();
            }}
          >
            Voltar aos grupos
          </button>
        }
      >
        {!model ? (
          <p className="muted">
            Escolha um modelo da biblioteca para os {athletes.length} alunos do
            grupo.
          </p>
        ) : (
          <>
            <div className="group-date">
              <div>
                <strong>{model.name}</strong>
                <p className="muted">
                  {count} de {athletes.length} enviados nesta revisão
                </p>
              </div>
              {!count ? (
                <label className="form-field">
                  Data do grupo
                  <DateInput
                    name="group-date"
                    aria-label="Data do grupo"
                    value={date}
                    onChange={setDate}
                    required
                  />
                </label>
              ) : (
                <span>
                  Data do grupo · {date.split('-').reverse().join('/')}
                </span>
              )}
              {!count && (
                <button
                  className="button"
                  disabled={checking}
                  onClick={() => setModel(undefined)}
                >
                  Trocar modelo
                </button>
              )}
            </div>
            <p className="muted">
              Revise cada aluno antes de enviar. O progresso desta revisão fica
              disponível até sair ou recarregar a página.
            </p>
            {athletes.map((student) => (
              <article key={student.id} className="template-row">
                <strong>{student.name}</strong>
                {sent[student.id] ? (
                  <span className="tone-success">
                    Enviado · {sent[student.id].split('-').reverse().join('/')}
                  </span>
                ) : (
                  <button
                    type="button"
                    className="button"
                    disabled={checking || !/^\d{4}-\d{2}-\d{2}$/.test(date)}
                    onClick={() => open(student)}
                  >
                    Revisar treino
                  </button>
                )}
              </article>
            ))}
          </>
        )}
      </Card>
      {!model && <WorkoutLibrary locked={false} onUse={setModel} />}
    </>
  );
}
