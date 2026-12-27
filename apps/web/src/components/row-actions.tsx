'use client';
import { MoreHorizontal } from 'lucide-react';
import { useId, useRef, type ReactNode } from 'react';

export function RowActions({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  const id = useId(),
    btn = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button
        ref={btn}
        type="button"
        className="button row-actions-trigger"
        popoverTarget={id}
        aria-label={`Ações: ${label}`}
        title="Ações"
      >
        <MoreHorizontal size={18} />
      </button>
      <div
        id={id}
        popover="auto"
        className="row-actions-popup"
        onToggle={(e) => {
          if (e.newState !== 'open' || !btn.current) return;
          const box = btn.current.getBoundingClientRect(),
            popup = e.currentTarget;
          popup.style.left =
            Math.max(
              8,
              Math.min(
                innerWidth - popup.offsetWidth - 8,
                box.right - popup.offsetWidth,
              ),
            ) + 'px';
          popup.style.top =
            (box.bottom + popup.offsetHeight + 8 <= innerHeight
              ? box.bottom + 4
              : Math.max(8, box.top - popup.offsetHeight - 4)) + 'px';
        }}
        onClick={(e) => {
          if ((e.target as Element).closest('button,a'))
            e.currentTarget.hidePopover();
        }}
      >
        {children}
      </div>
    </>
  );
}
