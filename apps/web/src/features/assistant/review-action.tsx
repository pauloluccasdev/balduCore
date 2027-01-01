'use client';
import { useState } from 'react';
import { mutate } from '../../lib/client-api';
import { notifyError, notifySuccess } from '../../components/toast';
export function ReviewAction({ id }: { id: string }) {
  const [state, setState] = useState<'ready' | 'busy' | 'done'>('ready');
  return (
    <button
      className="button"
      disabled={state !== 'ready'}
      onClick={async () => {
        setState('busy');
        try {
          await mutate('/monitoring/activities/' + id + '/review', 'PATCH');
          setState('done');
          notifySuccess('Treino revisado.');
        } catch (error) {
          setState('ready');
          notifyError(
            error instanceof Error
              ? error.message
              : 'Falha ao registrar a revisão.',
          );
        }
      }}
    >
      {state === 'ready'
        ? 'Marcar como revisado'
        : state === 'busy'
          ? 'Registrando…'
          : 'Revisado'}
    </button>
  );
}
