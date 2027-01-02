'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Sparkles, Plus } from 'lucide-react';
import { Card } from '../../components/ui';
import { DateInput } from '../../components/date-input';
import { Select } from '../../components/select';
import { useConfirmation } from '../../components/confirmation';
import { notifyError, notifySuccess } from '../../components/toast';
import { mutate } from '../../lib/client-api';
import { monday, shiftDay } from '../assistant/week-dates';
import { agendaToday } from './training-week';
import { goals } from './ai-week';
export type WeekTarget = {
  start: string;
  goal: string;
  sport: string;
  minutes: number;
};
const labels = {
  RUNNING: 'Corrida',
  CYCLING: 'Ciclismo',
  LAP_SWIMMING: 'Natação',
};
type Stats = {
  count: number;
  measured: number;
  seconds: number | null;
  bases: string[];
};
type Cycle = {
  id: string;
  version: number;
  goal: string;
  sport: keyof typeof labels;
  start: string;
  targets: number[];
  weeks: (Stats | null)[];
};
const fmt = (s: string) => s.split('-').reverse().join('/');
const duration = (seconds: number) =>
  Math.floor(seconds / 60) +
  ' min' +
  (seconds % 60 ? ' ' + (seconds % 60) + ' s' : '');
function Progress({ stats, target }: { stats: Stats | null; target: number }) {
  if (!stats) return <span className="muted">Sem registros</span>;
  const { measured, count, bases, seconds } = stats;
  if (seconds === null)
    return <span className="muted">{count} registro(s) sem duração</span>;
  if (bases.length > 1)
    return (
      <span className="muted">
        {count} registros com bases de tempo diferentes
      </span>
    );
  const basis =
    bases[0] === 'timer'
      ? 'tempo ativo'
      : bases[0] === 'elapsed'
        ? 'tempo decorrido'
        : 'duração informada';
  return (
    <div>
      <strong>{duration(Math.round(seconds))}</strong> · {basis}
      {measured < count && (
        <small>
          Parcial · {measured} de {count} com duração
        </small>
      )}
      {!!target && (
        <progress
          aria-label="Duração registrada em relação à meta"
          max={target * 60}
          value={Math.min(seconds, target * 60)}
        />
      )}
    </div>
  );
}
export function TrainingCycles({
  id,
  name,
  onLock,
  onPlan,
}: {
  id: string;
  name: string;
  onLock: (v: boolean) => void;
  onPlan: (week: WeekTarget) => void;
}) {
  const path = '/athletes/' + id + '/planning/cycles';
  const confirm = useConfirmation();
  const [cycles, setCycles] = useState<Cycle[]>();
  const [error, setError] = useState(false);
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<Cycle | null>();
  const [day, setDay] = useState('');
  const [targets, setTargets] = useState<string[]>([]);
  const today = agendaToday();
  const start =
    /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day))
      ? monday(day)
      : '';
  useEffect(() => {
    const ctrl = new AbortController();
    async function load() {
      try {
        const res = await fetch('/api' + path, {
          cache: 'no-store',
          signal: ctrl.signal,
        });
        if (!res.ok) throw new Error();
        const list = await res.json();
        if (!ctrl.signal.aborted) setCycles(list);
      } catch {
        if (!ctrl.signal.aborted) setError(true);
      }
    }
    void load();
    return () => ctrl.abort();
  }, [path, reload]);
  function refresh() {
    setCycles(undefined);
    setError(false);
    setReload((v) => v + 1);
  }
  function edit(c: Cycle | null) {
    setEditing(c);
    onLock(true);
    setDay(c?.start ?? monday(today));
    setTargets(c ? c.targets.map(String) : ['', '', '', '']);
  }
  function close() {
    setEditing(undefined);
    onLock(false);
  }
  async function save(c: Cycle | null, data?: unknown) {
    if (busy) return;
    setBusy(true);
    onLock(true);
    try {
      await mutate(
        c ? path + '/' + c.id + '?version=' + c.version : path,
        !data ? 'DELETE' : c ? 'PUT' : 'POST',
        data,
      );
      notifySuccess(data ? 'Ciclo salvo.' : 'Ciclo excluído.');
      close();
      refresh();
    } catch (e) {
      notifyError(
        e instanceof Error ? e.message : 'Falha ao atualizar o ciclo.',
      );
      if (!data) onLock(false);
    } finally {
      setBusy(false);
    }
  }
  if (editing !== undefined)
    return (
      <Card title={(editing ? 'Editar ciclo de ' : 'Novo ciclo de ') + name}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const fields = new FormData(e.currentTarget);
            void save(editing, {
              start,
              sport: fields.get('sport'),
              goal: fields.get('goal'),
              targets: targets.map(Number),
            });
          }}
        >
          <fieldset className="assistant-stack" disabled={busy}>
            <div className="ai-week-fields">
              <label className="form-field">
                Modalidade
                <Select
                  name="sport"
                  aria-label="Modalidade"
                  defaultValue={editing?.sport ?? 'RUNNING'}
                >
                  {Object.entries(labels).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </Select>
              </label>
              <label className="form-field">
                Objetivo
                <Select
                  name="goal"
                  aria-label="Objetivo"
                  defaultValue={editing?.goal ?? goals[0]}
                >
                  {goals.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </Select>
              </label>
              <div className="form-field">
                Primeira semana
                <DateInput
                  name="cycleDay"
                  aria-label="Primeira semana"
                  required
                  value={day}
                  onChange={setDay}
                />
              </div>
            </div>
            <div>
              <strong>Metas semanais em minutos</strong>
              <p className="muted">
                Cada semana começa na segunda-feira. Use 0 para uma semana de
                descanso.
              </p>
            </div>
            <div className="ai-week-fields">
              {targets.map((value, i) => (
                <label className="form-field" key={i}>
                  Semana {i + 1} {start && '· ' + fmt(shiftDay(start, 7 * i))}
                  <input
                    type="number"
                    min={0}
                    max={10080}
                    required
                    value={value}
                    onChange={(e) =>
                      setTargets(
                        targets.map((t, j) => (i === j ? e.target.value : t)),
                      )
                    }
                  />
                </label>
              ))}
            </div>
            <div className="garmin-step-actions">
              <button
                type="button"
                className="button"
                disabled={targets.length >= 52}
                onClick={() => setTargets([...targets, ''])}
              >
                Adicionar semana
              </button>
              <button
                type="button"
                className="button"
                disabled={targets.length <= 2}
                onClick={() => setTargets(targets.slice(0, -1))}
              >
                Remover última semana
              </button>
            </div>
            <footer className="garmin-plan-footer">
              <button className="button" type="button" onClick={close}>
                Cancelar
              </button>
              <button
                className="button primary-button"
                disabled={!start || busy}
              >
                {busy ? 'Salvando…' : 'Salvar ciclo'}
              </button>
            </footer>
          </fieldset>
        </form>
      </Card>
    );
  return (
    <Card
      className="workout-library"
      title={'Ciclos de ' + name}
      aside={
        <button
          className="button primary-button"
          disabled={busy || !cycles}
          onClick={() => edit(null)}
        >
          <Plus size={16} />
          Novo ciclo
        </button>
      }
    >
      {error ? (
        <div role="alert">
          Não foi possível consultar os ciclos.{' '}
          <button className="button" onClick={refresh}>
            Tentar novamente
          </button>
        </div>
      ) : !cycles ? (
        <p role="status">Consultando ciclos…</p>
      ) : !cycles.length ? (
        <p className="muted">
          Defina uma meta de duração para cada semana e acompanhe os treinos
          registrados.
        </p>
      ) : (
        <>
          <p className="muted">
            O volume inclui todas as atividades reais da modalidade, mesmo fora
            da prescrição. A natação inclui águas abertas.
          </p>
          {cycles.map((c, i) => {
            const last = shiftDay(c.start, c.targets.length * 7 - 1);
            return (
              <details
                key={c.id}
                className="cycle"
                open={i === 0 || (c.start <= today && last >= today)}
              >
                <summary>
                  <strong>
                    {labels[c.sport]} · {c.goal}
                  </strong>{' '}
                  · {fmt(c.start)} a {fmt(last)} · {c.targets.length} semanas
                </summary>
                {c.targets.map((minutes, j) => {
                  const date = shiftDay(c.start, j * 7);
                  const end = shiftDay(date, 6);
                  return (
                    <div
                      key={date}
                      className="cycle-week"
                      aria-current={
                        date <= today && end >= today ? 'date' : undefined
                      }
                    >
                      <div>
                        <strong>Semana {j + 1}</strong>
                        <small>
                          {fmt(date)} a {fmt(end)}
                        </small>
                      </div>
                      <span>
                        {minutes ? 'Meta de ' + minutes + ' min' : 'Descanso'}
                      </span>
                      {date > today ? (
                        <span className="muted">Programada</span>
                      ) : (
                        <Progress target={minutes} stats={c.weeks[j]} />
                      )}
                      <div className="garmin-step-actions">
                        {date <= today && (
                          <Link
                            className="button"
                            href={'/assistente?aluno=' + id + '&dia=' + date}
                          >
                            Analisar semana
                          </Link>
                        )}
                        {minutes > 0 && end >= today && (
                          <button
                            className="button"
                            disabled={busy}
                            onClick={() =>
                              onPlan({
                                start: date,
                                minutes,
                                goal: c.goal,
                                sport: c.sport,
                              })
                            }
                          >
                            <Sparkles size={16} />
                            Planejar com IA
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
                <footer className="garmin-plan-footer">
                  <button
                    className="button"
                    disabled={busy}
                    onClick={async () => {
                      if (
                        await confirm({
                          title: 'Excluir ciclo?',
                          description:
                            'As metas serão excluídas. As atividades e os treinos agendados na Garmin serão mantidos.',
                          action: 'Excluir ciclo',
                        })
                      )
                        await save(c);
                    }}
                  >
                    Excluir ciclo
                  </button>
                  <button
                    disabled={busy}
                    className="button"
                    onClick={() => edit(c)}
                  >
                    Editar ciclo
                  </button>
                </footer>
              </details>
            );
          })}
        </>
      )}
    </Card>
  );
}
