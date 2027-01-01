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
  demo,
}: {
  athleteId: string;
  initialItems: ImportStatus[] | null;
  demo: boolean;
}) {
  const [items, setItems] = useState(initialItems);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const [filename, setFilename] = useState('');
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
  async function upload(file: File) {
    setFilename(file.name);
    setBusy(true);
    try {
      if (!file.size || file.size > 5 * 1024 * 1024)
        throw new Error('Selecione um arquivo de até 5 MiB.');
      if (!(demo ? /\.fit$/i : /\.(fit|tcx)$/i).test(file.name))
        throw new Error(
          demo
            ? 'Selecione um arquivo FIT de teste.'
            : 'Formato incompatível. Selecione um arquivo .fit ou .tcx descompactado.',
        );
      const session = await fetch('/api/auth/session', { cache: 'no-store' });
      if (!session.ok) throw new Error('Entre novamente para importar.');
      const { csrf } = await session.json();
      const response = await fetch(`/api/athletes/${athleteId}/fit-imports`, {
        method: 'POST',
        headers: {
          'content-type': 'application/octet-stream',
          'x-csrf-token': csrf,
          ...(demo ? { 'x-demo-file': 'true' } : {}),
        },
        body: file,
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.message ?? 'Falha na importação.');
      notifySuccess(
        demo
          ? 'FIT recebido. Acompanhe o processamento na lista.'
          : 'Atividade recebida para processamento.',
      );
      await refresh();
    } catch (error) {
      notifyError(
        error instanceof Error ? error.message : 'Falha na importação.',
      );
    } finally {
      setFilename('');
      setBusy(false);
    }
  }
  return (
    <section className="fit-import" aria-label="Importação de atividade">
      <input
        hidden
        ref={picker}
        aria-label={demo ? 'Arquivo FIT de teste' : 'Arquivo de atividade'}
        type="file"
        name="file"
        accept={demo ? '.fit' : '.fit,.tcx'}
        disabled={busy}
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          if (file) void upload(file);
        }}
      />
      <div className="workout-import-bar">
        <span className="workout-import-symbol" aria-hidden="true">
          <FileUp size={22} />
        </span>
        <div className="workout-import-copy">
          <h3>{demo ? 'Importar atividade de teste' : 'Importar atividade'}</h3>
          <p className="form-hint">
            {filename ||
              (demo
                ? 'Arquivo FIT com dados sintéticos · até 5 MiB'
                : 'Arquivo FIT ou TCX · até 5 MiB')}
          </p>
        </div>
        <button
          className="button"
          type="button"
          disabled={busy}
          onClick={() => picker.current?.click()}
        >
          {busy
            ? 'Importando…'
            : demo
              ? 'Importar FIT de teste'
              : 'Escolher arquivo'}
        </button>
      </div>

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
