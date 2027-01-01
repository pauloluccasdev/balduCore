'use client';
import { useId, type ReactNode } from 'react';
import { Minus, Plus } from 'lucide-react';

export function Switch({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="glass-switch">
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span aria-hidden />
      {label}
    </label>
  );
}

export function Stepper({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className="glass-stepper">
      <span id={id}>{label}</span>
      <button
        className="icon-button"
        type="button"
        aria-label={'Diminuir ' + label}
        disabled={value <= min}
        onClick={() => onChange(value - 1)}
      >
        <Minus aria-hidden size={16} />
      </button>
      <output aria-live="polite">{value}</output>
      <button
        className="icon-button"
        type="button"
        aria-label={'Aumentar ' + label}
        disabled={value >= max}
        onClick={() => onChange(value + 1)}
      >
        <Plus aria-hidden size={16} />
      </button>
    </div>
  );
}

export function Accordion({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <details className="glass-disclosure">
      <summary>{title}</summary>
      {children}
    </details>
  );
}
