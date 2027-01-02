'use client';
import Link from 'next/link';
import { useState, useRef, useEffect } from 'react';
import { LockKeyhole, Plus, Sparkles, X, NotebookPen } from 'lucide-react';
import { Card } from '../../components/ui';
import { Pagination } from '../../components/pagination';
import { Select } from '../../components/select';
import { mutate } from '../../lib/client-api';
import { sports } from '../activities/types';

type Note = {
  id: string;
  text: string;
  activityId: string | null;
  createdAt: string;
  shared: boolean;
  activity: { sport: string; startedAt: string; isSynthetic: boolean } | null;
};
type Page = { total: number; items: Note[]; authorized: boolean };
const date = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'America/Sao_Paulo',
});
function Entry({ note, preview = false }: { note: Note; preview?: boolean }) {
  const a = note.activity;
  return (
    <article className="note-entry">
      <div className="note-meta">
        <time dateTime={note.createdAt}>
          {date.format(new Date(note.createdAt))}
        </time>
        {note.shared ? (
          <span>
            <Sparkles size={14} aria-hidden />
            Disponível para IA
          </span>
        ) : (
          <span>
            <LockKeyhole size={13} aria-hidden />
            Privada
          </span>
        )}
      </div>
      <p className={preview ? 'note-preview' : ''}>{note.text}</p>
      {a ? (
        <Link className="small" href={'/atividades/' + note.activityId}>
          {sports[a.sport] ?? a.sport} · {date.format(new Date(a.startedAt))}
          {a.isSynthetic ? ' · Teste' : ''}
        </Link>
      ) : (
        <small className="muted">Nota geral</small>
      )}
    </article>
  );
}

export function CoachNotes({
  athlete,
  activities,
}: {
  athlete: { id: string; name: string };
  activities: { id: string; label: string; synthetic: boolean }[];
}) {
  const path = '/athletes/' + athlete.id + '/notes';
  const form = useRef<HTMLDialogElement>(null);
  const drawer = useRef<HTMLDialogElement>(null);
  const [latest, setLatest] = useState<Page>();
  const [history, setHistory] = useState<Page>();
  const [page, setPage] = useState(0);
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [failed, setFailed] = useState(false);
  const [draft, setDraft] = useState('');
  const [activity, setActivity] = useState('');
  const [share, setShare] = useState(false);
  const request = useRef('');
  const canShare =
    latest?.authorized && !activities.find((a) => a.id === activity)?.synthetic;
  useEffect(() => {
    const controller = new AbortController();
    const read = async (n: number, limit: number) => {
      const response = await fetch(
        '/api' + path + '?page=' + n + '&limit=' + limit,
        { signal: controller.signal, cache: 'no-store' },
      );
      if (!response.ok) throw new Error();
      return (await response.json()) as Page;
    };

    Promise.all([read(1, 3), page ? read(page, 5) : undefined])
      .then(([data, list]) => {
        if (!controller.signal.aborted) {
          setFailed(false);
          setLatest(data);
          setHistory(list);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [page, reload, path]);
  function changePage(n: number) {
    setHistory(undefined);
    setFailed(false);
    setPage(n);
  }
  async function save(note?: Note) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      if (note)
        await mutate(path, 'PATCH', { id: note.id, share: !note.shared });
      else {
        request.current ||= crypto.randomUUID();
        await mutate(path, 'PUT', {
          id: request.current,
          text: draft.trim(),
          activityId: activity || null,
          share: !!canShare && share,
        });
        request.current = '';
        setDraft('');
        setActivity('');
        setShare(false);
        form.current?.close();
      }
      setHistory(undefined);
      setReload((n) => n + 1);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Não foi possível salvar a nota.',
      );
    } finally {
      setBusy(false);
    }
  }
  const retry = (
    <div role="alert">
      Não foi possível carregar as notas.{' '}
      <button className="button" onClick={() => setReload((n) => n + 1)}>
        Tentar novamente
      </button>
    </div>
  );
  return (
    <Card
      title="Notas do treinador"
      className="board-wide weekly-context coach-notes"
      aside={
        <button
          className="button"
          disabled={!latest || failed}
          onClick={() => {
            setError('');
            form.current?.showModal();
          }}
        >
          <Plus size={16} aria-hidden />
          Adicionar nota
        </button>
      }
    >
      {failed ? (
        retry
      ) : !latest ? (
        <p role="status">Carregando notas…</p>
      ) : latest.total ? (
        <div className="note-previews">
          {latest.items.map((note) => (
            <Entry key={note.id} note={note} preview />
          ))}
        </div>
      ) : (
        <p className="muted">
          Registre uma observação sobre o aluno ou um treino da semana.
        </p>
      )}
      <div className="note-links">
        <button
          className="button"
          onClick={() => {
            setError('');
            changePage(1);
            drawer.current?.showModal();
          }}
        >
          Ver histórico
        </button>
        <Link className="small" href={'/alunos/' + athlete.id + '/feedback'}>
          Diários de treino
        </Link>
      </div>
      <dialog
        className="app-dialog"
        ref={form}
        aria-labelledby="note-create"
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <div className="dialog-header">
          <div>
            <h2 id="note-create">Adicionar nota</h2>
            <p>{athlete.name}</p>
          </div>
          <button
            className="button icon-button"
            disabled={busy}
            aria-label="Fechar cadastro de nota"
            onClick={() => form.current?.close()}
          >
            <X size={18} />
          </button>
        </div>
        <form
          className="note-form"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
          onChange={() => {
            request.current = '';
          }}
        >
          <label>
            Vincular a
            <Select
              aria-label="Vincular a"
              disabled={busy}
              value={activity}
              onChange={({ target }) => {
                request.current = '';
                setActivity(target.value);
                setShare(false);
              }}
            >
              <option value="">Aluno · Nota geral</option>
              {activities.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </Select>
          </label>
          <label>
            Observação
            <textarea
              required
              maxLength={500}
              rows={5}
              placeholder="O que você observou?"
              disabled={busy}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
            />
          </label>
          <label className="note-permission">
            <input
              type="checkbox"
              checked={!!canShare && share}
              disabled={!canShare || busy}
              onChange={(e) => setShare(e.target.checked)}
            />
            Permitir que a IA use esta nota
          </label>
          <small className="muted">
            {!latest?.authorized
              ? 'Privada. O aluno ainda não autorizou o uso de notas com a OpenAI.'
              : !canShare
                ? 'Notas de atividades de teste são privadas.'
                : 'A OpenAI poderá receber até três notas autorizadas por consulta. Evite dados pessoais. Você pode interromper novos envios no histórico.'}
          </small>
          {error && <p role="alert">{error}</p>}
          <button
            className="button primary-button"
            disabled={busy || !draft.trim()}
          >
            {busy ? 'Salvando…' : 'Salvar nota'}
          </button>
        </form>
      </dialog>
      <dialog
        ref={drawer}
        className="coach-panel note-history"
        aria-labelledby="note-history-title"
        onClose={() => changePage(0)}
      >
        <header className="dialog-header">
          <div>
            <h2 id="note-history-title">
              <NotebookPen size={17} aria-hidden /> Histórico de notas
            </h2>
            <p>{athlete.name}</p>
          </div>
          <button
            className="button icon-button"
            aria-label="Fechar histórico"
            onClick={() => drawer.current?.close()}
          >
            <X size={18} />
          </button>
        </header>
        {error && <p role="alert">{error}</p>}
        {failed ? (
          retry
        ) : !history ? (
          <p role="status">Carregando notas…</p>
        ) : !history.total ? (
          <p>Nenhuma nota registrada.</p>
        ) : (
          <>
            {history.items.map((note) => (
              <div className="note-row" key={note.id}>
                <Entry note={note} />
                {history.authorized && !note.activity?.isSynthetic && (
                  <button
                    className="button"
                    disabled={busy}
                    onClick={() => void save(note)}
                  >
                    {note.shared
                      ? 'Tornar privada'
                      : 'Permitir uso pela OpenAI'}
                  </button>
                )}
              </div>
            ))}
            {history.total > 5 && (
              <Pagination
                label="Páginas de notas"
                fixedSize
                page={page}
                total={history.total}
                limit={5}
                busy={busy}
                onPage={changePage}
              />
            )}
          </>
        )}
      </dialog>
    </Card>
  );
}
