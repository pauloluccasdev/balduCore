'use client';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { Card } from '../../components/ui';
import { CardPages } from './card-pages';

type Entry = {
  id: string;
  athleteId: string;
  athleteName: string;
  name: string | null;
  startedAt: string;
};
export function ReviewQueue({
  data,
}: {
  data: { items: Entry[]; total: number } | null;
}) {
  return (
    <Card
      title="Treinos para revisar"
      aside={
        <Link className="button" href="/assistente">
          Abrir assistente
        </Link>
      }
    >
      {data?.items.length ? (
        <CardPages
          label="Treinos para revisar"
          items={data.items}
          total={data.total}
          endpoint="/api/monitoring/inbox"
        >
          {(rows) => (
            <ul className="review-queue">
              {rows.map((item) => {
                const date = new Date(item.startedAt);
                const dia = new Intl.DateTimeFormat('sv-SE', {
                  timeZone: 'America/Sao_Paulo',
                }).format(date);
                return (
                  <li key={item.id}>
                    <Link
                      href={
                        '/assistente?' +
                        new URLSearchParams({
                          aluno: item.athleteId,
                          dia,
                          treino: item.id,
                        })
                      }
                    >
                      <span>
                        <strong>{item.name || 'Atividade'}</strong>
                        <small>
                          {item.athleteName} ·{' '}
                          {dia.split('-').reverse().join('/')}
                        </small>
                      </span>
                      <ChevronRight aria-hidden size={18} />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </CardPages>
      ) : (
        <p>
          {data
            ? 'Nenhum treino aguarda revisão.'
            : 'Não foi possível carregar os treinos para revisão.'}
        </p>
      )}
    </Card>
  );
}
