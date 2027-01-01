'use client';
import {
  Children,
  Fragment,
  isValidElement,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type KeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';
type Option = { value: string; label: string; disabled: boolean };
interface Props {
  children: ReactNode;
  id?: string;
  name?: string;
  value?: string | number | readonly string[];
  defaultValue?: string | number | readonly string[];
  onChange?: (event: {
    target: { value: string };
    currentTarget: { value: string };
  }) => void;
  disabled?: boolean;
  required?: boolean;
  className?: string;
  title?: string;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
}
function text(node: ReactNode): string {
  return Children.toArray(node)
    .map((child) =>
      isValidElement<{ children?: ReactNode }>(child)
        ? text(child.props.children)
        : String(child),
    )
    .join('');
}
function readOptions(children: ReactNode): Option[] {
  const result: Option[] = [];
  Children.forEach(children, (child) => {
    if (
      !isValidElement<{
        value?: string | number;
        children?: ReactNode;
        disabled?: boolean;
        hidden?: boolean;
      }>(child)
    )
      return;
    if (child.type === Fragment) {
      result.push(...readOptions(child.props.children));
      return;
    }
    if (child.type === 'option' && !child.props.hidden)
      result.push({
        value: String(child.props.value ?? text(child.props.children)),
        label: text(child.props.children),
        disabled: Boolean(child.props.disabled),
      });
  });
  return result;
}
// Select-only combobox: o foco permanece no gatilho; o popup é inteiramente desenhado pelo app.
export function Select({
  children,
  id,
  name,
  value,
  defaultValue,
  onChange,
  disabled,
  required,
  className = '',
  title,
  ...aria
}: Props) {
  const options = readOptions(children),
    uid = useId(),
    controlId = id ?? `select-${uid}`,
    listId = `options-${uid}`;
  const [local, setLocal] = useState(
    String(defaultValue ?? options[0]?.value ?? ''),
  );
  const selected = value === undefined ? local : String(value);
  const [open, setOpen] = useState(false),
    [active, setActive] = useState(0);
  const [position, setPosition] = useState({
    top: 0,
    left: 0,
    width: 0,
    maxHeight: 280,
  });
  const trigger = useRef<HTMLButtonElement>(null),
    popup = useRef<HTMLDivElement>(null),
    hidden = useRef<HTMLInputElement>(null);
  const search = useRef({ text: '', at: 0 });
  function place() {
    const rect = trigger.current?.getBoundingClientRect();
    if (!rect) return;
    const menuWidth = Math.min(
      Math.max(rect.width, 180),
      window.innerWidth - 16,
    );
    const height = Math.min(288, options.length * 40 + 12),
      below = window.innerHeight - rect.bottom - 12,
      above = rect.top - 12;
    const up = below < height && above > below;
    setPosition({
      left: Math.max(8, Math.min(rect.left, window.innerWidth - menuWidth - 8)),
      top: up
        ? Math.max(8, rect.top - Math.min(height, above) - 6)
        : rect.bottom + 6,
      width: menuWidth,
      maxHeight: Math.max(100, Math.min(288, up ? above : below)),
    });
  }
  const [portal, setPortal] = useState<HTMLElement | null>(null);
  function reveal() {
    setPortal(
      trigger.current?.closest<HTMLElement>('dialog[open]') ?? document.body,
    );
    if (disabled) return;
    place();
    const found = options.findIndex((o) => o.value === selected && !o.disabled);
    setActive(
      found >= 0
        ? found
        : Math.max(
            0,
            options.findIndex((o) => !o.disabled),
          ),
    );
    setOpen(true);
  }
  function choose(index: number) {
    const option = options[index];
    if (!option || option.disabled) return;
    if (value === undefined) setLocal(option.value);
    setOpen(false);
    onChange?.({
      target: { value: option.value },
      currentTarget: { value: option.value },
    });
    trigger.current?.focus();
  }
  function move(direction: number) {
    let next = active;
    for (let i = 0; i < options.length; i++) {
      next = (next + direction + options.length) % options.length;
      if (!options[next].disabled) {
        setActive(next);
        break;
      }
    }
  }
  function keydown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'Escape') {
      if (open) {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
      }
      return;
    }
    if (event.key === 'Tab') {
      if (open) setOpen(false);
      return;
    }
    if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      event.preventDefault();
      if (!open) {
        reveal();
        return;
      }
      if (event.key === 'Home')
        setActive(
          Math.max(
            0,
            options.findIndex((o) => !o.disabled),
          ),
        );
      else if (event.key === 'End')
        setActive(options.findLastIndex((o) => !o.disabled));
      else move(event.key === 'ArrowDown' ? 1 : -1);
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (open) choose(active);
      else reveal();
      return;
    }
    if (
      event.key.length === 1 &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey
    ) {
      event.preventDefault();
      const now = Date.now();
      search.current = {
        text:
          (now - search.current.at > 700 ? '' : search.current.text) +
          event.key.toLocaleLowerCase('pt-BR'),
        at: now,
      };
      const prefix = search.current.text
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      const index = options.findIndex(
        (o) =>
          !o.disabled &&
          o.label
            .toLocaleLowerCase('pt-BR')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .startsWith(prefix),
      );
      if (!open) reveal();
      if (index >= 0) setActive(index);
    }
  }
  useEffect(() => {
    if (!open) return;
    function outside(event: PointerEvent) {
      const target = event.target as Node;
      if (
        !trigger.current?.contains(target) &&
        !popup.current?.contains(target)
      )
        setOpen(false);
    }
    function reposition(event: Event) {
      if (event.target instanceof Node && popup.current?.contains(event.target))
        return;
      setOpen(false);
    }
    document.addEventListener('pointerdown', outside);
    window.addEventListener('resize', reposition);
    window.addEventListener('scroll', reposition, true);
    return () => {
      document.removeEventListener('pointerdown', outside);
      window.removeEventListener('resize', reposition);
      window.removeEventListener('scroll', reposition, true);
    };
  }, [open]);
  useEffect(() => {
    if (open)
      document
        .getElementById(`${listId}-${active}`)
        ?.scrollIntoView({ block: 'nearest' });
  }, [open, active, listId]);
  useEffect(() => {
    const form = hidden.current?.form;
    if (!form || value !== undefined) return;
    const reset = () =>
      setLocal(String(defaultValue ?? options[0]?.value ?? ''));
    form.addEventListener('reset', reset);
    return () => form.removeEventListener('reset', reset);
  }, [defaultValue, value, options]);
  return (
    <span className={`custom-select ${className}`}>
      {name && (
        <input
          ref={hidden}
          type="hidden"
          name={name}
          value={selected}
          disabled={disabled}
        />
      )}
      <button
        ref={trigger}
        id={controlId}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        aria-required={required}
        disabled={disabled}
        title={title}
        {...aria}
        className="select-trigger"
        onClick={() => (open ? setOpen(false) : reveal())}
        onKeyDown={keydown}
      >
        <span>
          {options.find((o) => o.value === selected)?.label ?? 'Selecione'}
        </span>
        <ChevronDown size={16} strokeWidth={1.7} aria-hidden="true" />
      </button>
      {open &&
        portal &&
        createPortal(
          <div
            ref={popup}
            id={listId}
            role="listbox"
            aria-label={aria['aria-label']}
            className="select-menu"
            style={{ position: 'fixed', ...position }}
          >
            {options.map((o, index) => (
              <div
                id={`${listId}-${index}`}
                key={`${index}-${o.value}`}
                role="option"
                data-value={o.value}
                aria-selected={o.value === selected}
                aria-disabled={o.disabled || undefined}
                className={`select-option ${active === index ? 'is-highlighted' : ''}`}
                onPointerMove={() => !o.disabled && setActive(index)}
                onPointerDown={(e) => e.preventDefault()}
                onClick={(e) => {
                  e.stopPropagation();
                  choose(index);
                }}
              >
                <span>{o.label}</span>
                {o.value === selected && (
                  <Check size={16} strokeWidth={1.8} aria-hidden="true" />
                )}
              </div>
            ))}
          </div>,
          portal,
        )}
    </span>
  );
}
