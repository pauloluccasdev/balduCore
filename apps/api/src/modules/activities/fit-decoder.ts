import { Worker } from 'node:worker_threads';
import {
  FIT_LIMITS,
  activityDataSchema,
  type ActivityData,
} from './activity-data.js';
export class FitDecodeError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}
// Sem armazenamento/nomes de arquivo ou payload bruto em logs. Prazo e limites de heap por thread, sem bloquear a API.
export function decodeFit(
  bytes: Buffer,
  format: 'fit' | 'tcx' = 'fit',
): Promise<ActivityData> {
  if (bytes.length > FIT_LIMITS.bytes)
    return Promise.reject(new FitDecodeError('fit_limits_exceeded'));
  if (bytes.length < 14)
    return Promise.reject(new FitDecodeError('fit_invalid_integrity'));
  return new Promise((resolve, reject) => {
    const env = { ...process.env };
    // node --watch faz loaders enviarem mensagens watch:import pelo parentPort.
    // A thread deve emitir somente o resultado do decoder, sem esse IPC do dev.
    delete env.WATCH_REPORT_DEPENDENCIES;
    const worker = new Worker(
      new URL(
        format === 'tcx'
          ? './tcx-decoder.worker.js'
          : './fit-decoder.worker.js',
        import.meta.url,
      ),
      {
        env,
        workerData: Uint8Array.from(bytes),
        resourceLimits: {
          maxOldGenerationSizeMb: FIT_LIMITS.heapMb - 16,
          maxYoungGenerationSizeMb: 16,
          stackSizeMb: 4,
        },
      },
    );
    let settled = false;
    const finish = (result: { ok: boolean; data?: unknown; code?: string }) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      void worker.terminate();
      if (!result.ok)
        reject(new FitDecodeError(result.code ?? 'fit_decode_failed'));
      else {
        const parsed = activityDataSchema.safeParse(result.data);
        if (parsed.success) resolve(parsed.data);
        else reject(new FitDecodeError('fit_invalid_structure'));
      }
    };
    const timer = setTimeout(
      () => finish({ ok: false, code: 'fit_timeout' }),
      FIT_LIMITS.timeoutMs,
    );
    worker.once('message', finish);
    worker.once('error', () =>
      finish({ ok: false, code: 'fit_resource_limit' }),
    );
    worker.once('exit', () => {
      if (!settled) finish({ ok: false, code: 'fit_decode_failed' });
    });
  });
}
