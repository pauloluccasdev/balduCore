'use client';
import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { MoreHorizontal } from 'lucide-react';

export function CardActions({
  title,
  items,
}: {
  title: string;
  items: { label: string; href: string }[];
}) {
  const root = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    function outside(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node))
        root.current?.removeAttribute('open');
    }
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, []);
  return (
    <details
      className="card-actions"
      ref={root}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget))
          root.current?.removeAttribute('open');
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          root.current?.removeAttribute('open');
          root.current?.querySelector('summary')?.focus();
        }
      }}
    >
      <summary aria-label={`Ações: ${title}`} title="Mais ações">
        <MoreHorizontal size={20} aria-hidden="true" />
      </summary>
      <div className="card-actions-popup">
        {items.map((item) => (
          <Link
            key={item.label}
            href={item.href}
            onClick={() => root.current?.removeAttribute('open')}
          >
            {item.label}
          </Link>
        ))}
      </div>
    </details>
  );
}
