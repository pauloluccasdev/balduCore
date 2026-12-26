import Link from 'next/link';
import { sports, formatNumber, formatPace, type Activity } from './types';
export function ActivityTable({ items }: { items: Activity[] }) {
  if (!items.length)
    return <p className="empty-state">Nenhuma atividade disponível.</p>;
  return (
    <ul className="work-list activity-list">
      {items.map((item) => (
        <li key={item.id}>
          <Link className="work-link" href={`/atividades/${item.id}`}>
            <span>
              <strong>{sports[item.sport] ?? item.sport}</strong>
              <small>
                {item.athleteName} ·{' '}
                {new Date(item.startedAt).toLocaleDateString('pt-BR', {
                  timeZone: 'UTC',
                })}{' '}
                (UTC){item.isSynthetic ? ' · teste' : ''}
              </small>
            </span>
            <span>
              {formatNumber(item.distanceMeters, ' km', 1000)}
              <small>{formatPace(item.paceSecondsPerKm)}</small>
            </span>
            <span aria-hidden="true">→</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
