'use client';
import { useId, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  MapPin,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { AIReading } from '../assistant/ai-reading';
import type { Channel, Workspace, ChartFocus } from './types';

const km = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 4,
});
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
  const [expanded, setExpanded] = useState(false);
  const [cursor, setCursor] = useState(0);
  const { activity, series } = workspace;
  const eligible =
    process.env.NODE_ENV === 'development' &&
    activity.isSynthetic &&
    ['manual_fit', 'garmin_mock'].includes(activity.source);
  const format = (x: number) =>
    series.axis === 'distance'
      ? km.format(x / 1000) + ' km'
      : number.format(x) + ' s';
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
  const last = channel.points.length - 1;
  const current = channel.points[index].x;
  const position = format(current);
  return (
    <div className="chart-question">
      <div className="chart-actions">
        <button
          type="button"
          className="button axis-toggle"
          aria-expanded={expanded}
          aria-controls={id + '-axis'}
          onClick={() => setExpanded(!expanded)}
        >
          <SlidersHorizontal size={16} aria-hidden />
          Marcar pelo eixo
          <ChevronDown size={15} aria-hidden />
        </button>
        <div className="chart-selection small muted" aria-live="polite">
          {focus ? (
            <>
              <strong>{label}</strong>
              {focus.range.from === focus.range.to && (
                <span>Marque outro ponto para definir o trecho.</span>
              )}
            </>
          ) : (
            'Selecione um ponto ou dois extremos no gráfico.'
          )}
        </div>
        {focus && (
          <button type="button" className="button axis-clear" onClick={onClear}>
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
      <div hidden={!expanded} id={id + '-axis'} className="axis-picker">
        <div className="axis-track">
          <button
            type="button"
            className="button"
            aria-label="Ponto anterior"
            disabled={index === 0}
            onClick={() => setCursor(index - 1)}
          >
            <ChevronLeft size={18} aria-hidden />
          </button>
          <div className="axis-scale">
            <input
              type="range"
              aria-label={'Posição em ' + name}
              aria-valuetext={position}
              min={0}
              max={last}
              value={index}
              disabled={!last}
              style={{
                backgroundSize:
                  (last ? (index / last) * 100 : 0) + '% 4px, 100% 4px',
              }}
              onChange={(e) => setCursor(Number(e.target.value))}
            />
            <div aria-hidden="true">
              <span>{format(channel.points[0].x)}</span>
              <span>{format(channel.points[last].x)}</span>
            </div>
          </div>
          <button
            type="button"
            className="button"
            aria-label="Próximo ponto"
            disabled={index === last}
            onClick={() => setCursor(index + 1)}
          >
            <ChevronRight size={18} aria-hidden />
          </button>
        </div>
        <button
          type="button"
          className="button primary-button axis-mark"
          onClick={() => onPoint(current)}
        >
          <MapPin size={16} aria-hidden /> Marcar {position}
        </button>
      </div>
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
              {activity.isSynthetic
                ? 'Atividade de teste'
                : 'Seleção do gráfico'}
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
