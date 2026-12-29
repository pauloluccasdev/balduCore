'use client';
import { notifySuccess, notifyError } from '../../components/toast';
import { useState, useRef } from 'react';
import Link from 'next/link';
import { Badge } from '../../components/ui';
import { FileUp, RefreshCw } from 'lucide-react';
interface ImportStatus {
  id: string;
  status: string;
  activityId: string | null;
  createdAt: string;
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
const sentAt = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'America/Sao_Paulo',
});
export function FitImport({
  athleteId,
  initialItems,
}: {
  athleteId: string;
  initialItems: ImportStatus[] | null;
}) {
  const [items, setItems] = useState(initialItems);
  const [refreshing, setRefreshing] = useState(false);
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
      <section
        className="fit-import-history"
        aria-label="Histórico de importações"
      >
        <header>
          <h3>Histórico de importações</h3>
          <button
            className="button"
            type="button"
            aria-label="Atualizar processamento"
            title="Atualizar processamento"
            disabled={busy || refreshing}
            onClick={async () => {
              setRefreshing(true);
              try {
                await refresh();
              } catch (error) {
                notifyError(
                  error instanceof Error
                    ? error.message
                    : 'Falha ao atualizar o histórico.',
                );
              } finally {
                setRefreshing(false);
              }
            }}
          >
            <RefreshCw size={16} aria-hidden="true" />
          </button>
        </header>
        {items?.length ? (
          <ul className="fit-history-list">
            {items.map((item) => (
              <li key={item.id}>
                <div>
                  <time dateTime={item.createdAt}>
                    {sentAt.format(new Date(item.createdAt))}
                  </time>
                  {item.attempts > 1 && (
                    <small>{item.attempts} tentativas</small>
                  )}
                  {item.errorCode && <small>Erro: {item.errorCode}</small>}
                </div>
                <Badge
                  tone={
                    item.status === 'processed'
                      ? 'success'
                      : item.status === 'failed'
                        ? 'danger'
                        : 'neutral'
                  }
                >
                  {labels[item.status] ?? item.status}
                </Badge>
                {item.activityId && (
                  <Link href={`/atividades/${item.activityId}`}>
                    Ver atividade
                  </Link>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted small">
            {items
              ? 'Nenhum arquivo importado ainda.'
              : 'Não foi possível carregar o histórico.'}
          </p>
        )}
      </section>
    </section>
  );
}
