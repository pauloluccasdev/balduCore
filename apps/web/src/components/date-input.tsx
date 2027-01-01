'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
const today = () => new Date().toISOString().slice(0, 10);
function iso(value: string) {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  const candidate = match ? `${match[3]}-${match[2]}-${match[1]}` : value;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(candidate)) return null;
  const date = new Date(candidate + 'T12:00:00Z');
  return Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === candidate
    ? candidate
    : null;
}
const display = (value: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? value.split('-').reverse().join('/')
    : value;
export function DateInput({
  name,
  defaultValue = '',
  value,
  onChange,
  id,
  required = false,
  'aria-label': label,
}: {
  name: string;
  defaultValue?: string;
  value?: string;
  onChange?: (value: string) => void;
  id?: string;
  required?: boolean;
  'aria-label': string;
}) {
  const [localText, setLocalText] = useState(display(defaultValue));
  const text = value === undefined ? localText : display(value);
  function setText(next: string) {
    if (value === undefined) setLocalText(next);
    onChange?.(iso(next) ?? next);
  }
  const selected = iso(text);
  const [month, setMonth] = useState(() =>
    (iso(defaultValue) ?? today()).slice(0, 7),
  );
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const root = useRef<HTMLSpanElement>(null),
    input = useRef<HTMLInputElement>(null),
    menu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    input.current?.setCustomValidity(
      required && text && !selected ? 'Informe uma data válida.' : '',
    );
  }, [required, text, selected]);
  const uid = useId(),
    popupId = `calendar-${uid}`;
  const [portal, setPortal] = useState<HTMLElement | null>(null);
  function reveal() {
    setPortal(
      root.current?.closest<HTMLElement>('dialog[open]') ?? document.body,
    );
    const rect = root.current?.getBoundingClientRect();
    if (!rect) return;
    setMonth((selected ?? today()).slice(0, 7));
    setPosition({
      left: Math.max(8, Math.min(rect.left, window.innerWidth - 312)),
      top: Math.max(8, Math.min(rect.bottom + 6, window.innerHeight - 358)),
    });
    setOpen(true);
  }
  function choose(value: string) {
    setText(display(value));
    setOpen(false);
    input.current?.focus();
  }
  function shift(delta: number) {
    const date = new Date(month + '-01T12:00:00Z');
    date.setUTCMonth(date.getUTCMonth() + delta);
    setMonth(date.toISOString().slice(0, 7));
  }
  useEffect(() => {
    if (!open) return;
    (
      menu.current?.querySelector('[aria-pressed="true"]') ??
      menu.current?.querySelector('[data-current="true"]')
    )?.scrollIntoView({ block: 'nearest' });
    (
      menu.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]') ??
      menu.current?.querySelector<HTMLButtonElement>('[data-current="true"]')
    )?.focus();
    const outside = (e: PointerEvent) => {
      if (
        !root.current?.contains(e.target as Node) &&
        !menu.current?.contains(e.target as Node)
      )
        setOpen(false);
    };
    const reposition = (e: Event) => {
      if (e.target instanceof Node && menu.current?.contains(e.target)) return;
      setOpen(false);
    };
    const blur = (e: FocusEvent) => {
      if (
        !root.current?.contains(e.target as Node) &&
        !menu.current?.contains(e.target as Node)
      )
        setOpen(false);
    };
    document.addEventListener('focusin', blur);
    document.addEventListener('pointerdown', outside);
    window.addEventListener('resize', reposition);
    window.addEventListener('scroll', reposition, true);
    return () => {
      document.removeEventListener('focusin', blur);
      document.removeEventListener('pointerdown', outside);
      window.removeEventListener('resize', reposition);
      window.removeEventListener('scroll', reposition, true);
    };
  }, [open]);
  useEffect(() => {
    const form = input.current?.form;
    if (!form) return;
    const reset = () => setText(display(defaultValue));
    form.addEventListener('reset', reset);
    return () => form.removeEventListener('reset', reset);
  }, [defaultValue]);
  const first = new Date(month + '-01T12:00:00Z'),
    offset = (first.getUTCDay() + 6) % 7;
  const days = Array.from({ length: 42 }, (_, index) => {
    const date = new Date(first);
    date.setUTCDate(1 - offset + index);
    return {
      date,
      value: date.toISOString().slice(0, 10),
      current: date.toISOString().startsWith(month),
    };
  });
  const focusDay =
    selected && days.some((day) => day.value === selected)
      ? selected
      : days.find((day) => day.current)?.value;
  return (
    <span ref={root} className="date-input">
      <input type="hidden" name={name} value={selected ?? text} />
      <input
        ref={input}
        id={id}
        required={required}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder="dd/mm/aaaa"
        aria-label={label}
        value={text}
        maxLength={10}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => {
          if (selected) setText(display(selected));
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            reveal();
          }
        }}
      />
      <button
        type="button"
        className="date-trigger"
        aria-label={`Abrir calendário: ${label}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? popupId : undefined}
        onClick={() => (open ? setOpen(false) : reveal())}
      >
        <CalendarDays size={17} strokeWidth={1.7} aria-hidden="true" />
      </button>
      {open &&
        portal &&
        createPortal(
          <div
            ref={menu}
            id={popupId}
            className="date-menu"
            role="dialog"
            aria-label={`Calendário: ${label}`}
            style={{ position: 'fixed', ...position }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                setOpen(false);
                input.current?.focus();
              }
            }}
          >
            <div className="calendar-heading">
              <button
                type="button"
                className="icon-button"
                aria-label="Mês anterior"
                onClick={() => shift(-1)}
              >
                <ChevronLeft size={17} />
              </button>
              <strong>
                {new Intl.DateTimeFormat('pt-BR', {
                  month: 'long',
                  year: 'numeric',
                  timeZone: 'UTC',
                }).format(first)}
              </strong>
              <button
                type="button"
                className="icon-button"
                aria-label="Próximo mês"
                onClick={() => shift(1)}
              >
                <ChevronRight size={17} />
              </button>
            </div>
            <table role="grid" aria-label="Dias do mês">
              <thead>
                <tr>
                  {['S', 'T', 'Q', 'Q', 'S', 'S', 'D'].map((day, index) => (
                    <th key={index} scope="col">
                      {day}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: 6 }, (_, week) => (
                  <tr key={week}>
                    {days.slice(week * 7, week * 7 + 7).map((day) => (
                      <td key={day.value} role="gridcell">
                        <button
                          id={`${popupId}-${day.value}`}
                          type="button"
                          data-current={day.current}
                          aria-pressed={selected === day.value}
                          aria-label={new Intl.DateTimeFormat('pt-BR', {
                            dateStyle: 'full',
                            timeZone: 'UTC',
                          }).format(day.date)}
                          tabIndex={focusDay === day.value ? 0 : -1}
                          className={`${day.current ? '' : 'outside-month'} ${selected === day.value ? 'selected-day' : ''}`}
                          onClick={() => choose(day.value)}
                          onKeyDown={(e) => {
                            const delta = (
                              {
                                ArrowRight: 1,
                                ArrowLeft: -1,
                                ArrowDown: 7,
                                ArrowUp: -7,
                              } as Record<string, number>
                            )[e.key];
                            if (!delta) return;
                            e.preventDefault();
                            const next = new Date(day.date);
                            next.setUTCDate(next.getUTCDate() + delta);
                            const value = next.toISOString().slice(0, 10);
                            if (!days.some((d) => d.value === value))
                              setMonth(value.slice(0, 7));
                            requestAnimationFrame(() =>
                              document
                                .getElementById(`${popupId}-${value}`)
                                ?.focus(),
                            );
                          }}
                        >
                          {day.date.getUTCDate()}
                        </button>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="calendar-footer">
              <button type="button" onClick={() => choose('')}>
                Limpar
              </button>
              <button type="button" onClick={() => choose(today())}>
                Hoje
              </button>
            </div>
          </div>,
          portal,
        )}
    </span>
  );
}
