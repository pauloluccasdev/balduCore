import assert from 'node:assert/strict';
import { decodeFit } from '../modules/activities/fit-decoder.js';
import { sampleActivity } from './fit-fixture.js';

assert.equal(process.env.WATCH_REPORT_DEPENDENCIES, '1');
const data = await decodeFit(sampleActivity());
assert.equal(data.samples?.length, 3);
assert.equal(data.splits?.length, 1);
const corrupt = sampleActivity();
corrupt[corrupt.length - 1] ^= 255;
await assert.rejects(decodeFit(corrupt), { code: 'fit_invalid_integrity' });
console.log('FIT_WATCH_PROBE_OK');
