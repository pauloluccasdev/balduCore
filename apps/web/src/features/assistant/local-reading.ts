export const questions = {
  summary: 'Resuma o treino',
  pace: 'Como variou o ritmo?',
  effort: 'Como variou a FC?',
  recovery: 'O que verificar na recuperação?',
};

export function identify(text: string) {
  const value = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  if (/recuper|sono|estresse/.test(value)) return 'recovery';
  if (/ritmo|pace|volta/.test(value)) return 'pace';
  if (/esforco|cardiac|intensidade|frequencia|\bfc\b/.test(value))
    return 'effort';
  if (/resum|distancia|duracao|cadencia|visao geral/.test(value))
    return 'summary';
}

const labels = {
  summary: 'Resumo',
  pace: 'Ritmo',
  effort: 'Esforço e FC',
  recovery: 'Recuperação',
};
export type TopicCount = { topic: keyof typeof labels; _count: number };
export function topicSummary(topics: TopicCount[]) {
  return topics.map((t) => labels[t.topic] + ' (' + t._count + ')').join(' · ');
}
