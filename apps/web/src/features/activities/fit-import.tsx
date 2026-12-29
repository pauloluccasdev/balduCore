'use client';
import { notifySuccess, notifyError } from '../../components/toast';
import { useState, useRef } from 'react';
import Link from 'next/link';
import { FileUp, RefreshCw } from 'lucide-react';
interface ImportStatus {
  id: string;
  status: string;
  activityId: string | null;
  attempts: number;
  errorCode: string | null;
}
const labels: Record<string, string> = {
  queued: 'Na fila',
  processing: 'Processando',
  retry: 'Aguardando nova tentativa',
  processed: 'Concluída',
  failed: 'Falhou',
  cancelled: 'Cancelada',
};
export function FitImport({ athleteId }: { athleteId: string }) {
  const [items, setItems] = useState<ImportStatus[]>([]);
  const [busy, setBusy] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const [filename, setFilename] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  async function refresh() {
    const response = await fetch(`/api/athletes/${athleteId}/fit-imports`, {
      cache: 'no-store',
    });
    if (!response.ok)
      throw new Error(
        'Não foi possível consultar importações. Verifique o vínculo.',
      );
    setItems(await response.json());
  }
  async function upload(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    try {
      const data = new FormData(event.currentTarget);
      const file = data.get('file');
      if (!(file instanceof File) || !file.size || file.size > 5 * 1024 * 1024)
        throw new Error('Selecione um FIT de teste de até 5 MiB.');
      const session = await fetch('/api/auth/session', { cache: 'no-store' });
      if (!session.ok) throw new Error('Entre novamente para importar.');
      const { csrf } = await session.json();
      const response = await fetch(`/api/athletes/${athleteId}/fit-imports`, {
        method: 'POST',
        headers: {
          'content-type': 'application/octet-stream',
          'x-csrf-token': csrf,
          'x-demo-file': 'true',
        },
        body: file,
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.message ?? 'Falha na importação.');
      notifySuccess('FIT recebido. Acompanhe o processamento na lista.');
      form.current?.reset();
      setFilename('');
      setConfirmed(false);
      await refresh();
    } catch (error) {
      notifyError(
        error instanceof Error ? error.message : 'Falha na importação.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      className="fit-import"
      aria-label="Importação de atividade de teste"
    >
      <form ref={form} onSubmit={upload}>
        <input
          hidden
          ref={picker}
          aria-label="Arquivo FIT de teste"
          type="file"
          name="file"
          accept=".fit"
          disabled={busy}
          onChange={(event) => {
            setFilename(event.target.files?.[0]?.name ?? '');
            setConfirmed(false);
          }}
        />
        <div className="workout-import-bar">
          <span className="workout-import-symbol" aria-hidden="true">
            <FileUp size={22} />
          </span>
          <div className="workout-import-copy">
            <h3>Importar atividade de teste</h3>
            <p className="form-hint">
              {filename || 'Arquivo FIT com dados sintéticos · até 5 MiB'}
            </p>
          </div>
          <button
            className="button"
            type="button"
            disabled={busy}
            onClick={() => picker.current?.click()}
          >
            {filename ? 'Trocar arquivo' : 'Escolher arquivo'}
          </button>
        </div>
        {filename && (
          <div className="fit-import-confirm">
            <label className="consent-check">
              <input
                type="checkbox"
                required
                checked={confirmed}
                disabled={busy}
                onChange={(e) => setConfirmed(e.target.checked)}
              />
              Confirmo que este arquivo contém apenas dados sintéticos de teste.
            </label>
            <button
              className="button primary-button"
              disabled={busy || !confirmed}
            >
              {busy ? 'Validando FIT…' : 'Importar FIT de teste'}
            </button>
          </div>
        )}
      </form>
      <details
        className="fit-import-history"
        open={items.length > 0 || undefined}
        onToggle={(e) => {
          if (e.currentTarget.open && !items.length)
            void refresh().catch((error) => notifyError(error.message));
        }}
      >
        <summary>Histórico de importações</summary>
        <button
          className="button"
          type="button"
          disabled={busy}
          onClick={() =>
            void refresh().catch((error) => notifyError(error.message))
          }
        >
          <RefreshCw size={14} aria-hidden="true" /> Atualizar processamento
        </button>
        {items.length === 0 && (
          <p className="muted small">Nenhuma importação na lista.</p>
        )}
        {items.length > 0 && (
          <ul className="import-status-list">
            {items.map((item) => (
              <li key={item.id}>
                <span>
                  {labels[item.status] ?? item.status} · {item.attempts}{' '}
                  tentativa(s)
                </span>
                {item.errorCode && <code>{item.errorCode}</code>}
                {item.activityId && (
                  <Link href={`/atividades/${item.activityId}`}>
                    Ver atividade
                  </Link>
                )}
              </li>
            ))}
          </ul>
        )}
      </details>
    </section>
  );
}
