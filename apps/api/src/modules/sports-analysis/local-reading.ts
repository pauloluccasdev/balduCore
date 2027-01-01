import type { AnalysisService } from './analysis.service.js';
type Workspace = Awaited<ReturnType<AnalysisService['get']>>;
const formatNumber = (value: number | null, unit = '', scale = 1) =>
  value === null
    ? '—'
    : `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format(value / scale)}${unit}`;
const formatPace = (value: number | null) =>
  value === null
    ? '—'
    : `${Math.floor(Math.round(value) / 60)}:${String(Math.round(value) % 60).padStart(2, '0')} /km`;
function duration(seconds: number | null) {
  if (seconds === null) return '—';
  const whole = Math.round(seconds);
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  return [
    hours ? `${hours} h` : '',
    minutes || hours ? `${minutes} min` : '',
    `${whole % 60} s`,
  ]
    .filter(Boolean)
    .join(' ');
}

export function localReading({ activity, splits }: Workspace, topic: string) {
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
    };
  }
  if (topic === 'recovery')
    return {
      answer:
        'Esta atividade isolada não permite avaliar a recuperação. Confira o sono registrado na semana e pergunte ao aluno sobre o esforço percebido e o descanso entre sessões.',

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
  return { answer, note: coverage };
}
