'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { RowActions } from '../../components/row-actions';
import { mutate } from '../../lib/client-api';
import { notifySuccess, notifyError } from '../../components/toast';

export function AthleteActions({ id, name }: { id: string; name: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  async function remove() {
    setBusy(true);
    try {
      await mutate('/athletes/' + encodeURIComponent(id), 'DELETE');
      dialog.current?.close();
      notifySuccess('Aluno excluído.');
      const url = new URL(window.location.href);
      url.searchParams.delete('page');
      router.replace(url.pathname + url.search);
      router.refresh();
    } catch (e) {
      dialog.current?.close();
      notifyError(
        e instanceof Error ? e.message : 'Não foi possível excluir o aluno.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <RowActions label={name}>
        <Link className="button" href={'/alunos/' + id}>
          Abrir perfil<span className="sr-only"> de {name}</span>
        </Link>
        <button
          type="button"
          className="button"
          onClick={() => dialog.current?.showModal()}
        >
          Excluir aluno
        </button>
      </RowActions>
      <dialog
        className="app-dialog athlete-delete-dialog"
        ref={dialog}
        aria-labelledby={'delete-' + id}
        aria-describedby={'delete-description-' + id}
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <div className="dialog-header">
          <h2 id={'delete-' + id}>Excluir aluno?</h2>
        </div>
        <p id={'delete-description-' + id}>
          O cadastro e o histórico de <strong>{name}</strong> serão excluídos
          permanentemente. Os convites enviados perderão a validade.
        </p>
        <div className="athlete-delete-actions">
          <button
            type="button"
            className="button"
            autoFocus
            disabled={busy}
            onClick={() => dialog.current?.close()}
          >
            Cancelar
          </button>
          <button
            type="button"
            className="button athlete-delete-confirm"
            disabled={busy}
            onClick={() => void remove()}
          >
            {busy ? 'Excluindo…' : 'Excluir aluno'}
          </button>
        </div>
      </dialog>
    </>
  );
}
