'use client';
import { useRouter } from 'next/navigation';
import { Select } from './select';
export function PageSize({
  limit,
  choices = [5, 10, 20, 50, 100],
  limitKey = 'limit',
  pageKey = 'page',
  onLimit,
  busy,
}: {
  limit: number;
  choices?: number[];
  limitKey?: string;
  pageKey?: string;
  onLimit?: (n: number) => void;
  busy?: boolean;
}) {
  const router = useRouter();
  return (
    <label className="page-size">
      Itens por página
      <Select
        aria-label="Itens por página"
        value={limit}
        disabled={busy}
        onChange={({ target }) => {
          const n = Number(target.value);
          if (onLimit) {
            onLimit(n);
            return;
          }
          const url = new URL(window.location.href);
          url.searchParams.set(limitKey, String(n));
          url.searchParams.set(pageKey, '1');
          router.push(url.pathname + url.search, { scroll: false });
        }}
      >
        {Array.from(new Set([...choices, limit]))
          .sort((a, b) => a - b)
          .map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
      </Select>
    </label>
  );
}
