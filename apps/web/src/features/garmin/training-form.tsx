'use client';
import { useConfirmation } from '../../components/confirmation';
import { WorkoutLibrary, type Model } from './workout-library';
import type { Entry } from './workout-preview';
import { TrainingWeek, agendaToday } from './training-week';
import { useRef, useState } from 'react';
import type { RunStep, SwimSeries } from './workout-image-draft';
import { SwimSeriesDialog } from './swim-series-dialog';
import { RowActions } from '../../components/row-actions';
import { WorkoutImageImport } from './workout-image-import';
import { DateInput } from '../../components/date-input';
import { Select } from '../../components/select';
import { Plus } from 'lucide-react';
import { Card } from '../../components/ui';
import { notifySuccess, notifyError } from '../../components/toast';
import { mutate } from '../../lib/client-api';

export function TrainingForm({
  athleteId,
  athleteName,
  children,
}: {
  children: React.ReactNode;
  athleteId?: string;
  athleteName: string;
}) {
  const confirm = useConfirmation();
  const [library, setLibrary] = useState(false);
  const [editing, setEditing] = useState<{ model?: Model } | null>(null);
  const [anchor, setAnchor] = useState(agendaToday);
  const [revision, setRevision] = useState(0);
  const [copyVersion, setCopyVersion] = useState(0);
  const [draft, setDraft] = useState<{
    date: string;
    copy?: Entry | Model;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [importPending, setImportPending] = useState(false);
  const editorState = { busy, setBusy, importPending, setImportPending };
  const editorRef = useRef<HTMLDivElement>(null);
  const [requestId, setRequestId] = useState('');
  async function openDraft(date: string, copy?: Entry | Model) {
    if (
      copy &&
      draft &&
      !(await confirm({
        title: 'Substituir rascunho?',
        description:
          'A cópia do treino vai substituir o rascunho atual. As alterações não salvas serão perdidas.',
        action: 'Substituir',
      }))
    )
      return;
    setLibrary(false);
    if (copy) setCopyVersion((v) => v + 1);
    if (copy || date !== draft?.date) setRequestId('');
    setDraft(copy ? { date, copy } : { ...draft, date });
    requestAnimationFrame(() => {
      editorRef.current?.scrollIntoView({ block: 'start' });
      editorRef.current
        ?.querySelector<HTMLInputElement>('input[name="name"]')
        ?.focus({ preventScroll: true });
    });
  }
  function closeDraft() {
    setDraft(null);
    setRequestId('');
    document
      .querySelector<HTMLButtonElement>('.agenda-period [aria-pressed="true"]')
      ?.focus();
  }
  return (
    <>
      <nav className="planning-tabs" aria-label="Planejamento">
        <button
          type="button"
          aria-pressed={!library}
          disabled={!!editing}
          onClick={() => setLibrary(false)}
        >
          Calendário
        </button>
        <button
          type="button"
          aria-pressed={library}
          disabled={busy || importPending}
          onClick={() => setLibrary(true)}
        >
          Biblioteca
        </button>
      </nav>
      <div hidden={library}>
        {athleteId ? (
          <TrainingWeek
            athleteName={athleteName}
            athleteId={athleteId}
            anchor={anchor}
            onNavigate={setAnchor}
            revision={revision}
            locked={busy || importPending}
            draftDate={draft?.date}
            onCreate={openDraft}
          />
        ) : (
          children
        )}
      </div>
      {library && !editing && (
        <WorkoutLibrary
          locked={busy || importPending}
          onEdit={(model) => setEditing({ model })}
          onUse={
            athleteId
              ? (model) => openDraft(draft?.date ?? '', model)
              : undefined
          }
        />
      )}
      {editing && (
        <WorkoutEditor
          {...editorState}
          templateMode
          copy={editing.model}
          date=""
          setDate={() => {}}
          requestId=""
          setRequestId={() => {}}
          onScheduled={() => setEditing(null)}
          onCancel={async () => {
            if (
              await confirm({
                title: 'Descartar alterações?',
                description: 'As alterações feitas no modelo serão perdidas.',
                action: 'Descartar',
              })
            )
              setEditing(null);
          }}
        />
      )}
      {draft && (
        <div hidden={library} ref={editorRef} className="agenda-editor">
          <WorkoutEditor
            key={copyVersion}
            {...editorState}
            athleteId={athleteId}
            copy={draft.copy}
            date={draft.date}
            setDate={(date) => setDraft({ ...draft, date })}
            requestId={requestId}
            setRequestId={setRequestId}
            onCancel={async () => {
              if (
                await confirm({
                  title: 'Descartar rascunho?',
                  description:
                    'Você perderá as alterações feitas neste treino. A agenda da Garmin permanecerá como está.',
                  action: 'Descartar rascunho',
                })
              )
                closeDraft();
            }}
            onScheduled={(day) => {
              setAnchor(day);
              setRevision((v) => v + 1);
              closeDraft();
            }}
          />
        </div>
      )}
    </>
  );
}
function WorkoutEditor({
  templateMode = false,
  athleteId,
  copy,
  date,
  setDate,
  busy,
  setBusy,
  importPending,
  setImportPending,
  requestId,
  setRequestId,
  onCancel,
  onScheduled,
}: {
  templateMode?: boolean;
  athleteId?: string;
  copy?: Entry | Model;
  date: string;
  setDate: (date: string) => void;
  busy: boolean;
  setBusy: (busy: boolean) => void;
  importPending: boolean;
  setImportPending: (pending: boolean) => void;
  requestId: string;
  setRequestId: (id: string) => void;
  onCancel: () => void;
  onScheduled: (date: string) => void;
}) {
  const details = copy?.details;
  const pool = details?.poolLength;
  const [name, setName] = useState(copy?.name ?? '');
  const [poolChoice, setPoolChoice] = useState(
    pool === 25 || pool === 50 ? String(pool) : pool ? 'custom' : '',
  );
  const [sport, setSport] = useState<string>(details?.sport ?? '');
  const [series, setSeries] = useState<SwimSeries[]>(details?.series ?? []);
  const [editor, setEditor] = useState<{
    index: number;
    insert: boolean;
  } | null>(null);
  const [runSteps, setRunSteps] = useState<RunStep[]>(details?.runSteps ?? []);
  const [steps, setSteps] = useState<{ intensity: string; minutes: number }[]>(
    details?.steps.length
      ? details.steps
      : [{ intensity: 'ACTIVE', minutes: 30 }],
  );
  const [savingModel, setSavingModel] = useState(false);
  const [sent, setSent] = useState(false);

  function edited() {
    setRequestId('');
    setSent(false);
  }
  return (
    <Card
      title={
        templateMode
          ? copy
            ? 'Editar modelo'
            : 'Novo modelo'
          : copy && 'date' in copy
            ? 'Duplicar treino na Garmin'
            : 'Agendar treino na Garmin'
      }
      aside={
        <button
          className="button"
          type="button"
          disabled={busy || importPending}
          onClick={onCancel}
        >
          Descartar
        </button>
      }
    >
      <form
        className="garmin-training-form"
        data-template={templateMode || undefined}
        onChange={edited}
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy || sent || importPending) return;
          const fields = new FormData(e.currentTarget);
          const workout = {
            name: fields.get('name'),
            sport: fields.get('sport'),
            ...(sport === 'LAP_SWIMMING' && fields.get('poolLength')
              ? { poolLength: Number(fields.get('poolLength')) }
              : {}),
            steps: series.length || runSteps.length ? [] : steps,
            ...(runSteps.length && { runSteps }),
            ...(series.length ? { series } : {}),
          };
          setBusy(true);
          try {
            if (
              templateMode ||
              (e.nativeEvent as SubmitEvent).submitter?.getAttribute(
                'value',
              ) === 'template'
            ) {
              setSavingModel(true);
              const existing =
                templateMode && copy && 'version' in copy ? copy : null;
              await mutate(
                existing
                  ? '/workout-templates/' +
                      existing.id +
                      '?version=' +
                      existing.version
                  : '/workout-templates',
                existing ? 'PUT' : 'POST',
                workout,
              );
              notifySuccess('Modelo salvo na biblioteca.');
              if (templateMode) onScheduled('');
              return;
            }
            if (!athleteId) return;
            const id = requestId || crypto.randomUUID();
            setRequestId(id);
            await mutate(
              '/athletes/' + athleteId + '/garmin/training',
              'POST',
              { id, date: fields.get('date'), ...workout },
            );
            setSent(true);
            notifySuccess('Treino agendado na Garmin.');
            onScheduled(date);
          } catch (err) {
            notifyError(
              err instanceof Error ? err.message : 'Falha ao agendar treino.',
            );
          } finally {
            setSavingModel(false);
            setBusy(false);
          }
        }}
      >
        <fieldset disabled={busy} className="garmin-plan">
          <div
            className={
              sport === 'LAP_SWIMMING'
                ? 'garmin-plan-fields swim-fields'
                : 'garmin-plan-fields'
            }
          >
            <label className="form-field">
              Nome do treino
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nome do treino"
                required
                name="name"
                maxLength={100}
              />
            </label>
            {!templateMode && (
              <div className="form-field">
                <label htmlFor="plan-date">Data do treino</label>
                <DateInput
                  required
                  id="plan-date"
                  aria-label="Data do treino"
                  name="date"
                  value={date}
                  onChange={(value) => {
                    edited();
                    setDate(value);
                  }}
                />
              </div>
            )}{' '}
            <div className="form-field">
              <label
                htmlFor={templateMode ? 'template-plan-sport' : 'plan-sport'}
              >
                Modalidade
              </label>
              <Select
                id={templateMode ? 'template-plan-sport' : 'plan-sport'}
                name="sport"
                disabled={importPending}
                value={sport}
                onChange={(e) => {
                  edited();
                  setRunSteps([]);
                  setSeries([]);
                  setPoolChoice('');
                  setSport(e.target.value);
                }}
              >
                <option value="" disabled>
                  Selecione a modalidade
                </option>
                <option value="RUNNING">Corrida</option>
                <option value="CYCLING">Ciclismo</option>
                <option value="LAP_SWIMMING">Natação em piscina</option>
              </Select>
            </div>
            {sport === 'LAP_SWIMMING' && (
              <div className="form-field">
                <label
                  htmlFor={templateMode ? 'template-plan-pool' : 'plan-pool'}
                >
                  Comprimento da piscina
                </label>
                <Select
                  id={templateMode ? 'template-plan-pool' : 'plan-pool'}
                  value={poolChoice}
                  disabled={busy}
                  name={poolChoice === 'custom' ? undefined : 'poolLength'}
                  onChange={(e) => {
                    edited();
                    setPoolChoice(e.target.value);
                  }}
                >
                  <option value="">Não informado</option>
                  <option value="25">25 m</option>
                  <option value="50">50 m</option>
                  <option value="custom">Outro comprimento</option>
                </Select>
                {poolChoice === 'custom' && (
                  <label className="form-field">
                    Comprimento em metros
                    <input
                      type="number"
                      defaultValue={pool}
                      name="poolLength"
                      min="0.01"
                      step="0.01"
                      required
                      inputMode="decimal"
                      placeholder="Ex.: 33,33"
                    />
                  </label>
                )}
              </div>
            )}
          </div>
          <WorkoutImageImport
            sport={sport}
            onPending={setImportPending}
            onApply={(draft) => {
              edited();
              if (draft.date) setDate(draft.date);
              if (draft.name) setName(draft.name);
              setRunSteps(draft.runSteps);
              setSeries(draft.series);
              if (draft.steps.length) setSteps(draft.steps);
            }}
          />
          {runSteps.length ? (
            <section className="garmin-plan-steps">
              <header>
                <h3>Etapas de corrida</h3>
                <span>
                  {runSteps
                    .reduce((n, s) => n + s.meters, 0)
                    .toLocaleString('pt-BR')}{' '}
                  m no total
                </span>
              </header>
              {runSteps.map((step, i) => (
                <fieldset key={i} className="garmin-plan-fields">
                  <legend>
                    Etapa {i + 1}
                    {(step.label || step.phase) &&
                      ' · ' + (step.label ?? step.phase)}
                    {step.zone && ' · ' + step.zone}
                  </legend>
                  <label className="form-field">
                    Distância (m)
                    <input
                      type="number"
                      required
                      min={1}
                      value={step.meters || ''}
                      onChange={(e) =>
                        setRunSteps(
                          runSteps.map((r, j) =>
                            i === j
                              ? { ...r, meters: Number(e.target.value) }
                              : r,
                          ),
                        )
                      }
                    />
                  </label>
                  {(['fast', 'slow'] as const).map((key) => (
                    <label key={key} className="form-field">
                      {key === 'fast'
                        ? 'Ritmo mais rápido'
                        : 'Ritmo mais lento'}{' '}
                      (min/km)
                      <input
                        required
                        pattern="[0-9]{1,2}:[0-5][0-9]"
                        value={step[key]}
                        onChange={(e) =>
                          setRunSteps(
                            runSteps.map((r, j) =>
                              i === j ? { ...r, [key]: e.target.value } : r,
                            ),
                          )
                        }
                      />
                    </label>
                  ))}
                </fieldset>
              ))}
            </section>
          ) : series.length ? (
            <section className="garmin-plan-steps">
              <header>
                <h3>Séries de natação</h3>
                <span>
                  {series
                    .reduce((sum, r) => sum + r.reps * r.meters, 0)
                    .toLocaleString('pt-BR')}{' '}
                  m no total
                </span>
              </header>
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Série</th>
                      <th>Volume</th>
                      <th>Descanso</th>
                      <th>Ações</th>
                    </tr>
                  </thead>
                  <tbody>
                    {series.map((r, i) => (
                      <tr key={i}>
                        <td>
                          {r.label && r.label + ' · '}
                          {r.reps} × {r.meters} m
                        </td>
                        <td>{(r.reps * r.meters).toLocaleString('pt-BR')} m</td>
                        <td>{r.rest} s</td>
                        <td>
                          <RowActions label={'Série ' + (i + 1)}>
                            <button
                              type="button"
                              className="button"
                              onClick={() =>
                                setEditor({ index: i, insert: false })
                              }
                            >
                              Editar série
                            </button>
                            <button
                              type="button"
                              className="button"
                              onClick={() =>
                                setEditor({ index: i + 1, insert: true })
                              }
                            >
                              Inserir série abaixo
                            </button>
                            <button
                              type="button"
                              className="button"
                              disabled={series.length === 1}
                              onClick={() => {
                                edited();
                                setSeries(
                                  series.filter((_, index) => index !== i),
                                );
                              }}
                            >
                              Remover série
                            </button>
                          </RowActions>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="form-hint">
                Descanso após cada repetição, exceto a última do treino.
              </p>
              <div className="garmin-step-actions">
                <button
                  type="button"
                  className="button"
                  onClick={() =>
                    setEditor({ index: series.length, insert: true })
                  }
                >
                  <Plus size={16} aria-hidden />
                  Adicionar série
                </button>
                <button
                  type="button"
                  className="button"
                  onClick={() => {
                    edited();
                    setSeries([]);
                  }}
                >
                  Voltar às etapas por tempo
                </button>
              </div>
              {editor && (
                <SwimSeriesDialog
                  title={
                    editor.insert
                      ? 'Adicionar série'
                      : 'Editar série ' + (editor.index + 1)
                  }
                  initial={editor.insert ? undefined : series[editor.index]}
                  onClose={() => setEditor(null)}
                  onSave={(row) => {
                    const next = series.slice();
                    next.splice(editor.index, editor.insert ? 0 : 1, row);
                    if (
                      next.reduce(
                        (sum, r) => sum + r.reps * (r.rest ? 2 : 1),
                        0,
                      ) -
                        (next.at(-1)?.rest ? 1 : 0) >
                      100
                    ) {
                      return 'O treino excede o limite de 100 etapas, contando as repetições e os descansos.';
                    }
                    edited();
                    setSeries(next);
                    setEditor(null);
                  }}
                />
              )}
            </section>
          ) : (
            <section className="garmin-plan-steps">
              <header>
                <h3>Etapas do treino</h3>
                <span>
                  {steps.reduce((total, step) => total + step.minutes, 0)} min
                  no total
                </span>
              </header>
              {steps.map((step, i) => (
                <div className="garmin-plan-step" key={i}>
                  <div className="form-field">
                    <label htmlFor={'step-' + i}>Etapa {i + 1}</label>
                    <Select
                      id={'step-' + i}
                      value={step.intensity}
                      onChange={(e) => {
                        edited();
                        setSteps(
                          steps.map((s, j) =>
                            j === i ? { ...s, intensity: e.target.value } : s,
                          ),
                        );
                      }}
                    >
                      <option value="WARMUP">Aquecimento</option>
                      <option value="ACTIVE">Parte principal</option>
                      <option value="RECOVERY">Recuperação</option>
                      <option value="COOLDOWN">Volta à calma</option>
                    </Select>
                  </div>
                  <label className="form-field">
                    Duração (min)
                    <input
                      type="number"
                      required
                      min={1}
                      max={sport === 'LAP_SWIMMING' ? 59 : 600}
                      value={step.minutes || ''}
                      onChange={(e) =>
                        setSteps(
                          steps.map((s, j) =>
                            j === i
                              ? { ...s, minutes: Number(e.target.value) }
                              : s,
                          ),
                        )
                      }
                    />
                  </label>
                </div>
              ))}
              <div className="garmin-step-actions">
                <button
                  className="button"
                  type="button"
                  disabled={steps.length >= 100}
                  onClick={() => {
                    setSent(false);
                    setRequestId('');
                    setSteps([...steps, { intensity: 'ACTIVE', minutes: 5 }]);
                  }}
                >
                  <Plus size={16} aria-hidden /> Adicionar etapa
                </button>
                {steps.length > 1 && (
                  <button
                    className="button"
                    type="button"
                    onClick={() => {
                      setSent(false);
                      setRequestId('');
                      setSteps(steps.slice(0, -1));
                    }}
                  >
                    Remover última etapa
                  </button>
                )}
              </div>
            </section>
          )}
          <footer className="garmin-plan-footer">
            {!templateMode && (
              <button
                className="button"
                type="submit"
                formNoValidate
                value="template"
                disabled={!sport || busy || importPending}
              >
                {savingModel ? 'Salvando…' : 'Salvar como modelo'}
              </button>
            )}
            <button
              className="button primary-button"
              disabled={!sport || sent || busy || importPending}
            >
              {templateMode
                ? busy
                  ? 'Salvando…'
                  : 'Salvar modelo'
                : busy && !savingModel
                  ? 'Enviando…'
                  : sent
                    ? 'Treino agendado'
                    : 'Confirmar e enviar à Garmin'}
            </button>
          </footer>
        </fieldset>
      </form>
    </Card>
  );
}
