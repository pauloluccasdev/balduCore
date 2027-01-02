'use client';
import { useState } from 'react';
import { ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
import { useConfirmation } from '../../components/confirmation';
import { Select } from '../../components/select';
import { Card } from '../../components/ui';
import { mutate } from '../../lib/client-api';
import { monday, shiftDay } from '../assistant/week-dates';
import { agendaToday } from './training-week';
import { WorkoutEditor, type DraftSession } from './workout-editor';
import { sports, volume, WorkoutPreview } from './workout-preview';

import type { WeekTarget } from './training-cycles';
export const goals = ['Base aeróbica', 'Recuperação', 'Ritmo', 'Resistência'];
type Week = {
  summary: string;
  evidence: string[];
  sessions: (DraftSession & { sent?: boolean })[];
};
const weekdays = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const format = (date: string) => date.split('-').reverse().join('/');
export function AIWeek({
  target,
  onWeek,
  id,
  name,
  garmin,
  onLock,
  onSent,
}: {
  target?: WeekTarget;
  onWeek: (value: boolean) => void;
  id: string;
  name: string;
  garmin: boolean;
  onLock: (locked: boolean) => void;
  onSent: (day: string) => void;
}) {
  const confirm = useConfirmation();
  const today = agendaToday();
  const [start, setStart] = useState(
    () => target?.start ?? shiftDay(monday(today), 7),
  );
  const [days, setDays] = useState([0, 2, 4]);
  const [sport, setSport] = useState(target?.sport ?? 'RUNNING');
  const [goal, setGoal] = useState(target?.goal ?? goals[0]);
  const [minutes, setMinutes] = useState('40');
  const [week, setWeek] = useState<Week>();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [index, setIndex] = useState<number>();
  const [date, setDate] = useState('');
  const [busy, setBusy] = useState(false);
  const [importPending, setImportPending] = useState(false);
  const [requestId, setRequestId] = useState('');
  const weeklyMinutes =
    target?.sport === sport && target.start === start
      ? target.minutes
      : undefined;
  const available = days
    .filter((d) => shiftDay(start, d) >= today)
    .sort((a, b) => a - b);
  function close() {
    setIndex(undefined);
    setRequestId('');
    onLock(false);
  }
  if (week && index !== undefined)
    return (
      <WorkoutEditor
        recipient={name}
        athleteId={garmin ? id : undefined}
        copy={week.sessions[index]}
        {...{
          date,
          setDate,
          busy,
          setBusy,
          importPending,
          setImportPending,
          requestId,
          setRequestId,
        }}
        onCancel={async () => {
          if (
            await confirm({
              title: 'Descartar alterações?',
              description: 'A última versão do rascunho será mantida.',
              action: 'Descartar',
            })
          )
            close();
        }}
        onDraft={(session, sent) => {
          setWeek({
            ...week,
            sessions: week.sessions
              .map((s, i) => (i === index ? { ...session, sent } : s))
              .sort((a, b) => a.date.localeCompare(b.date)),
          });
          close();
        }}
        onScheduled={onSent}
      />
    );
  if (week)
    return (
      <Card
        title={'Semana de ' + name}
        aside={
          <button
            type="button"
            className="button"
            onClick={async () => {
              if (
                week.sessions.every((s) => s.sent) ||
                (await confirm({
                  title: 'Preparar outra semana?',
                  description:
                    'Os rascunhos serão descartados. Os treinos já enviados continuam na Garmin.',
                  action: 'Continuar',
                }))
              ) {
                setWeek(undefined);
                onWeek(false);
              }
            }}
          >
            Novo planejamento
          </button>
        }
      >
        <div className="assistant-stack">
          <p className="muted">
            {format(start)} a {format(shiftDay(start, 6))} · {goal} · Sugestão
            da OpenAI
          </p>
          <p role="status">{week.summary}</p>
          <details>
            <summary>Dados usados na sugestão</summary>
            <ul className="muted">
              {week.evidence.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          </details>
          {!!week.sessions.length && (
            <p className="muted">
              {garmin
                ? 'Confira a agenda antes de enviar cada treino.'
                : 'O envio exige uma conexão Garmin com permissão para treinos.'}{' '}
              Rascunhos ficam apenas nesta tela.
            </p>
          )}
          {week.sessions.map((s, i) => (
            <div className="template-row" key={i}>
              <details>
                <summary>
                  <strong>{s.name}</strong>
                  <span>
                    {format(s.date)} · {sports[s.details.sport]} ·{' '}
                    {volume(s.details)}
                  </span>
                </summary>
                <WorkoutPreview details={s.details} />
              </details>
              {s.sent ? (
                <strong>Enviado à Garmin</strong>
              ) : (
                <button
                  type="button"
                  className="button"
                  aria-label={'Revisar ' + s.name + ' de ' + format(s.date)}
                  onClick={() => {
                    setDate(s.date);
                    setIndex(i);
                    onLock(true);
                  }}
                >
                  Revisar treino
                </button>
              )}
            </div>
          ))}
        </div>
      </Card>
    );
  return (
    <Card title={'Planejar a semana de ' + name}>
      <form
        className="assistant-stack"
        onSubmit={async (e) => {
          e.preventDefault();
          if (loading || !available.length) return;
          setLoading(true);
          onLock(true);
          setError('');
          try {
            setWeek(
              await mutate('/athletes/' + id + '/planning/draft', 'POST', {
                start,
                days: available,
                weeklyMinutes,
                sport,
                goal,
                minutes: Number(minutes),
              }),
            );
            onWeek(true);
          } catch (err) {
            setError(
              err instanceof Error
                ? err.message
                : 'Não foi possível gerar a semana.',
            );
          } finally {
            setLoading(false);
            onLock(false);
          }
        }}
      >
        <fieldset disabled={loading} className="assistant-stack">
          {weeklyMinutes && (
            <p>
              <strong>Meta do ciclo · {weeklyMinutes} min</strong> · Limite para
              a sugestão da semana inteira. Confira o que já foi feito ou
              agendado.
            </p>
          )}
          <div className="ai-week-fields">
            <label className="form-field">
              Modalidade
              <Select
                aria-label="Modalidade"
                value={sport}
                disabled={loading}
                onChange={(e) => setSport(e.target.value)}
              >
                {Object.entries(sports).map(([code, label]) => (
                  <option key={code} value={code}>
                    {label}
                  </option>
                ))}
              </Select>
            </label>
            <label className="form-field">
              Objetivo
              <Select
                aria-label="Objetivo"
                value={goal}
                disabled={loading}
                onChange={(e) => setGoal(e.target.value)}
              >
                {goals.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </Select>
            </label>
            <label className="form-field">
              Máximo por treino (min)
              <input
                type="number"
                required
                min={5}
                max={180}
                value={minutes}
                onChange={(e) => setMinutes(e.target.value)}
              />
            </label>
          </div>
          <div className="template-row">
            <strong>Dias disponíveis</strong>
            <div>
              <button
                type="button"
                className="button"
                aria-label="Semana anterior"
                disabled={start <= monday(today)}
                onClick={() => setStart(shiftDay(start, -7))}
              >
                <ChevronLeft size={16} />
              </button>
              <span>
                {format(start)} a {format(shiftDay(start, 6))}
              </span>
              <button
                type="button"
                className="button"
                aria-label="Próxima semana"
                onClick={() => setStart(shiftDay(start, 7))}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
          <div className="ai-week-days">
            {weekdays.map((label, i) => {
              const day = shiftDay(start, i);
              return (
                <button
                  type="button"
                  key={label}
                  className="button"
                  disabled={day < today}
                  aria-pressed={available.includes(i)}
                  onClick={() =>
                    setDays(
                      days.includes(i)
                        ? days.filter((d) => d !== i)
                        : [...days, i],
                    )
                  }
                >
                  {label}
                  <strong>{day.slice(-2)}</strong>
                </button>
              );
            })}
          </div>
          {!available.length && (
            <p role="status">Escolha ao menos um dia disponível.</p>
          )}
          <p className="muted">
            Com autorização do aluno, a OpenAI recebe as preferências e os
            indicadores de treino e sono disponíveis. A semana fica nesta tela
            até você sair ou trocar de aluno. Cada envio à Garmin exige revisão.
          </p>
          {error && (
            <p className="ai-week-error" role="alert">
              {error}
            </p>
          )}
          <footer className="garmin-plan-footer">
            <button
              className="button primary-button"
              disabled={loading || !available.length}
            >
              <Sparkles size={16} aria-hidden />
              {loading ? 'Preparando semana…' : 'Gerar rascunho'}
            </button>
          </footer>
        </fieldset>
      </form>
    </Card>
  );
}
