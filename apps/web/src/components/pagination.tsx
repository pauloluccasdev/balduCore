import { PageSize } from './page-size';
import Link from 'next/link';

export function Pagination({
  label,
  page,
  total,
  limit,
  href,
  onPage,
  choices,
  limitKey,
  pageKey,
  onLimit,
  busy = false,
  fixedSize = false,
}: {
  label: string;
  page: number;
  total: number;
  limit: number;
  href?: (page: number) => string;
  onPage?: (page: number) => void;
  choices?: number[];
  limitKey?: string;
  pageKey?: string;
  onLimit?: (n: number) => void;
  busy?: boolean;
  fixedSize?: boolean;
}) {
  const pages = Math.max(1, Math.ceil(total / limit));
  function control(target: number, text: string, disabled: boolean) {
    if (!disabled && href)
      return (
        <Link className="button" href={href(target)} scroll={false}>
          {text}
        </Link>
      );
    return (
      <button
        className="button"
        type="button"
        disabled={disabled || busy}
        onClick={onPage ? () => onPage(target) : undefined}
      >
        {text}
      </button>
    );
  }
  return (
    <nav className="pagination table-pagination" aria-label={label}>
      <span>
        Página {page} de {pages}
      </span>
      {!fixedSize && (
        <PageSize
          choices={choices}
          limit={limit}
          limitKey={limitKey}
          pageKey={pageKey}
          onLimit={onLimit}
          busy={busy}
        />
      )}
      {control(page - 1, 'Anterior', page <= 1)}
      {control(page + 1, fixedSize ? 'Próximo' : 'Próxima', page >= pages)}
    </nav>
  );
}
