'use client';
import { useState } from 'react';
import { mutate } from '../../lib/client-api';
import { notifyError, notifySuccess } from '../../components/toast';
export function SendEmailInvite({ athleteId }: { athleteId: string }) {
  const [busy, setBusy] = useState(false);
  async function send() {
    setBusy(true);
    try {
      await mutate(
        '/athletes/' + encodeURIComponent(athleteId) + '/email-invitations',
        'POST',
      );
      notifySuccess('Convite aceito para envio por e-mail.');
    } catch (e) {
      notifyError(
        e instanceof Error ? e.message : 'Não foi possível enviar o convite.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <button className="button primary-button" disabled={busy} onClick={send}>
      {busy ? 'Enviando…' : 'Enviar convite por e-mail'}
    </button>
  );
}
