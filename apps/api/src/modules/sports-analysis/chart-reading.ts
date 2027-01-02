import { sampleValues } from './series.js';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { z } from 'zod';
import { segment, segmentSchema, type Input } from './calculations.js';

export const chartSchema = z
  .object({
    channel: z.enum(['pace', 'heartRate', 'cadence', 'altitude']),
    range: segmentSchema.refine((r) => r.kind !== 'splits'),
    revision: z.number().int().positive(),
    hash: z.string().regex(/^[a-f0-9]{64}$/),
  })
  .strict();
type Chart = z.infer<typeof chartSchema>;
const labels = {
  pace: 'Ritmo',
  heartRate: 'Frequência cardíaca',
  cadence: 'Cadência',
  altitude: 'Elevação',
};
const units = {
  pace: ' min/km',
  heartRate: ' bpm',
  cadence: ' ciclos/min',
  altitude: ' m',
};
const km = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 5,
});
const number = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 });
function metric(key: Chart['channel'], value: number) {
  if (key !== 'pace') return number.format(value) + units[key];
  const seconds = Math.round(value);
  return (
    Math.floor(seconds / 60) +
    ':' +
    String(seconds % 60).padStart(2, '0') +
    units.pace
  );
}

export function chartReading(input: Input, chart: Chart, message: string) {
  if (input.revision !== chart.revision || input.dataHash !== chart.hash)
    throw new ConflictException(
      'O treino mudou. Reabra os gráficos e marque o trecho novamente.',
    );
  const { range, channel } = chart;
  const part = segment(input, range);
  if (
    !part.available ||
    !('actual' in part) ||
    !part.actual ||
    part.actual.fromOrdinal === undefined ||
    part.actual.toOrdinal === undefined ||
    part.actual.from !== range.from ||
    part.actual.to !== range.to
  )
    throw new BadRequestException('Marque pontos registrados no gráfico.');
  const { fromOrdinal, toOrdinal } = part.actual;
  const samples = input.samples.filter(
    (s) => s.ordinal >= fromOrdinal && s.ordinal <= toOrdinal,
  );
  const values = sampleValues(samples);
  const formatBound = (x: number) =>
    range.kind === 'distance'
      ? km.format(x / 1000) + ' km'
      : number.format(x) + ' s';
  const bounds =
    formatBound(range.from) +
    (range.from === range.to ? '' : ' a ' + formatBound(range.to));
  const label = labels[channel] + ' · ' + bounds;
  const text = message
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  const matches = {
    pace: /ritmo|pace|veloc/.test(text),
    heartRate: /cardiac|frequencia|\bfc\b|bpm|batimento/.test(text),
    cadence: /cadencia/.test(text),
    altitude: /altitude|elevacao|subida|descida/.test(text),
  };
  const keys = Object.keys(values) as Chart['channel'][];
  const selected = keys.filter((k) => matches[k]);
  if (!selected.length) selected.push(channel);
  const facts = keys.map((key) => {
    const valid = values[key].filter((v): v is number => v !== null);
    const count = valid.length;
    const format = (v: number) => metric(key, v);
    if (!count) return labels[key] + ' sem registro no trecho.';
    const first = format(valid[0]),
      last = format(valid[count - 1]);
    const min = valid.reduce((a, b) => Math.min(a, b)),
      max = valid.reduce((a, b) => Math.max(a, b));
    const span =
      min === max
        ? first
        : first +
          ' → ' +
          last +
          ' (mín. ' +
          format(min) +
          ', máx. ' +
          format(max) +
          ')';
    return (
      labels[key] +
      ' · ' +
      span +
      (count > 1 && /media/.test(text)
        ? ' · média das amostras ' +
          format(valid.reduce((a, b) => a + b, 0) / count)
        : '') +
      ' · ' +
      count +
      (count === 1 ? ' valor válido.' : ' valores válidos.')
    );
  });
  const note =
    'Primeiro e último valores válidos, sem interpolação.' +
    (part.gaps ? ' Há lacunas superiores a 30 s.' : '');
  const evidence = [label, ...facts, note];
  const question =
    (/media/.test(text) ? 'Informe a média das amostras de ' : 'Descreva ') +
    selected.map((k) => labels[k]).join(' e ') +
    ' apenas na seleção do gráfico. Diferencie início, fim e extremos. Não atribua causas.';
  const answer =
    selected.map((key) => facts[keys.indexOf(key)]).join(' ') +
    (part.gaps ? ' Há lacunas superiores a 30 s.' : '') +
    (/por que|porque|causa|motivo|sono|recuper|estresse/.test(text)
      ? ' O gráfico isolado não explica a causa nem permite avaliar a recuperação.'
      : '');
  return { label, evidence, question, answer };
}
