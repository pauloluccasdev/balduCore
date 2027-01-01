export const sports: Record<string, string> = {
  running: 'Corrida',
  cycling: 'Ciclismo',
  walking: 'Caminhada',
  swimming: 'Natação',
  other: 'Outra',
};
export const sources: Record<string, string> = {
  garmin_business: 'Garmin Connect',
  garmin_personal: 'Garmin Personal',
  garmin_mock: 'Garmin simulado',
  manual_tcx: 'TCX importado',
  manual_fit_real: 'FIT importado',
  manual_fit: 'FIT de teste',
};
export const formatNumber = (value: number | null, unit = '', scale = 1) =>
  value === null
    ? '—'
    : `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format(value / scale)}${unit}`;
export const formatPace = (value: number | null) =>
  value === null
    ? '—'
    : `${Math.floor(Math.round(value) / 60)}:${String(Math.round(value) % 60).padStart(2, '0')} /km`;
export interface Activity {
  name?: string | null;
  id: string;
  athleteId: string;
  athleteName: string;
  sport: string;
  source: string;
  isSynthetic: boolean;
  startedAt: string;
  durationSeconds: number | null;
  distanceMeters: number | null;
  timerSeconds: number | null;
  elapsedSeconds: number | null;
  durationBasis: string;
  avgHeartRateBpm: number | null;
  maxHeartRateBpm: number | null;
  avgCadenceRpm: number | null;
  totalAscentMeters: number | null;
  paceSecondsPerKm: number | null;
  speedKmh: number | null;
  sampleCount: number;
  splitCount: number;
  qualityWarnings: string[];
  status: string;
  possibleDuplicates?: number;
}
export interface ActivityList {
  items: Activity[];
  total: number;
  page: number;
  limit: number;
  stats: {
    distanceMeters: number | null;
    durationSeconds: number | null;
    distanceCount: number;
    durationCount: number;
  };
}

export function duration(seconds: number | null) {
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
