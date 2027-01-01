import { parentPort, workerData } from 'node:worker_threads';
import { parseTcx } from './tcx.js';
try {
  parentPort!.postMessage({ ok: true, data: parseTcx(workerData) });
} catch (error) {
  const code =
    error instanceof Error &&
    ['tcx_sessions', 'tcx_limits', 'tcx_unsupported'].includes(error.message)
      ? error.message
      : 'tcx_invalid';
  parentPort!.postMessage({ ok: false, code });
}
