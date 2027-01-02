import { CoachNotes } from './coach-notes';
import { AnalysisDialog } from '../analysis/analysis-dialog';
import { sportIcon } from './sport-icon';
import {
  CalendarDays,
  CircleCheck,
  ChevronRight,
  Moon,
  Activity,
  Route,
  Timer,
  HeartPulse,
  Footprints,
  Gauge,
} from 'lucide-react';
import { ReviewAction } from './review-action';
import Link from 'next/link';
import { AssistantButton } from './global-assistant';
import { Badge, Card } from '../../components/ui';
import { serverApi } from '../../lib/server-auth';
import {
  duration,
  formatNumber,
  formatPace,
  sports,
  type ActivityList,
} from '../activities/types';
import type { Workspace } from '../analysis/types';
import { monday, shiftDay } from './week-dates';

const sessionDate = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  weekday: 'short',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});
export async function Investigation({
  athlete,
  day,
  selected,
}: {
  athlete: { id: string; name: string };
  day: string;
  selected?: string;
}) {
  const start = monday(day),
    end = shiftDay(start, 6);
  const rows: ActivityList['items'] = [];
  for (let page = 1; ; page++) {
    const res = await serverApi(
      '/activities?' +
        new URLSearchParams({
          athleteId: athlete.id,
          from: start,
          to: shiftDay(end, 1),
          limit: '100',
          page: String(page),
        }),
    );
    if (!res.ok)
      return <p role="alert">Falha ao consultar as atividades da semana.</p>;
    const data: ActivityList = await res.json();
    rows.push(
      ...data.items.filter((a) => {
        const localDay = new Intl.DateTimeFormat('sv-SE', {
          timeZone: 'America/Sao_Paulo',
        }).format(new Date(a.startedAt));
        return localDay >= start && localDay <= end;
      }),
    );
    if (!data.items.length || page * data.limit >= data.total) break;
  }
  const notes = (
    <CoachNotes
      key={athlete.id + start}
      athlete={athlete}
      activities={rows.map((a) => ({
        id: a.id,
        label: [
          a.name || sports[a.sport] || a.sport,
          sessionDate.format(new Date(a.startedAt)),
          a.isSynthetic ? 'Teste' : '',
        ]
          .filter(Boolean)
          .join(' · '),
        synthetic: a.isSynthetic,
      }))}
    />
  );
  const active = rows.find((a) => a.id === selected) ?? rows[0];
  if (!active)
    return (
      <div className="athlete-board">
        <Card title={'Semana de ' + athlete.name} className="board-wide">
          <p>Nenhuma atividade registrada neste período.</p>
          <AssistantButton athleteId={athlete.id}>
            Conversar sobre {athlete.name}
          </AssistantButton>
        </Card>
        <CalendarContext athleteId={athlete.id} start={start} />
        <Recovery athleteId={athlete.id} start={start} end={end} day={day} />
        {notes}
      </div>
    );
  const response = await serverApi(
    '/activities/' + encodeURIComponent(active.id) + '/analysis?splitLimit=100',
  );
  const ws: Workspace | null = response.ok ? await response.json() : null;
  const peers = rows.filter((a) => a.sport === active.sport);
  const distances = peers.flatMap((a) =>
    a.distanceMeters === null ? [] : [a.distanceMeters],
  );
  const times = peers.flatMap((a) =>
    a.durationSeconds === null ? [] : [a.durationSeconds],
  );
  const measured = (ws?.splits.items ?? []).flatMap((s) =>
    s.distanceMeters && s.timerSeconds
      ? [
          {
            ordinal: s.ordinal,
            hr: s.avgHeartRateBpm,
            pace: (s.timerSeconds * 1000) / s.distanceMeters,
          },
        ]
      : [],
  );
  const slowest = measured.reduce<(typeof measured)[number] | undefined>(
    (slow, s) => (!slow || s.pace > slow.pace ? s : slow),
    undefined,
  );
  const fastest = measured.reduce<(typeof measured)[number] | undefined>(
    (fast, s) => (!fast || s.pace < fast.pace ? s : fast),
    undefined,
  );
  const difference =
    fastest && slowest
      ? Math.round(slowest.pace) - Math.round(fastest.pace)
      : 0;
  const metrics = [
    [Route, 'Distância', formatNumber(active.distanceMeters, ' km', 1000)],
    [Timer, 'Duração', duration(active.durationSeconds)],
    [HeartPulse, 'FC média', formatNumber(active.avgHeartRateBpm, ' bpm')],
    [
      Footprints,
      'Cadência média',
      formatNumber(active.avgCadenceRpm, ' ciclos/min'),
    ],
  ] as const;
  return (
    <div className="athlete-board">
      <div
        className="assistant-entry board-wide"
        data-assistant-activity={active.id}
      >
        <AssistantButton athleteId={athlete.id}>
          Conversar sobre {athlete.name}
        </AssistantButton>
        <AssistantButton athleteId={athlete.id} activityId={active.id}>
          Investigar treino selecionado
        </AssistantButton>
      </div>
      <Card
        className="board-wide weekly-picker"
        title="Treinos da semana"
        aside={
          <Badge>
            {rows.length} {rows.length === 1 ? 'treino' : 'treinos'}
          </Badge>
        }
      >
        <nav className="weekly-options" aria-label="Escolher treino da semana">
          {rows.map((a) => {
            const current = a.id === active.id;
            const Icon = sportIcon(a.sport);
            const stats = [
              a.distanceMeters !== null &&
                formatNumber(a.distanceMeters, ' km', 1000),
              a.durationSeconds !== null && duration(a.durationSeconds),
            ]
              .filter(Boolean)
              .join(' · ');
            return (
              <Link
                key={a.id}
                aria-current={current ? 'true' : undefined}
                scroll={false}
                href={
                  '/assistente?' +
                  new URLSearchParams({
                    aluno: athlete.id,
                    dia: day,
                    treino: a.id,
                  })
                }
              >
                <Icon size={19} aria-hidden />
                <span>
                  <strong>
                    {a.name || sports[a.sport]}
                    {a.isSynthetic && ' · Teste'}
                  </strong>
                  <time dateTime={a.startedAt}>
                    {sessionDate.format(new Date(a.startedAt))}
                  </time>
                </span>
                {stats && <span className="session-volume">{stats}</span>}
                {current ? (
                  <CircleCheck size={18} aria-hidden />
                ) : (
                  <ChevronRight size={18} aria-hidden />
                )}
              </Link>
            );
          })}
        </nav>
      </Card>
      <Card
        className="board-wide board-summary"
        title={'Semana de ' + athlete.name}
      >
        <p>
          {start.split('-').reverse().join('/')} a{' '}
          {end.split('-').reverse().join('/')} · {sports[active.sport]}
        </p>
        <dl className="analysis-counts">
          <div>
            <dt>Sessões registradas</dt>
            <dd>{peers.length}</dd>
          </div>
          <div>
            <dt>Distância · {distances.length} sessões com registro</dt>
            <dd>
              {formatNumber(
                distances.length ? distances.reduce((a, b) => a + b, 0) : null,
                ' km',
                1000,
              )}
            </dd>
          </div>
          <div>
            <dt>Duração · {times.length} sessões com registro</dt>
            <dd>
              {duration(times.length ? times.reduce((a, b) => a + b, 0) : null)}
            </dd>
          </div>
        </dl>
        <ol className="week-strip" aria-label="Sessões da modalidade por dia">
          {Array.from({ length: 7 }, (_, offset) => {
            const date = shiftDay(start, offset);
            const count = peers.filter(
              (a) =>
                new Intl.DateTimeFormat('sv-SE', {
                  timeZone: 'America/Sao_Paulo',
                }).format(new Date(a.startedAt)) === date,
            ).length;
            return (
              <li key={date} data-active={count > 0}>
                <span>
                  {['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'][offset]}
                </span>
                <strong>{count}</strong>
              </li>
            );
          })}
        </ol>
      </Card>
      <Card
        className="board-wide workout-review"
        title={active.name || sports[active.sport]}
        aside={
          <div className="chat-suggestions">
            <Link className="button" href={`/atividades/${active.id}/feedback`}>
              Diário do treino
            </Link>
            <ReviewAction key={active.id} id={active.id} />
          </div>
        }
      >
        <dl className="workout-stats">
          {metrics.map(([Icon, label, value]) => (
            <div key={label}>
              <dt>
                <Icon size={16} aria-hidden />
                {label}
              </dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        {ws && ws.splits.items.length > 0 && (
          <div className="lap-insight">
            <Gauge size={20} aria-hidden />
            <div>
              <h3>Ritmo por volta</h3>
              {slowest && fastest && measured.length > 1 ? (
                difference ? (
                  <>
                    <p>
                      A volta {slowest.ordinal + 1} foi{' '}
                      <strong>{duration(difference)} por km</strong> mais lenta
                      que a volta {fastest.ordinal + 1}.
                    </p>
                    <dl className="lap-extremes">
                      {[fastest, slowest].map((lap) => (
                        <div key={lap.ordinal}>
                          <dt>
                            {lap === fastest ? 'Mais rápida' : 'Mais lenta'} ·
                            Volta {lap.ordinal + 1}
                          </dt>
                          <dd>
                            <strong>{formatPace(lap.pace)}</strong>
                            {lap.hr != null && (
                              <span>
                                FC média de {formatNumber(lap.hr, ' bpm')}
                              </span>
                            )}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </>
                ) : (
                  <p>
                    As voltas comparadas tiveram o mesmo ritmo ao segundo mais
                    próximo, <strong>{formatPace(fastest.pace)}</strong>.
                  </p>
                )
              ) : (
                <p>
                  Para comparar o ritmo, são necessárias duas voltas com
                  distância e tempo ativo.
                </p>
              )}
            </div>
            {measured.length > 1 && (
              <small>
                {measured.length} de {ws.splits.total} voltas comparadas
              </small>
            )}
          </div>
        )}
        {ws?.splits.items.length ? (
          <div className="table-scroll workout-laps">
            <table>
              <thead>
                <tr>
                  <th>Volta</th>
                  <th>Distância</th>
                  <th>
                    Ritmo <span>(tempo ativo)</span>
                  </th>
                  <th>FC média</th>
                </tr>
              </thead>
              <tbody>
                {ws.splits.items.map((s) => (
                  <tr key={s.ordinal}>
                    <td>{s.ordinal + 1}</td>
                    <td>{formatNumber(s.distanceMeters, ' m')}</td>
                    <td>
                      {formatPace(
                        s.distanceMeters && s.timerSeconds
                          ? (s.timerSeconds * 1000) / s.distanceMeters
                          : null,
                      )}
                    </td>
                    <td>{formatNumber(s.avgHeartRateBpm, ' bpm')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted">
            {ws
              ? 'Sem voltas registradas para comparar.'
              : 'Falha ao carregar as voltas.'}
          </p>
        )}
        {ws && ws.splits.total > ws.splits.items.length && (
          <p className="muted">
            A comparação considera as primeiras {ws.splits.items.length} voltas.
            Consulte as demais em gráficos e evidências.
          </p>
        )}
        <AnalysisDialog
          key={active.id}
          activityId={active.id}
          athleteId={athlete.id}
          subtitle={[
            athlete.name,
            active.name || sports[active.sport],
            sessionDate.format(new Date(active.startedAt)),
            active.isSynthetic && 'Dados sintéticos',
          ]
            .filter(Boolean)
            .join(' · ')}
        />
      </Card>
      <CalendarContext
        athleteId={athlete.id}
        start={start}
        day={new Intl.DateTimeFormat('sv-SE', {
          timeZone: 'America/Sao_Paulo',
        }).format(new Date(active.startedAt))}
      />
      <Recovery
        athleteId={athlete.id}
        start={start}
        end={end}
        day={day}
        activityId={active.id}
      />
      {notes}
    </div>
  );
}

function sleepDuration(seconds: number | null) {
  if (seconds === null) return '—';
  if (seconds < 60) return duration(seconds);
  return duration(seconds)
    .replace(/ 0 s$/, '')
    .replace(/ 0 min$/, '');
}

async function Recovery({
  day,
  activityId,
  athleteId,
  start,
  end,
}: {
  athleteId: string;
  start: string;
  end: string;
  day: string;
  activityId?: string;
}) {
  type Day = {
    day: string;
    steps: number | null;
    sleepSeconds: number | null;
    sleepScore: number | null;
  };
  const days: Day[] = [];
  for (let page = 1; ; page++) {
    const res = await serverApi(
      '/athletes/' + athleteId + '/garmin/wellness?page=' + page + '&limit=20',
    );
    if (!res.ok)
      return (
        <Card title="Recuperação na semana">
          <p>Registros de saúde indisponíveis para consulta.</p>
        </Card>
      );
    const data: { items: Day[]; total: number } = await res.json();
    days.push(...data.items.filter((d) => d.day >= start && d.day <= end));
    if (
      !data.items.length ||
      data.items.some((d) => d.day < start) ||
      page * 20 >= data.total
    )
      break;
  }
  const sleep = days.flatMap((d) =>
    d.sleepSeconds === null ? [] : [d.sleepSeconds],
  );
  const week = Array.from({ length: 7 }, (_, index) => shiftDay(start, index));
  return (
    <Card
      title="Recuperação na semana"
      className="weekly-context weekly-recovery"
      aside={
        <Link
          className="small"
          href={
            '/assistente?' +
            new URLSearchParams({
              aluno: athleteId,
              dia: day,
              ...(activityId ? { treino: activityId } : {}),
              historico: 'saude',
            })
          }
        >
          Histórico de sono e passos
        </Link>
      }
    >
      <div className="sleep-summary">
        <Moon size={18} aria-hidden />
        <div>
          <strong>
            {sleep.length
              ? 'Sono médio de ' +
                sleepDuration(
                  Math.round(
                    sleep.reduce((sum, t) => sum + t, 0) / sleep.length,
                  ),
                )
              : 'Sem registro de sono'}
          </strong>
          <p>{sleep.length} de 7 dias com duração de sono registrada</p>
        </div>
      </div>
      <ol className="sleep-coverage" aria-label="Dias com registro de sono">
        {week.map((date, i) => {
          const seconds =
            days.find((d) => d.day === date)?.sleepSeconds ?? null;
          const label =
            date.split('-').reverse().join('/') +
            ' · ' +
            (seconds === null ? 'Sem registro' : sleepDuration(seconds));
          return (
            <li key={date} data-recorded={seconds !== null} title={label}>
              <time dateTime={date} aria-label={label}>
                {['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'][i]}
              </time>
            </li>
          );
        })}
      </ol>
      <p className="stress-status">
        <Activity size={16} aria-hidden />
        Estresse indisponível nesta leitura.
      </p>
      {days.length > 0 && (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Dia</th>
                <th>Sono</th>
                <th>Pontuação Garmin</th>
                <th>Passos</th>
              </tr>
            </thead>
            <tbody>
              {days.map((d) => (
                <tr key={d.day}>
                  <td>{d.day.split('-').reverse().join('/')}</td>
                  <td data-label="Sono">{sleepDuration(d.sleepSeconds)}</td>
                  <td data-label="Pontuação Garmin">{d.sleepScore ?? '—'}</td>
                  <td data-label="Passos">{formatNumber(d.steps)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

async function CalendarContext({
  athleteId,
  start,
  day,
}: {
  athleteId: string;
  start: string;
  day?: string;
}) {
  const response = await serverApi(
    '/athletes/' + athleteId + '/garmin/training/week?start=' + start,
  );
  const sessions: { date: string; name: string }[] | null = response.ok
    ? await response.json()
    : null;

  return (
    <Card
      title="Agenda da semana"
      className="weekly-context"
      aside={
        sessions && (
          <Badge>
            {sessions.length} {sessions.length === 1 ? 'sessão' : 'sessões'} ·
            Garmin
          </Badge>
        )
      }
    >
      {sessions?.length ? (
        <ul className="weekly-sessions">
          {sessions
            .toSorted((a, b) => a.date.localeCompare(b.date))
            .map((session, i) => {
              const date = new Date(session.date + 'T12:00:00Z');
              return (
                <li
                  key={i}
                  aria-current={session.date === day ? 'date' : undefined}
                >
                  <time dateTime={session.date}>
                    <span>
                      {date
                        .toLocaleDateString('pt-BR', {
                          weekday: 'short',
                          timeZone: 'UTC',
                        })
                        .replace('.', '')}
                    </span>
                    <strong>{session.date.slice(-2)}</strong>
                  </time>
                  <div>
                    <strong>{session.name || 'Treino Garmin'}</strong>
                    <p>
                      {session.date.split('-').reverse().join('/')}
                      {session.date === day &&
                        ' · Dia da atividade selecionada'}
                    </p>
                  </div>
                </li>
              );
            })}
        </ul>
      ) : (
        <p className="agenda-status">
          <CalendarDays size={18} aria-hidden />
          {sessions
            ? 'Nenhuma sessão agendada nesta semana.'
            : 'Agenda Garmin indisponível para este aluno.'}
        </p>
      )}
    </Card>
  );
}
