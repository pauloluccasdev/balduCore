'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Badge, Card } from '../../components/ui';
import { mutate } from '../../lib/client-api';
export interface PersonalStatus {
  allowed: boolean;
  configured?: boolean;
  confirmation?: string;
  confirmationVersion?: string;
  athleteId?: string | null;
  status?: string;
  active?: boolean;
  lastError?: string | null;
  lastSyncedAt?: string | null;
  nextRequestAt?: string | null;
  workerOnline?: boolean;
  event?: { status: string; errorCode: string | null } | null;
}
const labels: Record<string, string> = {
  not_connected: 'Não conectada',
  connected: 'Conectada',
  error: 'Requer reconexão',
  disconnected: 'Desconectada',
};
const errors: Record<string, string> = {
  personal_authorization_expired:
    'A chave Garmin expirou ou foi revogada. Atualize sua chave e reconecte.',
  personal_key_changed:
    'A chave foi alterada. Desconecte antes de conectar a nova chave.',
  personal_rate_limited:
    'A Garmin limitou as consultas. A próxima tentativa respeitará o prazo informado.',
  personal_account_changed:
    'A chave está ligada a outra conta Garmin. A importação foi bloqueada.',
  personal_invalid_activity:
    'Uma atividade retornou dados incompatíveis. O lote não foi importado.',
};
export function PersonalConnection({ initial }: { initial: PersonalStatus }) {
  const [data, setData] = useState(initial);
  const [now, setNow] = useState(Date.now);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  useEffect(() => {
    if (!data.allowed || !data.active) return;
    const controller = new AbortController();
    const timer = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      setNow(Date.now());
      void fetch('/api/garmin/personal', {
        cache: 'no-store',
        signal: controller.signal,
      })
        .then(async (r) => {
          if (r.ok) setData(await r.json());
        })
        .catch(() => {});
    }, 5000);
    return () => {
      clearInterval(timer);
      controller.abort();
    };
  }, [data.allowed, data.active]);
  async function action(path: 'connect' | 'sync' | 'disconnect') {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await mutate(
        `/garmin/personal/${path}`,
        'POST',
        path === 'connect'
          ? { confirmOwnData: confirmed, version: data.confirmationVersion }
          : undefined,
      );
      const r = await fetch('/api/garmin/personal', { cache: 'no-store' });
      if (!r.ok)
        throw new Error('Não foi possível atualizar o estado da conexão.');
      setData(await r.json());
      setConfirmed(false);
      setNotice(
        path === 'sync'
          ? 'Sincronização solicitada. O processamento acontece em segundo plano.'
          : path === 'disconnect'
            ? 'Acesso local encerrado. Para revogar a chave também na Garmin, exclua-a no Garmin Connect.'
            : 'Garmin conectada. Você já pode sincronizar suas atividades.',
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível concluir a operação.',
      );
    } finally {
      setBusy(false);
    }
  }
  if (!data.allowed) return null;
  const pending = Boolean(
    data.event && ['queued', 'retry', 'processing'].includes(data.event.status),
  );
  const cooling = Boolean(
    data.nextRequestAt && Date.parse(data.nextRequestAt) > now,
  );
  return (
    <Card title="Garmin Personal — minha conta">
      <Badge
        tone={
          data.status === 'connected'
            ? 'success'
            : data.status === 'error'
              ? 'danger'
              : 'neutral'
        }
      >
        {labels[data.status ?? 'not_connected'] ?? 'Não conectada'}
      </Badge>
      <p className="small muted">
        Leitura dos seus próprios dados reais neste ambiente local. Este acesso
        não conecta outros alunos.
      </p>
      {!data.configured && (
        <p role="status">
          A conexão pessoal ainda não foi configurada neste ambiente.
        </p>
      )}
      {data.status !== 'connected' && (
        <div className="athlete-form">
          <label className="consent-check">
            <input
              type="checkbox"
              checked={confirmed}
              disabled={busy}
              onChange={(e) => setConfirmed(e.target.checked)}
            />
            {data.confirmation}
          </label>
          <button
            className="button primary-button"
            disabled={busy || !data.configured || !confirmed}
            onClick={() => void action('connect')}
          >
            {busy
              ? 'Aguarde…'
              : data.active
                ? 'Reconectar minha Garmin'
                : 'Conectar minha Garmin'}
          </button>
        </div>
      )}
      {data.active && (
        <>
          <dl className="profile-status">
            <dt>Última sincronização</dt>
            <dd>
              {data.lastSyncedAt
                ? new Date(data.lastSyncedAt).toLocaleString('pt-BR')
                : 'Ainda não sincronizada'}
            </dd>
            <dt>Processamento</dt>
            <dd>
              {data.workerOnline
                ? 'Disponível'
                : 'Offline — solicitações aguardam processamento'}
            </dd>
          </dl>
          {data.status === 'connected' && (
            <button
              className="button primary-button"
              disabled={busy || pending || cooling}
              onClick={() => void action('sync')}
            >
              {pending
                ? 'Sincronização em andamento…'
                : 'Sincronizar atividades recentes'}
            </button>
          )}
          <p className="small muted">
            Até 20 atividades recentes por consulta, com intervalo mínimo de um
            minuto. O primeiro incremento importa resumos; não inclui curvas,
            amostras ou histórico completo.
          </p>
          {pending && (
            <p role="status">
              {data.event?.status === 'retry'
                ? 'Nova tentativa agendada.'
                : 'Aguardando conclusão do processamento.'}
            </p>
          )}
          {data.event?.status === 'processed' && (
            <p role="status">Última sincronização concluída.</p>
          )}
          {(data.lastError || data.event?.status === 'failed') && (
            <p className="form-error" role="status">
              {errors[data.lastError ?? data.event?.errorCode ?? ''] ??
                'A sincronização encontrou uma falha. Confira a conexão e tente novamente.'}
            </p>
          )}
          {data.athleteId && (
            <Link
              className="button"
              href={`/atividades?athleteId=${data.athleteId}`}
            >
              Ver minhas atividades
            </Link>
          )}
          <details className="consent-document">
            <summary>Encerrar acesso pessoal</summary>
            <p className="small muted">
              Interrompe a coleta e o acesso esportivo local. Não apaga seu
              histórico nem revoga a chave no Garmin Connect.
            </p>
            <button
              className="button"
              disabled={busy}
              onClick={() => void action('disconnect')}
            >
              Desconectar minha Garmin
            </button>
          </details>
        </>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
    </Card>
  );
}
