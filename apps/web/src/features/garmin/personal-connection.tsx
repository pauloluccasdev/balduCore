'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, useRef, useCallback } from 'react';
import { Badge, Card } from '../../components/ui';
import { notifySuccess, notifyError } from '../../components/toast';
import { mutate } from '../../lib/client-api';
export interface PersonalStatus {
  allowed: boolean;
  configured?: boolean;
  confirmation?: string;
  confirmationVersion?: string;
  athleteId?: string | null;
  athleteName?: string | null;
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
export function PersonalConnection({
  initial,
  athlete,
}: {
  initial: PersonalStatus;
  athlete?: { id: string; name: string };
}) {
  const router = useRouter();
  const [data, setData] = useState(initial);
  const [now, setNow] = useState(Date.now);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);

  const [notice, setNotice] = useState('');
  const watching = useRef(false);
  const revision = useRef(0);
  const [submittingSync, setSubmittingSync] = useState(false);
  const applyStatus = useCallback((next: PersonalStatus) => {
    setData(next);
    if (watching.current && next.event?.status === 'processed') {
      watching.current = false;
      notifySuccess('Sincronização concluída.');
    } else if (next.event?.status === 'failed') watching.current = false;
  }, []);
  useEffect(() => {
    if (!data.allowed || !data.active) return;
    const controller = new AbortController();
    const timer = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      setNow(Date.now());
      const request = ++revision.current;
      void fetch('/api/garmin/personal', {
        cache: 'no-store',
        signal: controller.signal,
      })
        .then(async (r) => {
          if (r.ok) {
            const next = await r.json();
            if (request === revision.current && !controller.signal.aborted)
              applyStatus(next);
          }
        })
        .catch(() => {});
    }, 5000);
    return () => {
      clearInterval(timer);
      controller.abort();
    };
  }, [data.allowed, data.active, applyStatus]);
  async function action(path: 'connect' | 'sync' | 'disconnect') {
    setBusy(true);
    watching.current = false;
    setSubmittingSync(path === 'sync');

    setNotice('');
    try {
      if (!athlete)
        throw new Error('Abra o perfil do aluno para gerenciar esta conexão.');
      await mutate(
        `/garmin/personal/${path}`,
        'POST',
        path === 'connect'
          ? {
              athleteId: athlete?.id,
              confirmOwnData: confirmed,
              version: data.confirmationVersion,
            }
          : undefined,
      );
      watching.current = path === 'sync';
      const request = ++revision.current;
      const r = await fetch('/api/garmin/personal', { cache: 'no-store' });
      if (!r.ok)
        throw new Error('Não foi possível atualizar o estado da conexão.');
      const next = await r.json();
      if (request === revision.current) applyStatus(next);
      setConfirmed(false);
      router.refresh();
      setNotice(
        path === 'sync'
          ? ''
          : path === 'disconnect'
            ? 'Acesso local encerrado. Para revogar a chave também na Garmin, exclua-a no Garmin Connect.'
            : 'Garmin conectada ao aluno selecionado. Você já pode sincronizar as atividades.',
      );
    } catch (err) {
      notifyError(
        err instanceof Error
          ? err.message
          : 'Não foi possível concluir a operação.',
      );
    } finally {
      setSubmittingSync(false);
      setBusy(false);
    }
  }
  if (!data.allowed) return null;
  if (!athlete)
    return (
      <Card title="Garmin — piloto local">
        <p className="small muted">
          A Garmin configurada será conectada ao cadastro do aluno usado no
          teste, separado da conta do treinador.
        </p>
        {data.athleteId ? (
          <>
            <p>
              Aluno vinculado: <strong>{data.athleteName}</strong>
            </p>
            <Link className="button" href={`/alunos/${data.athleteId}`}>
              Gerenciar Garmin do aluno
            </Link>
          </>
        ) : (
          <Link className="button" href="/alunos">
            Cadastrar ou selecionar o aluno
          </Link>
        )}
      </Card>
    );
  if (data.athleteId && data.athleteId !== athlete.id)
    return (
      <Card title="Convite e conexão Garmin">
        <p>
          Esta chave de teste já está vinculada a{' '}
          <strong>{data.athleteName}</strong>. Ela não será usada neste
          cadastro.
        </p>
        <Link className="button" href={`/alunos/${data.athleteId}`}>
          Abrir aluno vinculado
        </Link>
      </Card>
    );
  const pending = Boolean(
    data.event && ['queued', 'retry', 'processing'].includes(data.event.status),
  );
  const cooling = Boolean(
    data.nextRequestAt && Date.parse(data.nextRequestAt) > now,
  );
  return (
    <Card
      className="garmin-summary"
      title="Conexão Garmin"
      aside={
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
      }
    >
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
                ? 'Reconectar Garmin do aluno'
                : 'Conectar Garmin do aluno'}
          </button>
        </div>
      )}
      {data.active && (
        <>
          <dl className="garmin-facts">
            <div>
              <dt>Última sincronização</dt>
              <dd>
                {data.lastSyncedAt
                  ? new Date(data.lastSyncedAt).toLocaleString('pt-BR', {
                      timeZone: 'America/Sao_Paulo',
                    })
                  : 'Ainda não sincronizada'}
              </dd>
            </div>
            <div>
              <dt>Processamento</dt>
              <dd>
                {data.workerOnline
                  ? 'Disponível'
                  : 'Offline — solicitações aguardam processamento'}
              </dd>
            </div>
          </dl>
          <div className="athlete-actions">
            {' '}
            {data.status === 'connected' && (
              <button
                className="button primary-button"
                aria-busy={pending || submittingSync}
                disabled={busy || pending || cooling}
                onClick={() => void action('sync')}
              >
                {pending || submittingSync
                  ? data.event?.status === 'retry' && !submittingSync
                    ? 'Nova tentativa agendada…'
                    : 'Sincronizando…'
                  : 'Sincronizar atividades recentes'}
              </button>
            )}
            {data.athleteId && (
              <Link
                className="button"
                href={`/atividades?athleteId=${data.athleteId}`}
              >
                Ver atividades do aluno
              </Link>
            )}
          </div>
          <p className="small muted">
            Busca automática a cada 15 minutos enquanto o serviço local estiver
            ativo. Cada consulta verifica os 20 treinos mais recentes.
          </p>

          {(data.lastError || data.event?.status === 'failed') && (
            <p className="form-error" role="status">
              {errors[data.lastError ?? data.event?.errorCode ?? ''] ??
                'A sincronização encontrou uma falha. Confira a conexão e tente novamente.'}
            </p>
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
              Desconectar Garmin do aluno
            </button>
          </details>
        </>
      )}

      {notice && <p role="status">{notice}</p>}
    </Card>
  );
}
