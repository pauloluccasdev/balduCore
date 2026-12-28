'use client';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { SwimSeries } from './workout-image-draft';

export function SwimSeriesDialog({
  title,
  initial,
  onSave,
  onClose,
}: {
  title: string;
  initial?: SwimSeries;
  onSave: (value: SwimSeries) => string | void;
  onClose: () => void;
}) {
  const [error, setError] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  return createPortal(
    <dialog
      ref={dialog}
      className="app-dialog"
      aria-labelledby="swim-series-title"
      onCancel={onClose}
    >
      <div className="dialog-header">
        <h2 id="swim-series-title">{title}</h2>
      </div>
      <form
        className="athlete-form"
        onChange={(e) => {
          e.stopPropagation();
          setError('');
        }}
        onSubmit={(e) => {
          e.preventDefault();
          e.stopPropagation();
          const values = new FormData(e.currentTarget);
          const message = onSave({
            ...(initial?.label && { label: initial.label }),
            reps: Number(values.get('reps')),
            meters: Number(values.get('meters')),
            rest: Number(values.get('rest')),
          });
          if (message) setError(message);
        }}
      >
        <label className="form-field">
          Repetições
          <input
            autoFocus
            name="reps"
            type="number"
            min={1}
            max={100}
            required
            defaultValue={initial?.reps}
          />
        </label>
        <label className="form-field">
          Distância por repetição (m)
          <input
            name="meters"
            type="number"
            min={1}
            required
            defaultValue={initial?.meters}
          />
        </label>
        <label className="form-field">
          Descanso (s)
          <input
            name="rest"
            type="number"
            min={0}
            max={3600}
            required
            defaultValue={initial?.rest ?? 0}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <div className="garmin-step-actions">
          <button type="button" className="button" onClick={onClose}>
            Cancelar
          </button>
          <button className="button primary-button">Salvar série</button>
        </div>
      </form>
    </dialog>,
    document.body,
  );
}
