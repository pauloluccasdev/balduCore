'use client';
import { useState, type ReactNode } from 'react';
import { Pagination } from '../../components/pagination';
import { notifyError } from '../../components/toast';

const limit = 5;
type Page<T> = { items: T[]; total: number; page: number };

export function CardPages<T>({
  label,
  items,
  total = items.length,
  endpoint,
  children,
}: {
  label: string;
  items: T[];
  total?: number;
  endpoint?: string;
  children: (rows: T[]) => ReactNode;
}) {
  const [remote, setRemote] = useState<Page<T>>();
  const [localPage, setLocalPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const pages = Math.max(1, Math.ceil((remote?.total ?? total) / limit));
  const page = remote?.page ?? Math.min(localPage, pages);
  const rows = remote?.items ?? items.slice((page - 1) * limit, page * limit);

  async function change(target: number) {
    if (!endpoint) {
      setLocalPage(target);
      return;
    }
    if (busy) return;
    setBusy(true);
    try {
      const url = new URL(endpoint, window.location.origin);
      url.searchParams.set('page', String(target));
      const response = await fetch(url, { cache: 'no-store' });
      if (response.status === 401) {
        window.location.assign('/login');
        return;
      }
      if (!response.ok) throw new Error();
      const next: Page<T> = await response.json();
      if (!next.items.length && next.page > 1) {
        await change(1);
      } else setRemote(next);
    } catch {
      notifyError(
        'Não foi possível carregar a página de ' +
          label.toLowerCase() +
          '. Tente novamente.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {rows.length ? (
        children(rows)
      ) : (
        <p className="muted">Nenhum registro disponível.</p>
      )}
      {pages > 1 && (
        <Pagination
          label={label}
          page={page}
          total={remote?.total ?? total}
          limit={limit}
          busy={busy}
          onPage={change}
          fixedSize
        />
      )}
    </>
  );
}
