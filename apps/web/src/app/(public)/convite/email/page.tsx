'use client';
import { useEffect, useRef, useState } from 'react';
async function requestInvite(
  action: 'preview' | 'accept' | 'end',
  token: string,
) {
  const result = await fetch('/api/public/email-invitations/' + action, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
    cache: 'no-store',
  });
  if (!result.ok)
    throw new Error(
      result.status === 410
        ? 'Convite expirado, substituído ou já utilizado.'
        : 'Não foi possível consultar o convite. Tente novamente.',
    );
  return result.json() as Promise<{
    coachName: string;
    statement: string;
    accepted: boolean;
  }>;
}
export default function EmailInvitePage() {
  const token = useRef('');
  const [invite, setInvite] = useState<{
    coachName: string;
    statement: string;
  } | null>(null);
  const [error, setError] = useState('');
  const [accepted, setAccepted] = useState(false);
  const [ended, setEnded] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    token.current ||= window.location.hash.slice(1);
    window.history.replaceState(null, '', window.location.pathname);
    let active = true;
    requestInvite('preview', token.current)
      .then((value) => {
        if (active) {
          setInvite(value);
          setAccepted(value.accepted);
        }
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, []);
  async function accept() {
    setBusy(true);
    setError('');
    try {
      await requestInvite('accept', token.current);

      setAccepted(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao aceitar o convite.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="main-content">
      <section className="card">
        <h1>Convite de acompanhamento</h1>
        {ended ? (
          <p role="status">Acompanhamento encerrado.</p>
        ) : accepted ? (
          <>
            <p role="status">Vínculo com {invite?.coachName} confirmado.</p>
            <details>
              <summary>Encerrar acompanhamento</summary>
              <button
                className="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setError('');
                  try {
                    await requestInvite('end', token.current);
                    setEnded(true);
                  } catch {
                    setError('Não foi possível encerrar o vínculo.');
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                Confirmar encerramento
              </button>
            </details>
          </>
        ) : invite ? (
          <>
            <h2>{invite.coachName}</h2>
            <p>{invite.statement}</p>
            <button
              className="button primary-button"
              disabled={busy}
              onClick={accept}
            >
              {busy ? 'Confirmando…' : 'Aceitar acompanhamento'}
            </button>
          </>
        ) : (
          !error && <p role="status">Consultando convite…</p>
        )}
        {error && <p role="alert">{error}</p>}
      </section>
    </main>
  );
}
