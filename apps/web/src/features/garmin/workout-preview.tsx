import { runStepLabel, type RunStep } from './workout-image-draft';
export const sports = {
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
export function volume(details: NonNullable<Entry['details']>) {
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
export function WorkoutPreview({ details }: { details: Entry['details'] }) {
  return !details ? (
    <p>A Garmin disponibilizou apenas o agendamento deste treino.</p>
  ) : details.runSteps?.length ? (
    <ol>
      {details.runSteps.map((s, i) => (
        <li key={i}>{runStepLabel(s)}</li>
      ))}
    </ol>
  ) : details.series.length ? (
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
          {details.series.map((s, i) => (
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
      {details.steps.map((s, i) => (
        <li key={i}>
          {intensities[s.intensity]} · {s.minutes} min
        </li>
      ))}
    </ol>
  );
}
