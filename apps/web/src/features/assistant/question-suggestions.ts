import type { ChartFocus } from '../analysis/types';
import type { Reading } from './evidence';

type Question = {
  id?: string;
  message: string;
  answer?: string;
  outdated?: boolean;
  snapshot?: Reading['snapshot'];
};

export function questionKey(text: string) {
  return text
    .trim()
    .toLocaleLowerCase('pt-BR')
    .replace(/\s+/g, ' ')
    .replace(/[?!.]+$/, '')
    .trim();
}

export function rankQuestions<T>(items: T[], key: (item: T) => string) {
  const scores = new Map<string, { item: T; score: number }>();
  items.forEach((item, i) => {
    const id = key(item);
    if (!id) return;
    const entry = scores.get(id) ?? { item, score: 0 };
    // Cada dez consultas reduzem pela metade o peso de uma ocorrência.
    entry.score += 2 ** (-i / 10);
    scores.set(id, entry);
  });
  return [...scores.values()]
    .sort((a, b) => b.score - a.score)
    .map((row) => row.item);
}

export function recentQuestions<T extends Question>(
  turns: T[],
  chart?: ChartFocus,
) {
  const chartKey =
    chart &&
    JSON.stringify({
      channel: chart.channel,
      range: {
        kind: chart.range.kind,
        from: chart.range.from,
        to: chart.range.to,
      },
      revision: chart.revision,
      hash: chart.hash,
    });
  const saved = turns
    .filter((t) => {
      if (!t.id || !t.answer || t.outdated) return false;
      const key =
        t.snapshot && 'chartLabel' in t.snapshot
          ? t.snapshot.chartKey
          : undefined;
      return key === chartKey;
    })
    .slice(-30)
    .reverse();
  return rankQuestions(saved, (t) => questionKey(t.message));
}
