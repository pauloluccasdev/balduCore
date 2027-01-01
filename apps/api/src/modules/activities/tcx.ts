import { SaxesParser } from 'saxes';
import {
  FIT_LIMITS,
  activityDataSchema,
  type ActivityData,
} from './activity-data.js';

const base = 'TrainingCenterDatabase/Activities/Activity';
const lapPath = base + '/Lap';
const pointPath = lapPath + '/Track/Trackpoint';

function instant(text: string) {
  if (!/^\d{4}-\d\d-\d\dT.*(?:Z|[+-]\d\d:\d\d)$/i.test(text))
    throw Error('tcx_invalid');
  return new Date(text).toISOString();
}
function number(text: string) {
  if (!text || !Number.isFinite(Number(text))) throw Error('tcx_invalid');
  return Number(text);
}

export function parseTcx(bytes: Uint8Array): ActivityData {
  const parser = new SaxesParser({ xmlns: true });
  const path: string[] = [];
  const samples: NonNullable<ActivityData['samples']> = [];
  const splits: NonNullable<ActivityData['splits']> = [];
  let activities = 0,
    points = 0,
    sport: ActivityData['sport'] = 'other',
    start = '',
    text = '';
  let lap: (typeof splits)[number] | undefined;
  let point: Partial<(typeof samples)[number]> | undefined;
  let lastTime: string | null = null;
  const warnings: NonNullable<ActivityData['qualityWarnings']> = [];
  parser.on('doctype', () => {
    throw Error('tcx_invalid');
  });
  parser.on('opentag', (tag) => {
    path.push(tag.local);
    if (path.length > 64) throw Error('tcx_limits');
    text = '';
    const here = path.join('/');
    if (path.length === 1 && tag.local !== 'TrainingCenterDatabase')
      throw Error('tcx_unsupported');
    if (here === base) {
      if (++activities !== 1) throw Error('tcx_sessions');
      const kind = tag.attributes.Sport?.value.toLowerCase();
      sport =
        kind === 'biking'
          ? 'cycling'
          : kind === 'running' || kind === 'walking' || kind === 'swimming'
            ? kind
            : 'other';
    }
    if (here === lapPath) {
      if (splits.length >= FIT_LIMITS.splits) throw Error('tcx_limits');
      lap = {
        startedAt: instant(tag.attributes.StartTime?.value ?? ''),
        endedAt: null,
      };
      lastTime = null;
    }
    if (here === pointPath) {
      if (++points > FIT_LIMITS.samples) throw Error('tcx_limits');
      point = {};
    }
  });
  parser.on('text', (chunk) => {
    text += chunk;
  });
  parser.on('closetag', () => {
    const here = path.join('/');
    const value = text.trim();
    if (point) {
      switch (here.slice(pointPath.length)) {
        case '/Time':
          point.timestamp = instant(value);
          break;
        case '/DistanceMeters':
          point.distanceMeters = number(value);
          break;
        case '/AltitudeMeters':
          point.altitudeMeters = number(value);
          break;
        case '/HeartRateBpm/Value':
          point.heartRateBpm = number(value);
          break;
        case '/Cadence':
        case '/Extensions/TPX/RunCadence':
          point.cadenceRpm = number(value);
          break;
        case '/Extensions/TPX/Speed':
          point.speedMetersPerSecond = number(value);
          break;
        case '':
          if (point.timestamp) {
            samples.push({ ...point, timestamp: point.timestamp });
            if (!lastTime || point.timestamp > lastTime)
              lastTime = point.timestamp;
          } else if (!warnings.includes('untimed_samples_removed'))
            warnings.push('untimed_samples_removed');
          point = undefined;
      }
    } else if (lap) {
      switch (here.slice(lapPath.length)) {
        case '/TotalTimeSeconds':
          lap.timerSeconds = number(value);
          break;
        case '/DistanceMeters':
          lap.distanceMeters = number(value);
          break;
        case '/AverageHeartRateBpm/Value':
          lap.avgHeartRateBpm = number(value);
          break;
        case '/Cadence':
          lap.avgCadenceRpm = number(value);
          break;
        case '':
          lap.endedAt = lastTime;
          splits.push(lap);
          lap = undefined;
      }
    } else if (here === base + '/Id') start = instant(value);
    path.pop();
    text = '';
  });
  parser.write(new TextDecoder('utf-8', { fatal: true }).decode(bytes)).close();
  if (!activities || !splits.length) throw Error('tcx_unsupported');
  if (samples.some((p, i) => i > 0 && p.timestamp < samples[i - 1].timestamp)) {
    samples.sort((a, b) => a.timestamp.localeCompare(b.timestamp));
    warnings.push('samples_reordered');
  }
  function total(key: 'timerSeconds' | 'distanceMeters') {
    return splits.every((lap) => lap[key] != null)
      ? splits.reduce((sum, lap) => sum + lap[key]!, 0)
      : null;
  }
  return activityDataSchema.parse({
    sport,
    startedAt: start || splits[0].startedAt,
    distanceMeters: total('distanceMeters'),
    timerSeconds: total('timerSeconds'),
    durationSeconds: total('timerSeconds'),
    durationBasis: 'timer',
    samples,
    splits,
    qualityWarnings: warnings,
  });
}
