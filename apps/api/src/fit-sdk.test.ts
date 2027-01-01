import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Decoder, Stream } from '@garmin/fitsdk';

import { sampleActivity } from './test-support/fit-fixture.js';

test('FIT SDK oficial: import ESM/tipos, integridade e leitura de sessão, splits e amostras em unidades do arquivo', () => {
  const bytes = sampleActivity();
  const decoder = new Decoder(Stream.fromBuffer(bytes));
  assert.equal(decoder.isFIT(), true);
  assert.equal(decoder.checkIntegrity(), true);
  const { messages, errors } = decoder.read({
    includeUnknownData: false,
    convertDateTimesToDates: true,
    applyScaleAndOffset: true,
  });
  assert.equal(errors.length, 0);
  assert.equal(messages.fileIdMesgs?.[0].type, 'activity');
  assert.equal(messages.sessionMesgs?.length, 1);
  const session = messages.sessionMesgs![0];
  assert.equal(session.sport, 'running');
  assert.equal(session.totalDistance, 90);
  assert.equal(session.totalTimerTime, 20);
  assert.equal(session.totalElapsedTime, 22);
  assert.ok(session.startTime instanceof Date);
  assert.equal(session.startTime.toISOString(), '2026-11-18T12:00:00.000Z');
  assert.equal(messages.lapMesgs?.length, 1);
  assert.equal(messages.lapMesgs![0].totalDistance, 90);
  assert.equal(messages.recordMesgs?.length, 3);
  assert.equal(messages.recordMesgs![0].speed, 0);
  assert.equal(messages.recordMesgs![1].speed, 4);
  assert.equal(messages.recordMesgs![1].heartRate, 150);
  assert.ok(messages.recordMesgs![2].heartRate == null);
  assert.ok(messages.recordMesgs![2].cadence == null);
});

test('FIT SDK oficial: CRC adulterado, arquivo truncado e assinatura inválida são identificados', () => {
  const bytes = sampleActivity();
  const corrupt = Buffer.from(bytes);
  corrupt[corrupt.length - 1] ^= 0xff;
  const corrupted = new Decoder(Stream.fromBuffer(corrupt));
  assert.equal(corrupted.isFIT(), true);
  assert.equal(corrupted.checkIntegrity(), false);
  assert.equal(
    new Decoder(
      Stream.fromBuffer(bytes.subarray(0, bytes.length - 1)),
    ).checkIntegrity(),
    false,
  );
  const wrongSignature = Buffer.from(bytes);
  wrongSignature.write('NOPE', 8, 'ascii');
  assert.equal(Decoder.isFIT(Stream.fromBuffer(wrongSignature)), false);
});

import { decodeFit } from './modules/activities/fit-decoder.js';
const tcxSession =
  '<Activity Sport="Running"><Id>2026-12-28T10:00:00Z</Id><Lap StartTime="2026-12-28T10:00:00Z"><TotalTimeSeconds>60</TotalTimeSeconds><DistanceMeters>200</DistanceMeters><Track><Trackpoint><Time>2026-12-28T10:00:10Z</Time><HeartRateBpm><Value>138</Value></HeartRateBpm><Position><LatitudeDegrees>1</LatitudeDegrees></Position></Trackpoint></Track></Lap></Activity>';
function tcxFile(sessions: string) {
  return Buffer.from(
    '<TrainingCenterDatabase><Activities>' +
      sessions +
      '</Activities></TrainingCenterDatabase>',
  );
}
test('TCX: lê voltas, amostras e FC sem guardar coordenadas', async () => {
  const activity = await decodeFit(tcxFile(tcxSession), 'tcx');
  assert.equal(activity.distanceMeters, 200);
  assert.equal(activity.durationSeconds, 60);
  assert.equal(activity.splits?.length, 1);
  assert.deepEqual(activity.samples, [
    { timestamp: '2026-12-28T10:00:10.000Z', heartRateBpm: 138 },
  ]);
});
test('TCX: recusa tipos não suportados, múltiplas atividades e DTD', async () => {
  for (const file of [
    tcxFile(tcxSession.repeat(2)),
    Buffer.from('<gpx version="1.1"></gpx>'),
    Buffer.concat([
      Buffer.from('<!DOCTYPE TrainingCenterDatabase>'),
      tcxFile(tcxSession),
    ]),
  ]) {
    await assert.rejects(decodeFit(file, 'tcx'));
  }
});
