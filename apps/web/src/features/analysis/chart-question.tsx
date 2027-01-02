'use client';
import { useId, useRef, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { AIReading } from '../assistant/ai-reading';
import type { Channel, Workspace, ChartFocus } from './types';

const number = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 });
export function ChartQuestion({
  channel,
  name,
  workspace,
  range,
  onPoint,
  onClear,
}: {
  channel: Channel;
  name: string;
  workspace: Workspace;
  range: [number, number] | null;
  onPoint: (x: number) => void;
  onClear: () => void;
}) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(0);
  const { activity, series } = workspace;
  const eligible =
    process.env.NODE_ENV === 'development' &&
    activity.isSynthetic &&
    ['manual_fit', 'garmin_mock'].includes(activity.source);
  const unit = series.axis === 'time' ? ' s' : ' m';
  const format = (x: number) => number.format(x) + unit;
  // Recupera a coordenada original após a conversão para km no formulário.
  const snap = (x: number) =>
    channel.points.find((p) => Math.abs(p.x - x) < 1e-7)?.x ?? x;
  const focus: ChartFocus | null = range
    ? {
        channel: channel.channel,
        revision: activity.revision,
        hash: activity.dataHash,
        range: {
          kind: series.axis,
          from: snap(Math.min(...range)),
          to: snap(Math.max(...range)),
        },
      }
    : null;
  const label = focus
    ? format(focus.range.from) +
      (focus.range.from === focus.range.to
        ? ''
        : ' a ' + format(focus.range.to))
    : '';
  const index = Math.min(cursor, channel.points.length - 1);
  return (
    <div className="chart-question">
      <div className="chart-actions">
        <div aria-live="polite">
          {focus ? (
            <>
              <strong>{label}</strong>
              {focus.range.from === focus.range.to && (
                <span className="small muted">
                  Marque outro ponto para delimitar um trecho.
                </span>
              )}
            </>
          ) : (
            <span className="small muted">
              Marque um ponto no gráfico ou dois para selecionar um trecho.
            </span>
          )}
        </div>
        {focus && (
          <button type="button" className="button" onClick={onClear}>
            Limpar
          </button>
        )}
        <button
          type="button"
          className="button"
          disabled={!focus}
          onClick={() => {
            setOpen(true);
            dialog.current?.showModal();
          }}
        >
          <Sparkles size={16} aria-hidden />
          Perguntar à assistente
        </button>
      </div>
      <details className="small muted">
        <summary>Marcar pelo eixo</summary>
        <div className="chart-actions">
          <input
            type="range"
            aria-label={'Posição em ' + name}
            aria-valuetext={format(channel.points[index].x)}
            min={0}
            max={channel.points.length - 1}
            value={index}
            onChange={(e) => setCursor(Number(e.target.value))}
          />
          <button
            type="button"
            className="button"
            onClick={() => onPoint(channel.points[index].x)}
          >
            Marcar {format(channel.points[index].x)}
          </button>
        </div>
      </details>
      <dialog
        ref={dialog}
        className="coach-panel history-panel chart-chat"
        aria-labelledby={id}
        onClose={(e) => {
          if (e.target === e.currentTarget) setOpen(false);
        }}
      >
        <header>
          <div>
            <h2 id={id}>
              <Sparkles size={18} aria-hidden />
              Assistente do treinador
            </h2>
            <p className="small muted">
              {activity.athleteName} ·{' '}
              {eligible ? 'Atividade de teste' : 'Leitura local'}
            </p>
          </div>
          <button
            type="button"
            className="button icon-button"
            aria-label="Voltar aos gráficos"
            onClick={() => dialog.current?.close()}
          >
            <X size={18} />
          </button>
        </header>
        <div className="chart-context">
          <span>{name}</span>
          <strong>{label}</strong>
        </div>
        {open && focus && (
          <div className="assistant-session">
            <AIReading
              chart={focus}
              activityId={activity.id}
              athleteId={activity.athleteId}
              eligible={eligible}
            />
          </div>
        )}
      </dialog>
    </div>
  );
}
