import { duration, formatNumber, formatPace } from '../activities/types';
import type { Reading, Snapshot } from './evidence';
import type { Workspace } from '../analysis/types';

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

export async function localReading(
  id: string,
  topic: keyof typeof questions,
): Promise<Reading> {
  const response = await fetch(
    '/api/activities/' + encodeURIComponent(id) + '/analysis?splitLimit=100',
    { cache: 'no-store' },
  );
  if (!response.ok)
    throw new Error(
      'Não foi possível consultar este treino. Atualize a página e tente novamente.',
    );
  const { activity, splits }: Workspace = await response.json();
  const snapshot: Snapshot = {
    activity,
    total: splits.total,
    laps: topic === 'pace' || topic === 'effort' ? splits.items : [],
  };
  if (topic === 'summary') {
    const values = [
      formatNumber(activity.distanceMeters, ' km', 1000),
      duration(activity.durationSeconds),
      activity.avgHeartRateBpm !== null
        ? 'FC média de ' + activity.avgHeartRateBpm + ' bpm'
        : null,
      activity.avgCadenceRpm !== null
        ? 'Cadência média de ' +
          formatNumber(activity.avgCadenceRpm, ' ciclos/min')
        : null,
    ].filter((value) => value && value !== '—');
    return {
      answer: values.join(' · ') || 'Sem métricas de resumo disponíveis.',
      snapshot,
    };
  }
  if (topic === 'recovery')
    return {
      answer:
        'Esta atividade isolada não permite avaliar a recuperação. Confira o sono registrado na semana e pergunte ao aluno sobre o esforço percebido e o descanso entre sessões.',
      snapshot,
      note: 'A leitura considera apenas o resumo deste treino. Sono, estresse e percepção de esforço não foram consultados.',
    };
  const pace = topic === 'pace';
  const readings = splits.items.flatMap((s) => {
    const value = pace
      ? s.distanceMeters && s.timerSeconds
        ? (s.timerSeconds * 1000) / s.distanceMeters
        : null
      : s.avgHeartRateBpm;
    return value === null ? [] : [{ value, lap: s.ordinal + 1 }];
  });
  const format = (value: number) =>
    pace ? formatPace(value) : formatNumber(value, ' bpm');
  const coverage = `${readings.length} de ${splits.total} voltas com dados de ${pace ? 'ritmo' : 'frequência cardíaca'} nesta leitura.`;
  if (readings.length < 2) {
    const mean = pace
      ? activity.distanceMeters && activity.timerSeconds
        ? (activity.timerSeconds * 1000) / activity.distanceMeters
        : null
      : activity.avgHeartRateBpm;
    return {
      answer:
        (mean === null
          ? ''
          : (pace ? 'Ritmo médio pelo tempo ativo' : 'FC média') +
            ': ' +
            format(mean) +
            '. ') +
        'São necessárias duas voltas com dados para comparar a variação.',
      snapshot,
      note:
        pace && mean !== null
          ? `Tempo ativo usado no cálculo: ${duration(activity.timerSeconds)}. ${coverage}`
          : coverage,
    };
  }
  readings.sort((a, b) => a.value - b.value);
  const first = readings[0],
    last = readings[readings.length - 1];
  const metric = pace ? 'O ritmo' : 'A FC média';
  const answer =
    format(first.value) === format(last.value)
      ? `${metric} ficou em ${format(first.value)} nas voltas com dados.`
      : `${metric} variou entre ${format(first.value)} na volta ${first.lap} e ${format(last.value)} na volta ${last.lap}.`;
  return { answer, snapshot, note: coverage };
}
