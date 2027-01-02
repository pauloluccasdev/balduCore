'use client';
import { createContext, useContext, useState, useRef, useEffect } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  ChevronDown,
  History,
  Activity as ActivityIcon,
  Moon,
  ChartNoAxesColumn,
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
import { AssistantHistory } from './assistant-history';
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
type Workout = Pick<
  Activity,
  'id' | 'name' | 'sport' | 'source' | 'isSynthetic' | 'startedAt'
>;
type Selected = {
  athlete: Athlete;
  activity?: Workout;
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
const workout = (a: Workout) =>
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
      {athlete ? (
        <h3>Selecionar treino</h3>
      ) : (
        <label>
          <Search size={16} aria-hidden />
          <input
            autoFocus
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
    'history' | 'new' | 'activities' | 'chat' | 'loading' | 'failed' | 'idle'
  >('idle');
  const [picking, setPicking] = useState(false);
  const selector = useRef<HTMLButtonElement>(null);
  function togglePicker(open: boolean) {
    setPicking(open);
    if (!open) selector.current?.focus();
  }
  const [mini, setMini] = useState(false);
  const [unread, setUnread] = useState(false);
  const { athlete, activity } = selected ?? {};
  function show() {
    setMini(false);
    setUnread(false);
    if (!dialog.current?.open) dialog.current?.showModal();
  }
  function choose(value: Selected, history = false) {
    setPicking(false);
    setRecent((old) =>
      [value.athlete.id, ...old.filter((id) => id !== value.athlete.id)].slice(
        0,
        3,
      ),
    );
    setSelected(value);
    setSuggestion(undefined);
    setMode(history ? 'history' : 'chat');
  }
  async function open(target: Target, history = false) {
    trigger.current = document.activeElement as HTMLElement;
    pending.current?.abort();
    show();
    setPicking(false);
    const { athleteId, activityId, draft, section } = target;
    if (!athleteId && !activityId) {
      setSuggestion(draft);
      setSelected(undefined);
      setMode('idle');
      setPicking(true);
      return;
    }
    if (
      selected &&
      athleteId === athlete?.id &&
      activityId === activity?.id &&
      !draft &&
      !history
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
          choose(
            {
              athlete: { id: student.id, name: student.name },
              draft,
              section,
            },
            history,
          );
      }
    } catch {
      if (!controller.signal.aborted) setMode('failed');
    }
  }
  function launch() {
    const [, area, id] = path.split('/');
    if (area === 'alunos' && id && id !== 'novo')
      return open(
        { athleteId: id, section: params.get('secao') ?? undefined },
        true,
      );
    if (['atividades', 'analise-esportiva'].includes(area) && id)
      return open({ activityId: id });
    if (area === 'planejamento')
      return open({
        athleteId: document.querySelector<HTMLElement>(
          '[data-planning-athlete]',
        )?.dataset.planningAthlete,
        section: 'prescricao',
      });
    if (area === 'assistente')
      return open({
        athleteId:
          params.get('aluno') ||
          document.querySelector<HTMLElement>('[data-assistant-athlete]')
            ?.dataset.assistantAthlete,
        section: params.get('historico') === 'saude' ? 'saude' : undefined,
        activityId: document.querySelector<HTMLElement>(
          '[data-assistant-activity]',
        )?.dataset.assistantActivity,
      });
    return open({});
  }
  function dismiss(minimize: boolean) {
    dialog.current?.close();
    setMini(minimize);
    if (!minimize) {
      pending.current?.abort();
      setSelected(undefined);
      setMode('idle');
      setPicking(false);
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
          if (picking && selected) togglePicker(false);
          else dismiss(false);
        }}
      >
        <header>
          {selected &&
            !picking &&
            (mode === 'activities' || mode === 'new') && (
              <button
                className="icon-button"
                aria-label="Voltar ao histórico"
                onClick={() => setMode('history')}
              >
                <ArrowLeft size={18} />
              </button>
            )}
          <div>
            <h2>
              <Sparkles size={18} aria-hidden /> Assistente IA
            </h2>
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
        <div className="assistant-switch">
          <button
            ref={selector}
            type="button"
            className="button"
            aria-expanded={picking}
            aria-label={
              athlete ? 'Trocar aluno · ' + athlete.name : 'Selecionar aluno'
            }
            disabled={mode === 'loading'}
            onClick={() => togglePicker(!picking)}
          >
            <Users size={16} aria-hidden />
            <span>{athlete?.name ?? 'Selecione um aluno'}</span>
            <ChevronDown size={16} aria-hidden />
          </button>
        </div>
        {picking ? (
          <Picker
            recent={recent}
            choose={({ athlete }) => {
              togglePicker(false);
              choose({ athlete, draft: suggestion }, !suggestion);
            }}
          />
        ) : mode === 'loading' ? (
          <p className="assistant-picker" role="status">
            Abrindo conversa…
          </p>
        ) : mode === 'failed' ? (
          <p className="assistant-picker" role="alert">
            Não foi possível abrir esta conversa. Selecione um aluno acima.
          </p>
        ) : !athlete ? (
          <p className="assistant-picker">
            Selecione um aluno para ver suas conversas.
          </p>
        ) : mode === 'history' ? (
          <AssistantHistory
            key={athlete.id}
            athleteId={athlete.id}
            start={() => setMode('new')}
            resume={(activity) =>
              choose({ athlete, activity, section: selected?.section })
            }
          />
        ) : mode === 'activities' ? (
          <Picker recent={recent} athlete={athlete} choose={choose} />
        ) : mode === 'new' ? (
          <section className="assistant-picker assistant-inbox">
            <h3>Nova conversa</h3>
            <button
              className="assistant-option"
              onClick={() => setMode('activities')}
            >
              <ActivityIcon size={18} />
              <span>
                Analisar um treino<small>Escolha uma atividade do aluno</small>
              </span>
              <ChevronRight size={16} />
            </button>
            <button
              className="assistant-option"
              onClick={() =>
                choose({ athlete, draft: 'Verificar recuperação' })
              }
            >
              <Moon size={18} />
              <span>Verificar recuperação</span>
              <ChevronRight size={16} />
            </button>
            <button
              className="assistant-option"
              onClick={() =>
                choose({ athlete, draft: 'Comparar volume semanal' })
              }
            >
              <ChartNoAxesColumn size={18} />
              <span>Comparar volume semanal</span>
              <ChevronRight size={16} />
            </button>
            <button
              className="assistant-option"
              onClick={() => choose({ athlete, section: selected?.section })}
            >
              <MessageCircle size={18} />
              <span>Pergunta livre</span>
              <ChevronRight size={16} />
            </button>
            <p>
              As perguntas gerais ficam juntas. Cada treino tem sua própria
              conversa.
            </p>
          </section>
        ) : null}
        {selected && athlete && mode === 'chat' && (
          <div className="assistant-session" hidden={picking}>
            <div className="assistant-context">
              <button onClick={() => setMode('history')}>
                <History size={15} />
                Histórico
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
                onClick={() => choose({ athlete, section: selected?.section })}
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
                  path === '/assistente' &&
                  params.get('aba') === 'conversas' &&
                  params.get('aluno') === athlete.id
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
