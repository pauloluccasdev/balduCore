import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { Card } from '../../components/ui';
import { serverApi } from '../../lib/server-auth';

type Entry = {
  id: string;
  athleteId: string;
  athleteName: string;
  name: string | null;
  startedAt: string;
};
export async function ReviewQueue() {
  const response = await serverApi('/monitoring/inbox');
  const data: { items: Entry[]; total: number } | null = response.ok
    ? await response.json()
    : null;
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
        <ul className="review-queue">
          {data.items.map((item) => {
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
                      {item.athleteName} · {dia.split('-').reverse().join('/')}
                    </small>
                  </span>
                  <ChevronRight aria-hidden size={18} />
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <p>
          {data
            ? 'Nenhum treino aguarda revisão.'
            : 'Não foi possível carregar os treinos para revisão.'}
        </p>
      )}
      {data && data.total > data.items.length && (
        <Link href="/atividades">Ver todas as atividades</Link>
      )}
    </Card>
  );
}
