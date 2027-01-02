'use client';
import { useEffect, useRef, useState } from 'react';
import {
  CalendarDays,
  CalendarX2,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Copy,
  Plus,
} from 'lucide-react';
import { Card } from '../../components/ui';

import { runStepLabel, type RunStep } from './workout-image-draft';
import { DateInput } from '../../components/date-input';
import { RowActions } from '../../components/row-actions';
import { mutate } from '../../lib/client-api';
import { notifyError, notifySuccess } from '../../components/toast';

import { shiftDay, monday } from '../assistant/week-dates';
export { monday } from '../assistant/week-dates';
const agendaDate = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/Sao_Paulo',
});
export function agendaToday() {
  return agendaDate.format(new Date());
}

const sports = {
  RUNNING: 'Corrida',
  CYCLING: 'Ciclismo',
  LAP_SWIMMING: 'Natação em piscina',
};
const intensities = {
  WARMUP: 'Aquecimento',
  ACTIVE: 'Parte principal',
  RECOVERY: 'Recuperação',
  COOLDOWN: 'Volta à calma',
};
export type Entry = {
  id: string;
  date: string;
  name: string;
  canRemove: boolean;
  details?: {
    sport: keyof typeof sports;
    poolLength?: number;
    runSteps?: RunStep[];
    steps: { intensity: keyof typeof intensities; minutes: number }[];
    series: { label?: string; reps: number; meters: number; rest: number }[];
  } | null;
};
function volume(details: NonNullable<Entry['details']>) {
  if (details.runSteps?.length)
    return (
      details.runSteps
        .reduce((n, r) => n + r.meters, 0)
        .toLocaleString('pt-BR') + ' m'
    );
  return details.series.length
    ? details.series
        .reduce((n, s) => n + s.reps * s.meters, 0)
        .toLocaleString('pt-BR') + ' m'
    : details.steps.reduce((n, s) => n + s.minutes, 0) + ' min';
}
export function TrainingWeek({
  athleteName,
  athleteId,
  anchor,
  onNavigate,
  onCreate,
  draftDate,
  locked,
  revision,
}: {
  athleteName: string;
  athleteId: string;
  anchor: string;
  onNavigate: (date: string) => void;
  onCreate: (date: string, copy?: Entry) => void;
  draftDate?: string;
  locked: boolean;
  revision: number;
}) {
  const [today, setToday] = useState(agendaToday);
  useEffect(() => {
    const timer = window.setInterval(() => setToday(agendaToday()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const [dragging, setDragging] = useState<Entry | null>(null);
  const [hoverDay, setHoverDay] = useState('');
  const [moving, setMoving] = useState(false);
  const [newDate, setNewDate] = useState('');
  const dateDialog = useRef<HTMLDialogElement>(null);
  async function move(item: Entry, date: string) {
    if (moving || item.date === date) return;
    setMoving(true);
    try {
      await mutate(
        '/athletes/' +
          encodeURIComponent(athleteId) +
          '/garmin/training/schedule/' +
          encodeURIComponent(item.id) +
          '?date=' +
          item.date,
        'PUT',
        { date },
      );
      onNavigate(date);
      notifySuccess(
        'Treino reagendado para ' + date.split('-').reverse().join('/') + '.',
      );
    } catch (error) {
      notifyError(
        error instanceof Error
          ? error.message
          : 'Não foi possível reagendar o treino.',
      );
    } finally {
      dateDialog.current?.close();
      setMoving(false);
      setRetry((v) => v + 1);
    }
  }
  const dialog = useRef<HTMLDialogElement>(null);
  const [removing, setRemoving] = useState(false);
  const [monthly, setMonthly] = useState(false);
  const first = anchor.slice(0, 7) + '-01';
  const nextMonth = shiftDay(first, 31).slice(0, 7) + '-01';
  const start = monday(monthly ? first : anchor);
  const end = monthly
    ? shiftDay(monday(shiftDay(nextMonth, -1)), 6)
    : shiftDay(start, 6);
  const days: string[] = [];
  for (let d = start; d <= end; d = shiftDay(d, 1)) days.push(d);
  const [retry, setRetry] = useState(0);
  const key = [athleteId, start, end, revision, retry].join('/');
  const detailRef = useRef<HTMLElement>(null);
  const entryRef = useRef<HTMLButtonElement | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [result, setResult] = useState<{ key: string; rows: Entry[] | null }>();
  const items = result?.key === key ? result.rows : null;
  const error = result?.key === key && result.rows === null;
  useEffect(() => {
    const ctrl = new AbortController();
    async function load() {
      const rows: Entry[] = [];
      for (let day = start; day <= end; day = shiftDay(day, 7)) {
        const response = await fetch(
          '/api/athletes/' +
            encodeURIComponent(athleteId) +
            '/garmin/training/week?start=' +
            day,
          { signal: ctrl.signal, cache: 'no-store' },
        );
        if (!response.ok) throw new Error();
        rows.push(...(await response.json()));
      }
      return rows;
    }
    load()
      .then((rows) => {
        if (!ctrl.signal.aborted) {
          setSelected(null);
          setResult({ key, rows });
        }
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setResult({ key, rows: null });
      });
    return () => ctrl.abort();
  }, [athleteId, start, end, key]);
  const dateLabel = (s: string, options: Intl.DateTimeFormatOptions) =>
    new Date(s + 'T12:00:00Z').toLocaleDateString('pt-BR', {
      ...options,
      timeZone: 'UTC',
    });
  const active = items?.find((item) => item.id === selected);
  return (
    <Card
      title={monthly ? 'Agenda mensal Garmin' : 'Agenda semanal Garmin'}
      className="training-agenda"
      aside={
        <div className="agenda-period">
          <button
            type="button"
            aria-pressed={!monthly}
            onClick={() => setMonthly(false)}
          >
            Semana
          </button>
          <button
            type="button"
            aria-pressed={monthly}
            onClick={() => setMonthly(true)}
          >
            Mês
          </button>
        </div>
      }
    >
      <div className="garmin-week-nav">
        <strong>
          <CalendarDays size={17} aria-hidden />
          {monthly ? (
            dateLabel(first, { month: 'long', year: 'numeric' })
          ) : (
            <>
              {dateLabel(start, {
                day: 'numeric',
                month: 'short',
                ...(start.slice(0, 4) !== days[6].slice(0, 4)
                  ? { year: 'numeric' }
                  : {}),
              })}{' '}
              a{' '}
              {dateLabel(days[6], {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              })}
            </>
          )}
        </strong>
        <div>
          <button
            type="button"
            className="button"
            onClick={() => onNavigate(today)}
          >
            Hoje
          </button>
          <button
            type="button"
            className="button"
            aria-label={monthly ? 'Mês anterior' : 'Semana anterior'}
            title={monthly ? 'Mês anterior' : 'Semana anterior'}
            onClick={() =>
              onNavigate(
                monthly
                  ? shiftDay(first, -1).slice(0, 7) + '-01'
                  : shiftDay(anchor, -7),
              )
            }
          >
            <ChevronLeft size={17} />
          </button>
          <button
            type="button"
            className="button"
            aria-label={monthly ? 'Próximo mês' : 'Próxima semana'}
            title={monthly ? 'Próximo mês' : 'Próxima semana'}
            onClick={() =>
              onNavigate(monthly ? nextMonth : shiftDay(anchor, 7))
            }
          >
            <ChevronRight size={17} />
          </button>
        </div>
      </div>
      {error ? (
        <div className="agenda-status">
          <CalendarX2 size={22} aria-hidden />
          <div role="status">
            <strong>Agenda indisponível</strong>
            <p>Não foi possível consultar este período na Garmin.</p>
          </div>
          <button
            className="button"
            type="button"
            onClick={() => setRetry((v) => v + 1)}
          >
            <RefreshCw size={15} />
            Tentar novamente
          </button>
          {draftDate === undefined && (
            <button
              type="button"
              className="button"
              disabled={locked || moving}
              onClick={() => onCreate('')}
            >
              <Plus size={16} aria-hidden />
              Criar treino
            </button>
          )}
        </div>
      ) : (
        <>
          <ol
            className={
              monthly ? 'garmin-week-days agenda-month' : 'garmin-week-days'
            }
            aria-busy={items === null}
          >
            {days.map((day) => {
              if (monthly && (day < first || day >= nextMonth))
                return (
                  <li aria-hidden="true" key={day}>
                    <time dateTime={day}>
                      <span>{dateLabel(day, { weekday: 'short' })}</span>
                      <b>{day.slice(-2)}</b>
                    </time>
                  </li>
                );
              const entries = items?.filter((item) => item.date === day);
              return (
                <li
                  key={day}
                  data-draft={draftDate === day || undefined}
                  aria-current={day === today ? 'date' : undefined}
                  className={
                    hoverDay === day ? 'agenda-drop-target' : undefined
                  }
                  onDragOver={(e) => {
                    if (dragging && !moving && dragging.date !== day) {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      setHoverDay(day);
                    }
                  }}
                  onDragLeave={(e) => {
                    if (
                      !e.currentTarget.contains(e.relatedTarget as Node | null)
                    )
                      setHoverDay('');
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragging) void move(dragging, day);
                    setDragging(null);
                    setHoverDay('');
                  }}
                >
                  <button
                    type="button"
                    className="agenda-add"
                    disabled={locked || moving}
                    aria-label={
                      (draftDate === undefined
                        ? 'Criar treino em '
                        : 'Usar no rascunho a data de ') +
                      dateLabel(day, { dateStyle: 'full' })
                    }
                    onClick={() => onCreate(day)}
                  >
                    <time dateTime={day}>
                      <span>{dateLabel(day, { weekday: 'short' })}</span>
                      <b>{day.slice(-2)}</b>
                      {day === today && (
                        <span className="agenda-today">Hoje</span>
                      )}
                    </time>
                    <Plus size={16} aria-hidden />
                  </button>
                  {entries === undefined ? (
                    <div className="agenda-placeholder" />
                  ) : entries.length ? (
                    entries.map((item) => (
                      <button
                        draggable={item.canRemove && !moving}
                        onDragStart={(e) => {
                          if (!item.canRemove || moving) {
                            e.preventDefault();
                            return;
                          }
                          e.dataTransfer.effectAllowed = 'move';
                          e.dataTransfer.setData('text/plain', item.id);
                          setDragging(item);
                        }}
                        onDragEnd={() => {
                          setDragging(null);
                          setHoverDay('');
                        }}
                        className="agenda-entry"
                        title={item.name}
                        type="button"
                        key={item.id}
                        aria-expanded={selected === item.id}
                        onClick={(event) => {
                          entryRef.current = event.currentTarget;
                          setSelected(selected === item.id ? null : item.id);
                          if (selected !== item.id)
                            requestAnimationFrame(() => {
                              detailRef.current?.focus({ preventScroll: true });
                              detailRef.current?.scrollIntoView({
                                block: 'nearest',
                              });
                            });
                        }}
                      >
                        <strong>{item.name}</strong>
                        {item.details && (
                          <small>
                            {sports[item.details.sport]} ·{' '}
                            {volume(item.details)}
                          </small>
                        )}
                      </button>
                    ))
                  ) : !monthly && draftDate !== day ? (
                    <span>Sem treino</span>
                  ) : null}
                  {draftDate === day && (
                    <span className="agenda-draft-label">Rascunho</span>
                  )}
                </li>
              );
            })}
          </ol>
          {items === null && (
            <span className="sr-only" role="status">
              Consultando agenda…
            </span>
          )}
        </>
      )}
      {active && (
        <section
          ref={detailRef}
          tabIndex={-1}
          className="agenda-detail"
          aria-label="Detalhes do treino"
        >
          <header>
            <div>
              <h3>{active.name}</h3>
              {active.details?.poolLength && (
                <p>Piscina de {active.details.poolLength} m</p>
              )}
              <p>
                {dateLabel(active.date, {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                })}
                {active.details &&
                  ' · ' +
                    sports[active.details.sport] +
                    ' · ' +
                    volume(active.details)}
              </p>
            </div>
            <div className="agenda-detail-actions">
              {active.details && (
                <button
                  type="button"
                  className="button"
                  disabled={locked || moving}
                  onClick={() => onCreate('', active)}
                >
                  <Copy size={16} aria-hidden />
                  Duplicar
                </button>
              )}
              {active.canRemove && (
                <RowActions label={active.name}>
                  <button
                    type="button"
                    disabled={moving}
                    onClick={() => {
                      setNewDate(active.date);
                      dateDialog.current?.showModal();
                    }}
                  >
                    Alterar data
                  </button>
                  <button
                    type="button"
                    onClick={() => dialog.current?.showModal()}
                  >
                    Remover da agenda
                  </button>
                </RowActions>
              )}
              <button
                type="button"
                className="button"
                onClick={() => {
                  setSelected(null);
                  entryRef.current?.focus();
                }}
              >
                Fechar
              </button>
            </div>
          </header>
          {active.canRemove && (
            <dialog
              ref={dateDialog}
              className="app-dialog athlete-delete-dialog"
              aria-labelledby="move-title"
              onCancel={(e) => {
                if (moving) e.preventDefault();
              }}
            >
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void move(active, newDate);
                }}
              >
                <div className="dialog-header">
                  <h2 id="move-title">Alterar data do treino</h2>
                </div>
                <p>
                  {active.name} · {athleteName}
                </p>
                <label className="form-field">
                  Nova data
                  <DateInput
                    name="date"
                    aria-label="Nova data"
                    required
                    value={newDate}
                    onChange={setNewDate}
                  />
                </label>
                <div className="athlete-delete-actions">
                  <button
                    type="button"
                    className="button"
                    disabled={moving}
                    onClick={() => dateDialog.current?.close()}
                  >
                    Cancelar
                  </button>
                  <button
                    className="button primary"
                    disabled={moving || newDate === active.date}
                  >
                    {moving ? 'Reagendando…' : 'Salvar data'}
                  </button>
                </div>
              </form>
            </dialog>
          )}
          {active.canRemove && (
            <dialog
              ref={dialog}
              className="app-dialog athlete-delete-dialog"
              aria-labelledby="remove-schedule-title"
              aria-describedby="remove-schedule-description"
              onCancel={(event) => {
                if (removing) event.preventDefault();
              }}
            >
              <div className="dialog-header">
                <h2 id="remove-schedule-title">Remover da agenda?</h2>
              </div>
              <p id="remove-schedule-description">
                O treino <strong>{active.name}</strong> será removido da agenda
                de {athleteName} em{' '}
                {dateLabel(active.date, { dateStyle: 'short' })}. Ele continuará
                na biblioteca Garmin do aluno.
              </p>
              <div className="athlete-delete-actions">
                <button
                  type="button"
                  autoFocus
                  className="button"
                  disabled={removing}
                  onClick={() => dialog.current?.close()}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className="button athlete-delete-confirm"
                  disabled={removing}
                  onClick={async () => {
                    setRemoving(true);
                    try {
                      await mutate(
                        '/athletes/' +
                          encodeURIComponent(athleteId) +
                          '/garmin/training/schedule/' +
                          encodeURIComponent(active.id) +
                          '?date=' +
                          active.date,
                        'DELETE',
                      );
                      dialog.current?.close();
                      setRetry((v) => v + 1);
                      notifySuccess('Treino removido da agenda Garmin.');
                    } catch (error) {
                      dialog.current?.close();
                      notifyError(
                        error instanceof Error
                          ? error.message
                          : 'Não foi possível remover o treino.',
                      );
                    } finally {
                      setRemoving(false);
                    }
                  }}
                >
                  {removing ? 'Removendo…' : 'Remover da agenda'}
                </button>
              </div>
            </dialog>
          )}
          {!active.details ? (
            <p>A Garmin disponibilizou apenas o agendamento deste treino.</p>
          ) : active.details.runSteps?.length ? (
            <ol>
              {active.details.runSteps.map((s, i) => (
                <li key={i}>{runStepLabel(s)}</li>
              ))}
            </ol>
          ) : active.details.series.length ? (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Série</th>
                    <th>Volume</th>
                    <th>Descanso</th>
                  </tr>
                </thead>
                <tbody>
                  {active.details.series.map((s, i) => (
                    <tr key={i}>
                      <td>
                        {s.label && s.label + ' · '}
                        {s.reps} × {s.meters} m
                      </td>
                      <td>{s.reps * s.meters} m</td>
                      <td>{s.rest} s</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <ol>
              {active.details.steps.map((s, i) => (
                <li key={i}>
                  {intensities[s.intensity]} · {s.minutes} min
                </li>
              ))}
            </ol>
          )}
        </section>
      )}
    </Card>
  );
}
