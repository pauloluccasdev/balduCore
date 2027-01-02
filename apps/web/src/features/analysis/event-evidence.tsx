import { formatNumber, formatPace } from '../activities/types';
import { basisLabels, type AnalysisEvent } from './types';

const criteria = {
  pace_change: ['o ritmo', ' s/km'],
  heart_rate_change: ['a FC média', ' bpm'],
  cadence_change: ['a cadência', ' ciclos/min'],
} as const;

function elapsed(seconds: number | null) {
  if (seconds === null) return '—';
  const ticks = Math.round(seconds * 100);
  const minutes = Math.floor(ticks / 6000);
  const remainder = String(Math.floor(ticks / 100) % 60).padStart(2, '0');
  const fraction = ticks % 100;
  return (
    minutes +
    ':' +
    remainder +
    (fraction ? ',' + String(fraction).padStart(2, '0') : '')
  );
}

export function EventEvidence({
  event,
  version,
  revision,
}: {
  event: AnalysisEvent;
  version: string;
  revision: number;
}) {
  const [metric, unit] = criteria[event.type];
  const laps = [event.previous, event.current];
  const sameBasis = event.previous.basis === event.current.basis;
  const rows = [
    ['Distância', ...laps.map((l) => formatNumber(l.distanceMeters, ' m'))],
    ['Tempo (min:s)', ...laps.map((l) => elapsed(l.durationSeconds))],
    ...(event.type === 'pace_change'
      ? [
          [
            'Ritmo',
            ...laps.map((l) =>
              formatPace(
                l.distanceMeters && l.durationSeconds
                  ? (l.durationSeconds * 1000) / l.distanceMeters
                  : null,
              ),
            ),
          ],
        ]
      : []),
    ['FC média', ...laps.map((l) => formatNumber(l.heartRateBpm, ' bpm'))],
    ['Cadência', ...laps.map((l) => formatNumber(l.cadenceRpm, ' ciclos/min'))],
    ...(!sameBasis ? [['Base', ...laps.map((l) => basisLabels[l.basis])]] : []),
  ];
  return (
    <div className="event-evidence">
      <p>
        O destaque aparece quando {metric} varia pelo menos{' '}
        <strong>{formatNumber(event.absoluteThreshold, unit)}</strong>
        {event.relativeThreshold !== null && (
          <>
            {' '}
            e{' '}
            <strong>
              {formatNumber(event.relativeThreshold * 100, '%')}
            </strong>{' '}
            em relação à volta anterior
          </>
        )}
        .
      </p>
      <table aria-label="Dados das voltas comparadas">
        <thead>
          <tr>
            <th scope="col">Métrica</th>
            {laps.map((l) => (
              <th scope="col" key={l.ordinal}>
                Volta {l.ordinal + 1}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, previous, current]) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              <td>{previous}</td>
              <td>{current}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {event.distanceMissing && (
        <p>
          Falta a distância de pelo menos uma volta, o que limita a comparação.
        </p>
      )}
      <p className="muted">
        Os dados mostram a mudança, mas não explicam a causa nem como o aluno se
        sentiu.
      </p>
      <details>
        <summary>Detalhes técnicos</summary>
        <dl>
          {sameBasis && (
            <div>
              <dt>Base do tempo</dt>
              <dd>{basisLabels[event.current.basis]}</dd>
            </div>
          )}
          <div>
            <dt>Regra</dt>
            <dd>{version}</dd>
          </div>
          <div>
            <dt>Revisão</dt>
            <dd>{revision}</dd>
          </div>
        </dl>
      </details>
    </div>
  );
}
