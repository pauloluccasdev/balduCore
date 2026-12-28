'use client';
import { notifyError, notifySuccess } from '../../components/toast';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { mutate } from '../../lib/client-api';
import type { Athlete } from './types';
export function AthleteForm({
  athlete,
  invite = false,
  onCreated,
}: {
  athlete?: Athlete;
  invite?: boolean;
  onCreated?: () => void;
}) {
  const router = useRouter();

  const [busy, setBusy] = useState(false);
  return (
    <form
      className="athlete-form"
      onSubmit={async (event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        setBusy(true);

        try {
          const saved = await mutate(
            athlete ? `/athletes/${athlete.id}` : '/athletes',
            athlete ? 'PATCH' : 'POST',
            {
              name: form.get('name'),
              email: form.get('email'),
              ...(athlete ? { version: athlete.version } : {}),
            },
          );
          if (!athlete) {
            if (invite) {
              try {
                await mutate(
                  `/athletes/${encodeURIComponent(saved.id)}/email-invitations`,
                  'POST',
                );
                onCreated?.();
                notifySuccess(
                  `Convite enviado para ${saved.email ?? form.get('email')}.`,
                );
              } catch {
                onCreated?.();
                notifyError(
                  'Aluno cadastrado. O envio do convite não foi confirmado. Você pode tentar novamente na aba Conexão Garmin.',
                );
              }
            } else {
              onCreated?.();
              notifySuccess('Aluno cadastrado.');
            }
          }
          router.push(`/alunos/${saved.id}${athlete ? '' : '?secao=conexao'}`);
          router.refresh();
        } catch (error) {
          notifyError(
            error instanceof Error ? error.message : 'Erro ao salvar.',
          );
        } finally {
          setBusy(false);
        }
      }}
    >
      <div className="form-field">
        <label htmlFor="athlete-name">Nome completo</label>
        <input
          id="athlete-name"
          name="name"
          autoComplete="name"
          minLength={3}
          maxLength={120}
          required
          defaultValue={athlete?.name}
        />
      </div>
      <div className="form-field">
        <label htmlFor="athlete-email">E-mail</label>
        <input
          id="athlete-email"
          name="email"
          type="email"
          autoComplete="email"
          maxLength={254}
          required
          defaultValue={athlete?.email}
        />
      </div>
      {!athlete && (
        <p className="form-hint">
          {invite
            ? 'O aluno receberá um convite neste e-mail para aceitar o acompanhamento.'
            : 'Depois do cadastro, você poderá gerenciar o vínculo e a conexão Garmin no perfil do aluno.'}
        </p>
      )}

      <button className="button primary-button" disabled={busy}>
        {busy
          ? invite && !athlete
            ? 'Convidando…'
            : 'Salvando…'
          : athlete
            ? 'Salvar alterações'
            : 'Cadastrar aluno'}
      </button>
    </form>
  );
}
