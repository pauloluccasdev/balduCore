'use client';
import { useId, useRef, useState } from 'react';
import { ChartNoAxesColumn, ChevronRight, X } from 'lucide-react';
import {
  duration,
  formatNumber,
  formatPace,
  sports,
} from '../activities/types';
import type { Workspace, Split } from '../analysis/types';
import { Pagination } from '../../components/pagination';

export type Snapshot = {
  activity: Pick<
    Workspace['activity'],
    | 'startedAt'
    | 'sport'
    | 'distanceMeters'
    | 'durationSeconds'
    | 'avgHeartRateBpm'
    | 'avgCadenceRpm'
    | 'isSynthetic'
  >;
  laps: Pick<
    Split,
    'ordinal' | 'distanceMeters' | 'timerSeconds' | 'avgHeartRateBpm'
  >[];
  total: number;
};
export type Reading = {
  answer: string;
  evidence?: string[];
  snapshot?:
    | Snapshot
    | {
        chartKey?: string;
        chartLabel: string;
        chartEvidence: string[];
        synthetic: boolean;
      };
  note?: string;
};

function LapTable({ laps, total }: Pick<Snapshot, 'laps' | 'total'>) {
  const [page, setPage] = useState(1);
  const limit = 5;
  return (
    <section className="lap-evidence">
      <h3>
        Voltas consultadas{' '}
        <span>
          {laps.length} de {total}
        </span>
      </h3>
      <table aria-label="Dados por volta">
        <thead>
          <tr>
            <th scope="col">Volta</th>
            <th scope="col">Distância</th>
            <th scope="col">Tempo ativo</th>
            <th scope="col">Ritmo</th>
            <th scope="col">FC média</th>
          </tr>
        </thead>
        <tbody>
          {laps.slice((page - 1) * limit, page * limit).map((l) => (
            <tr key={l.ordinal}>
              <th scope="row">{l.ordinal + 1}</th>
              <td>{formatNumber(l.distanceMeters, ' m')}</td>
              <td>{duration(l.timerSeconds)}</td>
              <td>
                {formatPace(
                  l.distanceMeters && l.timerSeconds
                    ? (1000 * l.timerSeconds) / l.distanceMeters
                    : null,
                )}
              </td>
              <td>{formatNumber(l.avgHeartRateBpm, ' bpm')}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {laps.length > limit && (
        <Pagination
          fixedSize
          label="Voltas consultadas"
          page={page}
          total={laps.length}
          limit={limit}
          onPage={setPage}
        />
      )}
      <p>
        Ritmo calculado pelo tempo ativo e pela distância. O traço indica um
        dado indisponível.
      </p>
    </section>
  );
}

export function Evidence({
  reading,
  provider,
  question,
}: {
  reading: Partial<Reading>;
  provider: string;
  question: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const { note } = reading;
  const snapshot =
    reading.snapshot && 'activity' in reading.snapshot
      ? reading.snapshot
      : undefined;
  const evidence =
    reading.snapshot && 'chartEvidence' in reading.snapshot
      ? reading.snapshot.chartEvidence
      : reading.evidence;
  const a = snapshot?.activity;
  const [opened, setOpened] = useState(false);
  if (!snapshot && !evidence?.length) return null;
  return (
    <>
      <button
        className="evidence-trigger"
        type="button"
        aria-haspopup="dialog"
        onClick={() => {
          setOpened(true);
          dialog.current?.showModal();
        }}
      >
        <ChartNoAxesColumn size={16} aria-hidden />
        Consultar evidências
        {snapshot && snapshot.laps.length > 0 && (
          <span>
            {snapshot.laps.length}{' '}
            {snapshot.laps.length === 1 ? 'volta' : 'voltas'}
          </span>
        )}
        <ChevronRight size={15} aria-hidden />
      </button>
      <dialog
        ref={dialog}
        className="app-dialog evidence-dialog"
        aria-labelledby={title}
        onClose={() => setOpened(false)}
      >
        <header className="dialog-header">
          <div>
            <span className="dialog-eyebrow">
              {provider}
              {a?.isSynthetic ? ' · Atividade de teste' : ''}
            </span>
            <h2 id={title}>Evidências da resposta</h2>
            <p>{question}</p>
          </div>
          <button
            className="icon-button"
            type="button"
            aria-label="Fechar evidências"
            onClick={() => dialog.current?.close()}
          >
            <X size={18} />
          </button>
        </header>
        {a && snapshot ? (
          <>
            <h3>
              {sports[a.sport] ?? a.sport} ·{' '}
              {new Date(a.startedAt).toLocaleString('pt-BR', {
                timeZone: 'America/Sao_Paulo',
                dateStyle: 'short',
                timeStyle: 'short',
              })}
            </h3>
            <dl className="evidence-stats">
              <div>
                <dt>Distância</dt>
                <dd>{formatNumber(a.distanceMeters, ' km', 1000)}</dd>
              </div>
              <div>
                <dt>Duração</dt>
                <dd>{duration(a.durationSeconds)}</dd>
              </div>
              <div>
                <dt>FC média</dt>
                <dd>{formatNumber(a.avgHeartRateBpm, ' bpm')}</dd>
              </div>
              <div>
                <dt>Cadência média</dt>
                <dd>{formatNumber(a.avgCadenceRpm, ' ciclos/min')}</dd>
              </div>
            </dl>
            {opened && snapshot.laps.length > 0 && (
              <LapTable laps={snapshot.laps} total={snapshot.total} />
            )}
            {note && <p className="evidence-note">{note}</p>}
          </>
        ) : (
          <ul className="evidence-list">
            {evidence?.map((line, index) => (
              <li key={index}>{line}</li>
            ))}
          </ul>
        )}
      </dialog>
    </>
  );
}
