'use client';
import { useRef } from 'react';
import { Plus, Users, X } from 'lucide-react';
import { AthleteForm } from './athlete-form';
export function CreateAthlete({ invite }: { invite: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null),
    trigger = useRef<HTMLButtonElement>(null);
  function close() {
    dialog.current?.close();
    trigger.current?.focus();
  }
  return (
    <>
      <button
        ref={trigger}
        type="button"
        className="button primary-button"
        aria-haspopup="dialog"
        onClick={() => dialog.current?.showModal()}
      >
        <Plus size={17} strokeWidth={1.8} aria-hidden="true" />
        Novo aluno
      </button>
      <dialog
        ref={dialog}
        className="app-dialog"
        aria-labelledby="new-athlete-title"
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            const r = e.currentTarget.getBoundingClientRect();
            if (
              e.clientX < r.left ||
              e.clientX > r.right ||
              e.clientY < r.top ||
              e.clientY > r.bottom
            )
              close();
          }
        }}
        onClose={() => trigger.current?.focus()}
      >
        <div className="dialog-header">
          <div>
            <span className="dialog-eyebrow">
              <Users size={15} aria-hidden="true" />
              Alunos
            </span>
            <h2 id="new-athlete-title">Cadastrar aluno</h2>
            <p>Comece com os dados de contato do aluno.</p>
          </div>
          <button
            type="button"
            className="icon-button"
            aria-label="Fechar cadastro"
            onClick={close}
          >
            <X size={19} aria-hidden="true" />
          </button>
        </div>
        <AthleteForm invite={invite} onCreated={close} />
      </dialog>
    </>
  );
}
