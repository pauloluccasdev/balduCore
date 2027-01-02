'use client';
import dynamic from 'next/dynamic';
import { useEffect, useId, useRef, useState } from 'react';
import { ChartNoAxesCombined, X } from 'lucide-react';
import type { Workspace } from './types';

const AnalysisWorkspace = dynamic(
  () => import('./workspace').then((module) => module.AnalysisWorkspace),
  { loading: () => <p role="status">Preparando gráficos…</p> },
);

function DialogContent({
  activityId,
  athleteId,
}: {
  activityId: string;
  athleteId: string;
}) {
  const [data, setData] = useState<Workspace>();
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      try {
        const response = await fetch(
          '/api/activities/' + encodeURIComponent(activityId) + '/analysis',
          { cache: 'no-store', signal },
        );
        if (!response.ok) throw new Error();
        const result: Workspace = await response.json();
        if (
          result.activity.id !== activityId ||
          result.activity.athleteId !== athleteId
        )
          throw new Error();
        if (!signal.aborted) setData(result);
      } catch {
        if (!signal.aborted) setError(true);
      }
    }
    void load();
    return () => controller.abort();
  }, [activityId, athleteId, attempt]);
  if (error)
    return (
      <div role="alert">
        <p>Não foi possível carregar a análise deste treino.</p>
        <button
          className="button"
          onClick={() => {
            setError(false);
            setAttempt((n) => n + 1);
          }}
        >
          Tentar novamente
        </button>
      </div>
    );
  if (!data) return <p role="status">Carregando análise…</p>;
  return <AnalysisWorkspace embedded initial={data} />;
}

export function AnalysisDialog({
  activityId,
  athleteId,
  subtitle,
  trigger,
}: {
  activityId: string;
  athleteId: string;
  subtitle: string;
  trigger?: string;
}) {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="button"
        aria-haspopup="dialog"
        onClick={() => {
          dialog.current?.showModal();
          setOpen(true);
        }}
      >
        <ChartNoAxesCombined size={16} aria-hidden />
        {trigger ?? 'Abrir gráficos e evidências'}
      </button>
      <dialog
        ref={dialog}
        className="app-dialog analysis-dialog"
        aria-labelledby={titleId}
        onClose={(e) => {
          if (e.target === e.currentTarget) setOpen(false);
        }}
      >
        <header className="dialog-header">
          <div>
            <h2 id={titleId}>Gráficos e evidências</h2>
            <p>{subtitle}</p>
          </div>
          <button
            className="icon-button"
            aria-label="Fechar gráficos e evidências"
            onClick={() => dialog.current?.close()}
          >
            <X size={20} aria-hidden />
          </button>
        </header>
        {open && (
          <div className="analysis-dialog-body">
            <DialogContent activityId={activityId} athleteId={athleteId} />
          </div>
        )}
      </dialog>
    </>
  );
}
