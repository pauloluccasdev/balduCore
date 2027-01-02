'use client';
import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
async function requestInvite(
  action: 'preview' | 'accept' | 'end' | 'authorize-ai' | 'revoke-ai',
  token: string,
  version?: string,
) {
  const result = await fetch('/api/public/email-invitations/' + action, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, version }),
    cache: 'no-store',
  });
  if (!result.ok)
    throw new Error(
      result.status === 410
        ? 'Convite expirado, substituído ou já utilizado.'
        : 'Não foi possível consultar o convite. Tente novamente.',
    );
  return result.json() as Promise<{
    aiVersion: string;
    aiStatement: string;
    notesAuthorized: boolean;
    notesVersion: string;
    notesStatement: string;
    aiAuthorized: boolean;
    businessAvailable: boolean;
    garminConnected: boolean;
    coachName: string;
    statement: string;
    accepted: boolean;
  }>;
}
export default function EmailInvitePage() {
  const token = useRef('');
  const [invite, setInvite] = useState<{
    aiVersion: string;
    aiStatement: string;
    notesAuthorized: boolean;
    notesVersion: string;
    notesStatement: string;
    aiAuthorized: boolean;
    businessAvailable: boolean;
    garminConnected: boolean;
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
  const endDialog = useRef<HTMLDialogElement>(null);
  const connecting = useRef(false);
  async function connectGarmin() {
    if (connecting.current) return;
    connecting.current = true;
    setBusy(true);
    setError('');
    try {
      const result = await fetch('/api/public/garmin-business/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: token.current }),
      });
      if (!result.ok) throw new Error();
      window.location.replace((await result.json()).url);
    } catch {
      connecting.current = false;
      setError(
        'Não foi possível iniciar a conexão Garmin. Confira se a conta já está conectada.',
      );
      setBusy(false);
    }
  }
  async function accept() {
    setBusy(true);
    setError('');
    try {
      await requestInvite('accept', token.current);

      setAccepted(true);
      if (invite?.businessAvailable) await connectGarmin();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao aceitar o convite.');
    } finally {
      if (!connecting.current) setBusy(false);
    }
  }
  return (
    <main className="email-invite-page">
      <section className="email-invite-card" aria-labelledby="invite-heading">
        <div className="email-invite-brand">
          <Image src="/marca/balducore.png" width={40} height={40} alt="" />
          BalduCore
        </div>
        <h1 id="invite-heading">
          {ended
            ? 'Acompanhamento encerrado'
            : accepted
              ? invite?.garminConnected
                ? 'Garmin conectada'
                : 'Convite aceito'
              : 'Convite de acompanhamento'}
        </h1>
        {ended ? (
          <p role="status">
            Seu vínculo com {invite?.coachName} foi encerrado.
          </p>
        ) : accepted ? (
          <>
            <p role="status">Vínculo com {invite?.coachName} confirmado.</p>
            {invite?.businessAvailable && !invite.garminConnected && (
              <p>
                Na Garmin, você escolhe o que compartilhar com{' '}
                {invite?.coachName}. Se você autorizar, o treinador poderá
                acompanhar suas atividades, sono e passos e enviar treinos para
                o seu calendário.
              </p>
            )}
            {invite?.businessAvailable && !invite.garminConnected && (
              <button
                className="button primary-button"
                disabled={busy}
                onClick={connectGarmin}
              >
                {busy ? 'Aguarde…' : 'Conectar Garmin'}
              </button>
            )}
            {invite && (
              <section className="email-invite-consent">
                <strong>Análise com OpenAI · Opcional</strong>
                <p>{invite.aiStatement}</p>
                <p role="status">
                  {invite.aiAuthorized
                    ? 'Envio autorizado'
                    : 'Envio não autorizado'}
                </p>
                <button
                  className="button"
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    setError('');
                    try {
                      setInvite(
                        await requestInvite(
                          invite.aiAuthorized ? 'revoke-ai' : 'authorize-ai',
                          token.current,
                          invite.aiAuthorized ? undefined : invite.aiVersion,
                        ),
                      );
                    } catch {
                      setError(
                        'Não foi possível salvar a autorização. Reabra o convite e tente novamente.',
                      );
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  {invite.aiAuthorized
                    ? 'Revogar autorização'
                    : 'Autorizar análise com OpenAI'}
                </button>
                {invite.aiAuthorized && invite.notesVersion && (
                  <>
                    <strong>Notas do treinador · Opcional</strong>
                    <p>{invite.notesStatement}</p>
                    <p role="status">
                      {invite.notesAuthorized
                        ? 'Notas autorizadas'
                        : 'Notas não autorizadas'}
                    </p>
                    <button
                      type="button"
                      className="button"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        setError('');
                        try {
                          setInvite(
                            await requestInvite(
                              'authorize-ai',
                              token.current,
                              invite.notesAuthorized
                                ? invite.aiVersion
                                : invite.notesVersion,
                            ),
                          );
                        } catch {
                          setError(
                            'Não foi possível alterar a permissão das notas. Tente novamente.',
                          );
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      {invite.notesAuthorized
                        ? 'Revogar uso das notas'
                        : 'Autorizar uso das notas'}
                    </button>
                  </>
                )}
              </section>
            )}
            <button
              type="button"
              className="invite-end-link"
              disabled={busy}
              onClick={() => endDialog.current?.showModal()}
            >
              Encerrar acompanhamento
            </button>
            <dialog
              ref={endDialog}
              className="app-dialog invite-end-dialog"
              aria-labelledby="end-title"
              onCancel={(e) => {
                if (busy) e.preventDefault();
              }}
            >
              <h2 id="end-title">Encerrar acompanhamento?</h2>
              <p>
                Você encerrará o vínculo com {invite?.coachName} no BalduCore.
              </p>
              <div className="athlete-delete-actions">
                <button
                  type="button"
                  autoFocus
                  className="button"
                  disabled={busy}
                  onClick={() => endDialog.current?.close()}
                >
                  Cancelar
                </button>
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
                      endDialog.current?.close();
                      setError('Não foi possível encerrar o vínculo.');
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  Confirmar encerramento
                </button>
              </div>
            </dialog>
          </>
        ) : invite ? (
          <>
            <p className="email-invite-intro">
              <strong>{invite.coachName}</strong> quer acompanhar seus treinos
              pelo BalduCore.
            </p>
            <p className="email-invite-consent">{invite.statement}</p>
            <button
              className="button primary-button"
              disabled={busy}
              onClick={accept}
            >
              {busy
                ? 'Confirmando…'
                : invite.businessAvailable
                  ? 'Aceitar e continuar na Garmin'
                  : 'Aceitar acompanhamento'}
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
