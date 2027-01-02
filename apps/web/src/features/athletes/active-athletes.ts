import { serverApi } from '../../lib/server-auth';
import type { Athlete } from './types';
export async function activeAthletes() {
  const athletes: Pick<Athlete, 'id' | 'name'>[] = [];
  for (let page = 1; ; page++) {
    const response = await serverApi(
      '/athletes?limit=100&status=active&page=' + page,
    );
    if (!response.ok) throw new Error('Falha ao carregar alunos ativos.');
    const data: { items: Athlete[]; total: number } = await response.json();
    athletes.push(...data.items.map(({ id, name }) => ({ id, name })));
    if (!data.items.length || athletes.length >= data.total) break;
  }
  return athletes;
}
