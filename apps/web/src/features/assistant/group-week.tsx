'use client';
import { useState } from 'react';
import { Card } from '../../components/ui';
import { DateInput } from '../../components/date-input';
import { mutate } from '../../lib/client-api';
import { monday, shiftDay } from './week-dates';

type Athlete = { id: string; name: string };
type Draft = {
  id: string;
  athlete: Athlete;
  date: string;
  name: string;
  minutes: number;
  conflicts: string[];
  selected: boolean;
  status: 'draft' | 'failed' | 'sent';
  error?: string;
};

export function GroupWeek({
  athletes,
  today,
}: {
  athletes: Athlete[];
  today: string;
}) {
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  async function prepare(form: HTMLFormElement) {
    const data = new FormData(form);
    const members = athletes.filter((a) =>
      data.getAll('member').includes(a.id),
    );
    const selectedDays = data.getAll('day').map(Number);
    if (!members.length || !selectedDays.length) {
      setError('Escolha pelo menos um aluno e um dia de treino.');
      return;
    }
    const start = monday(String(data.get('date')));
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const next: Draft[] = [];
      const warnings: string[] = [];
      for (const athlete of members) {
        const res = await fetch(
          '/api/athletes/' +
            athlete.id +
            '/garmin/training/week?start=' +
            start,
          { cache: 'no-store' },
        );
        if (!res.ok) {
          warnings.push(athlete.name);
          continue;
        }
        const agenda: { date: string; name: string }[] = await res.json();
        for (const weekday of selectedDays) {
          const date = shiftDay(start, weekday);
          const conflicts = agenda
            .filter((s) => s.date === date)
            .map((s) => s.name || 'Treino agendado');
          next.push({
            id: crypto.randomUUID(),
            athlete,
            date,
            name: String(data.get('name')).trim(),
            minutes: Number(data.get('minutes')),
            conflicts,
            selected: !conflicts.length,
            status: 'draft',
          });
        }
      }
      setDrafts(next);
      if (warnings.length)
        setError(
          'Agenda indisponível para: ' +
            warnings.join(', ') +
            '. Confira a conexão e a permissão de treinos.',
        );
    } catch {
      setError('Falha ao consultar a agenda. Tente novamente.');
    } finally {
      setBusy(false);
    }
  }
  function change(id: string, patch: Partial<Draft>) {
    setDrafts((previous) =>
      previous.map((d) => (d.id === id ? { ...d, ...patch } : d)),
    );
  }
  async function send() {
    setBusy(true);
    setNotice('');
    let count = 0;
    try {
      for (const draft of drafts.filter(
        (d) => d.selected && d.status !== 'sent',
      )) {
        try {
          await mutate(
            '/athletes/' + draft.athlete.id + '/garmin/training',
            'POST',
            {
              id: draft.id,
              date: draft.date,
              name: draft.name,
              sport: 'RUNNING',
              steps: [{ intensity: 'ACTIVE', minutes: draft.minutes }],
            },
          );
          change(draft.id, {
            status: 'sent',
            selected: false,
            error: undefined,
          });
          count++;
        } catch (e) {
          change(draft.id, {
            status: 'failed',
            error: e instanceof Error ? e.message : 'Falha ao agendar.',
          });
        }
      }
      setNotice(count + ' sessão(ões) agendada(s) nesta confirmação.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card title="Semana-base de corrida">
      {!drafts.length ? (
        <form
          className="assistant-plan"
          onSubmit={(e) => {
            e.preventDefault();
            void prepare(e.currentTarget);
          }}
        >
          <fieldset disabled={busy}>
            <legend>Alunos</legend>
            {athletes.map((a) => (
              <label key={a.id}>
                <input type="checkbox" name="member" value={a.id} />
                {a.name}
              </label>
            ))}
          </fieldset>
          <div className="athlete-filters">
            <label>
              Semana que contém
              <DateInput
                name="date"
                defaultValue={today}
                aria-label="Dia da semana-base"
                required
              />
            </label>
            <label>
              Nome da sessão
              <input
                name="name"
                required
                maxLength={80}
                placeholder="Ex.: Corrida contínua"
              />
            </label>
            <label>
              Duração por sessão (min)
              <input
                type="number"
                name="minutes"
                required
                min={1}
                max={600}
                defaultValue={30}
              />
            </label>
          </div>
          <fieldset disabled={busy}>
            <legend>Dias da semana</legend>
            {['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map((d, i) => (
              <label key={d}>
                <input type="checkbox" name="day" value={i} />
                {d}
              </label>
            ))}
          </fieldset>
          <button className="button primary-button" disabled={busy}>
            {busy ? 'Consultando agendas…' : 'Revisar rascunho'}
          </button>
        </form>
      ) : (
        <form
          className="assistant-plan"
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Enviar</th>
                  <th>Aluno</th>
                  <th>Dia</th>
                  <th>Sessão</th>
                  <th>Minutos</th>
                  <th>Agenda</th>
                </tr>
              </thead>
              <tbody>
                {drafts.map((d) => (
                  <tr key={d.id}>
                    <td>
                      <input
                        type="checkbox"
                        aria-label={'Incluir ' + d.athlete.name + ' ' + d.date}
                        checked={d.selected}
                        disabled={busy || d.status === 'sent'}
                        onChange={(e) =>
                          change(d.id, { selected: e.target.checked })
                        }
                      />
                    </td>
                    <td>{d.athlete.name}</td>
                    <td>{d.date.split('-').reverse().join('/')}</td>
                    <td>
                      <input
                        aria-label="Nome da sessão"
                        disabled={busy || d.status !== 'draft'}
                        required
                        maxLength={80}
                        value={d.name}
                        onChange={(e) => change(d.id, { name: e.target.value })}
                      />
                    </td>
                    <td>
                      <input
                        aria-label="Duração em minutos"
                        type="number"
                        min={1}
                        max={600}
                        required
                        disabled={busy || d.status !== 'draft'}
                        value={d.minutes || ''}
                        onChange={(e) =>
                          change(d.id, { minutes: Number(e.target.value) })
                        }
                      />
                    </td>
                    <td>
                      {d.status === 'sent'
                        ? 'Agendado'
                        : d.error || d.conflicts.join(', ') || 'Dia livre'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="assistant-modes">
            <button
              className="button"
              type="button"
              disabled={busy}
              onClick={() => {
                setDrafts([]);
                setError('');
                setNotice('');
              }}
            >
              Voltar à semana-base
            </button>
            <button
              className="button primary-button"
              disabled={busy || !drafts.some((d) => d.selected)}
            >
              {busy ? 'Agendando…' : 'Confirmar e enviar selecionados à Garmin'}
            </button>
          </div>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
    </Card>
  );
}
