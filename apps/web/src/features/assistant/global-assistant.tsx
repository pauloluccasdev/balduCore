'use client';
import { createContext, useContext, useState, useRef, useEffect } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  ChevronRight,
  Clock3,
  MessageCircle,
  Minus,
  Search,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { sports, type Activity } from '../activities/types';
import { AIReading } from './ai-reading';

type Athlete = {
  id: string;
  name: string;
  relationship?: { garminConnection?: { status: string } | null } | null;
};
type Target = {
  athleteId?: string;
  activityId?: string;
  draft?: string;
  section?: string;
};
type Selected = {
  athlete: Athlete;
  activity?: Activity;
  draft?: string;
  section?: string;
};
const AssistantContext = createContext<(target: Target) => void>(() => {});
export const useAssistant = () => useContext(AssistantContext);
const date = (value: string) =>
  new Date(value).toLocaleString('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'America/Sao_Paulo',
  });
const workout = (a: Activity) =>
  (a.name || sports[a.sport]) +
  (a.isSynthetic ? ' · Teste' : '') +
  ' · ' +
  date(a.startedAt);
async function read<T>(url: string, signal: AbortSignal): Promise<T> {
  const res = await fetch('/api/' + url, { cache: 'no-store', signal });
  if (!res.ok) throw new Error();
  return res.json();
}

function Picker({
  recent,
  athlete,
  choose,
}: {
  recent: string[];
  athlete?: Athlete;
  choose: (selection: Selected) => void;
}) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<{
    items: (Activity | Athlete)[];
    total: number;
  }>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const prioritize = !athlete && !search.trim() && recent.length > 0;
  const query = new URLSearchParams({
    limit: '10',
    page: String(page),
    q: search,
    ...(prioritize ? { recent: recent.join(',') } : {}),
    ...(athlete ? { athleteId: athlete.id } : { status: 'active' }),
  });
  const url = (athlete ? 'activities?' : 'athletes?') + query;
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const data = await read<{
          items: (Activity | Athlete)[];
          total: number;
        }>(url, controller.signal);
        if (!controller.signal.aborted) setResult(data);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [url, retry]);
  function reset() {
    setFailed(false);
    setResult(undefined);
  }
  return (
    <div className="assistant-picker assistant-selection">
      <h3>
        {athlete ? 'Sobre qual treino?' : 'Sobre qual aluno vamos conversar?'}
      </h3>
      {athlete ? (
        <button className="button" onClick={() => choose({ athlete })}>
          Visão geral do aluno
        </button>
      ) : (
        <label>
          <Search size={16} aria-hidden />
          <input
            aria-label="Buscar aluno"
            placeholder="Buscar aluno pelo nome"
            value={search}
            maxLength={120}
            onChange={(e) => {
              reset();
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </label>
      )}
      <div className="assistant-results" key={url}>
        {failed ? (
          <p role="alert">
            Não foi possível carregar a lista.{' '}
            <button
              className="button"
              onClick={() => {
                reset();
                setRetry((v) => v + 1);
              }}
            >
              Tentar novamente
            </button>
          </p>
        ) : !result ? (
          <p role="status">Buscando…</p>
        ) : !result.items.length ? (
          <p>
            {athlete
              ? 'Nenhum treino disponível.'
              : 'Nenhum aluno ativo encontrado.'}
          </p>
        ) : (
          result.items.map((item) => (
            <button
              className="assistant-option"
              key={item.id}
              onClick={() =>
                choose(
                  'athleteId' in item
                    ? {
                        athlete: { id: item.athleteId, name: item.athleteName },
                        activity: item,
                      }
                    : { athlete: { id: item.id, name: item.name } },
                )
              }
            >
              {'athleteId' in item ? (
                workout(item)
              ) : (
                <span title={item.name}>
                  {item.name}
                  {item.relationship?.garminConnection?.status ===
                    'connected' && <small>Garmin conectada</small>}
                </span>
              )}
              {prioritize && recent.includes(item.id) && (
                <span className="assistant-recent" title="Recente nesta sessão">
                  <Clock3 size={14} aria-hidden />
                  Recente
                </span>
              )}
              <ChevronRight size={16} aria-hidden />
            </button>
          ))
        )}
      </div>
      {result && result.total > 10 && (
        <div className="assistant-pages">
          <small role="status">
            {page} de {Math.ceil(result.total / 10)}
          </small>
          {[-1, 1].map((n) => (
            <button
              key={n}
              className="button"
              disabled={n === -1 ? page === 1 : page * 10 >= result.total}
              onClick={() => {
                reset();
                setPage(page + n);
              }}
            >
              {n === -1 ? 'Anterior' : 'Próxima'}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function GlobalAssistant({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const dialog = useRef<HTMLDialogElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const pending = useRef<AbortController | null>(null);
  const [recent, setRecent] = useState<string[]>([]);
  const [suggestion, setSuggestion] = useState<string>();
  const [selected, setSelected] = useState<Selected>();
  const [mode, setMode] = useState<
    'athletes' | 'activities' | 'chat' | 'loading' | 'failed'
  >('athletes');
  const [mini, setMini] = useState(false);
  const [unread, setUnread] = useState(false);
  const { athlete, activity } = selected ?? {};
  function show() {
    setMini(false);
    setUnread(false);
    if (!dialog.current?.open) dialog.current?.showModal();
  }
  function choose(value: Selected) {
    setRecent((old) =>
      [value.athlete.id, ...old.filter((id) => id !== value.athlete.id)].slice(
        0,
        3,
      ),
    );
    setSelected({ ...value, draft: value.draft ?? suggestion });
    setSuggestion(undefined);
    setMode('chat');
  }
  async function open(target: Target) {
    trigger.current = document.activeElement as HTMLElement;
    pending.current?.abort();
    show();
    const { athleteId, activityId, draft, section } = target;
    if (!athleteId && !activityId) {
      setSuggestion(draft);
      setSelected(undefined);
      setMode('athletes');
      return;
    }
    if (
      selected &&
      athleteId === athlete?.id &&
      activityId === activity?.id &&
      !draft
    ) {
      setMode('chat');
      return;
    }
    setSuggestion(undefined);
    setSelected(undefined);
    setMode('loading');
    const controller = new AbortController();
    pending.current = controller;
    try {
      if (activityId) {
        const item = await read<Activity>(
          'activities/' + encodeURIComponent(activityId),
          controller.signal,
        );
        if (athleteId && item.athleteId !== athleteId) throw new Error();
        if (!controller.signal.aborted)
          choose({
            athlete: { id: item.athleteId, name: item.athleteName },
            activity: item,
            draft,
          });
      } else {
        const student = await read<Athlete>(
          'athletes/' + encodeURIComponent(athleteId!),
          controller.signal,
        );
        if (!controller.signal.aborted)
          choose({
            athlete: { id: student.id, name: student.name },
            draft,
            section,
          });
      }
    } catch {
      if (!controller.signal.aborted) setMode('failed');
    }
  }
  function launch() {
    const [, area, id] = path.split('/');
    if (area === 'alunos' && id && id !== 'novo')
      return open({ athleteId: id, section: params.get('secao') ?? undefined });
    if (['atividades', 'analise-esportiva'].includes(area) && id)
      return open({ activityId: id });
    if (area === 'assistente')
      return open({
        athleteId:
          params.get('aluno') ||
          document.querySelector<HTMLElement>('[data-assistant-athlete]')
            ?.dataset.assistantAthlete,
        activityId: params.get('treino') || undefined,
      });
    return open({});
  }
  function dismiss(minimize: boolean) {
    dialog.current?.close();
    setMini(minimize);
    if (!minimize) {
      pending.current?.abort();
      setSelected(undefined);
      setMode('athletes');
      setUnread(false);
      setSuggestion(undefined);
    }
    requestAnimationFrame(() =>
      (minimize || !trigger.current?.isConnected
        ? launcher.current
        : trigger.current
      )?.focus({ preventScroll: true }),
    );
  }
  return (
    <AssistantContext.Provider value={open}>
      {children}
      {mini ? (
        <div className="history-minimized">
          <button
            ref={launcher}
            onClick={show}
            aria-label={
              'Restaurar conversa · ' +
              (athlete?.name ?? 'Assistente IA') +
              (unread ? ' · Nova resposta' : '')
            }
          >
            <MessageCircle size={18} aria-hidden />
            <span>{athlete?.name ?? 'Assistente IA'}</span>
            {unread && <i aria-hidden />}
          </button>
          <button
            aria-label="Fechar conversa minimizada"
            onClick={() => dismiss(false)}
          >
            <X size={18} aria-hidden />
          </button>
        </div>
      ) : (
        <button
          ref={launcher}
          type="button"
          className="assistant-launch"
          aria-label="Assistente IA"
          aria-haspopup="dialog"
          title="Assistente IA"
          onClick={launch}
        >
          <Sparkles size={23} aria-hidden />
        </button>
      )}
      <dialog
        ref={dialog}
        className="coach-panel history-panel"
        aria-label="Assistente IA"
        onCancel={(event) => {
          event.preventDefault();
          dismiss(false);
        }}
      >
        <header>
          {selected && mode !== 'chat' && (
            <button
              className="icon-button"
              aria-label="Voltar à conversa"
              onClick={() => setMode('chat')}
            >
              <ArrowLeft size={18} />
            </button>
          )}
          <div>
            <h2>
              <Sparkles size={18} aria-hidden /> Assistente IA
            </h2>
            {mode !== 'athletes' && athlete && <p>{athlete.name}</p>}
          </div>
          <button
            className="icon-button"
            aria-label="Minimizar conversa"
            title="Minimizar conversa"
            onClick={() => dismiss(true)}
          >
            <Minus size={19} />
          </button>
          <button
            className="icon-button"
            aria-label="Fechar conversa"
            title="Fechar conversa"
            onClick={() => dismiss(false)}
          >
            <X size={19} />
          </button>
        </header>
        {mode === 'loading' && (
          <p className="assistant-picker" role="status">
            Abrindo conversa…
          </p>
        )}
        {mode === 'failed' && (
          <div className="assistant-picker">
            <p role="alert">Não foi possível abrir este contexto.</p>
            <button className="button" onClick={() => setMode('athletes')}>
              Selecionar aluno
            </button>
          </div>
        )}
        {(mode === 'athletes' || mode === 'activities') && (
          <Picker
            recent={recent}
            key={mode}
            athlete={mode === 'activities' ? athlete : undefined}
            choose={choose}
          />
        )}
        {selected && athlete && (
          <div className="assistant-session" hidden={mode !== 'chat'}>
            <div className="assistant-context">
              <button onClick={() => setMode('athletes')}>
                <Users size={15} />
                Trocar aluno
              </button>
              <button onClick={() => setMode('activities')}>
                {activity ? 'Trocar treino' : 'Selecionar treino'}
                <ChevronRight size={15} />
              </button>
            </div>
            {activity && (
              <button
                className="assistant-specific"
                title="Voltar à visão geral"
                onClick={() => choose({ athlete })}
              >
                <span>{workout(activity)}</span>
                <X size={16} />
              </button>
            )}
            <AIReading
              key={athlete.id + ':' + (activity?.id ?? 'general')}
              athleteId={athlete.id}
              activityId={activity?.id}
              initialDraft={selected.draft}
              section={selected.section}
              eligible={
                process.env.NODE_ENV === 'development' &&
                !!activity?.isSynthetic &&
                ['manual_fit', 'garmin_mock'].includes(activity.source)
              }
              onSaved={() => {
                if (!dialog.current?.open) setUnread(true);
                if (
                  activity &&
                  path === '/alunos/' + athlete.id &&
                  params.get('secao') === 'pesquisas'
                )
                  router.refresh();
              }}
            />
          </div>
        )}
      </dialog>
    </AssistantContext.Provider>
  );
}

export function AssistantButton({
  athleteId,
  activityId,
  children,
}: {
  athleteId: string;
  activityId?: string;
  children: React.ReactNode;
}) {
  const open = useAssistant();
  const params = useSearchParams();
  return (
    <button
      className="button"
      type="button"
      aria-haspopup="dialog"
      onClick={() =>
        open({
          athleteId,
          activityId,
          section: params.get('secao') ?? undefined,
        })
      }
    >
      <Sparkles size={16} aria-hidden />
      {children}
    </button>
  );
}
