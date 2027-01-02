'use client';
import { Sparkles } from 'lucide-react';
import { TrainingCycles, type WeekTarget } from './training-cycles';
import { AIWeek } from './ai-week';
import { useConfirmation } from '../../components/confirmation';
import { WorkoutLibrary, type Model } from './workout-library';
import type { Entry } from './workout-preview';
import { TrainingWeek, agendaToday } from './training-week';
import { useRef, useState } from 'react';
import { WorkoutEditor } from './workout-editor';
import { TrainingGroups } from './training-groups';
import { AthleteSelector } from '../assistant/athlete-selector';
export function TrainingForm({
  initialTab,
  athleteId,
  athleteName,
  athletes,
  selectedId,
  children,
}: {
  initialTab: 'ai' | 'cycles' | 'calendar';
  children: React.ReactNode;
  athletes: { id: string; name: string }[];
  selectedId?: string;
  athleteId?: string;
  athleteName: string;
}) {
  const confirm = useConfirmation();
  const [tab, setTab] = useState<
    'calendar' | 'library' | 'groups' | 'ai' | 'cycles'
  >(initialTab);
  const [aiLocked, setAILocked] = useState(false);
  const [target, setTarget] = useState<WeekTarget>();
  const [cycleLocked, setCycleLocked] = useState(false);
  const [aiKey, setAIKey] = useState(0);
  const library = tab === 'library';
  const [groupLocked, setGroupLocked] = useState(false);
  const [editing, setEditing] = useState<{ model?: Model } | null>(null);
  const [anchor, setAnchor] = useState(agendaToday);
  const [revision, setRevision] = useState(0);
  const [copyVersion, setCopyVersion] = useState(0);
  const [draft, setDraft] = useState<{
    date: string;
    copy?: Entry | Model;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [importPending, setImportPending] = useState(false);
  const editorState = { busy, setBusy, importPending, setImportPending };
  const hasWeek = useRef(false);
  const editorRef = useRef<HTMLDivElement>(null);
  const [requestId, setRequestId] = useState('');
  async function openDraft(date: string, copy?: Entry | Model) {
    if (
      copy &&
      draft &&
      !(await confirm({
        title: 'Substituir rascunho?',
        description:
          'A cópia do treino vai substituir o rascunho atual. As alterações não salvas serão perdidas.',
        action: 'Substituir',
      }))
    )
      return;
    setTab('calendar');
    if (copy) setCopyVersion((v) => v + 1);
    if (copy || date !== draft?.date) setRequestId('');
    setDraft(copy ? { date, copy } : { ...draft, date });
    requestAnimationFrame(() => {
      editorRef.current?.scrollIntoView({ block: 'start' });
      editorRef.current
        ?.querySelector<HTMLInputElement>('input[name="name"]')
        ?.focus({ preventScroll: true });
    });
  }
  function closeDraft() {
    setDraft(null);
    setRequestId('');
    document
      .querySelector<HTMLButtonElement>('.agenda-period [aria-pressed="true"]')
      ?.focus();
  }
  return (
    <>
      <nav className="planning-tabs" aria-label="Planejamento">
        <button
          type="button"
          aria-pressed={tab === 'calendar'}
          disabled={cycleLocked || aiLocked || !!editing || groupLocked}
          onClick={() => setTab('calendar')}
        >
          Calendário
        </button>
        <button
          type="button"
          aria-pressed={tab === 'cycles'}
          disabled={
            aiLocked || busy || importPending || !!editing || groupLocked
          }
          onClick={() => setTab('cycles')}
        >
          Ciclos
        </button>
        <button
          type="button"
          aria-pressed={library}
          disabled={
            cycleLocked || aiLocked || busy || importPending || groupLocked
          }
          onClick={() => setTab('library')}
        >
          Biblioteca
        </button>
        <button
          type="button"
          aria-pressed={tab === 'groups'}
          disabled={
            cycleLocked || aiLocked || busy || importPending || !!editing
          }
          onClick={() => setTab('groups')}
        >
          Grupos
        </button>
        <button
          type="button"
          aria-pressed={tab === 'ai'}
          disabled={
            cycleLocked || busy || importPending || !!editing || groupLocked
          }
          onClick={() => setTab('ai')}
        >
          <Sparkles size={16} aria-hidden /> Planejar com IA
        </button>
      </nav>
      {tab === 'groups' && (
        <TrainingGroups
          athletes={athletes}
          onLock={setGroupLocked}
          onSent={() => setRevision((v) => v + 1)}
        />
      )}
      {!editing &&
        !cycleLocked &&
        !aiLocked &&
        tab !== 'groups' &&
        !!athletes.length && (
          <div className="athlete-filters assistant-query">
            <AthleteSelector
              athletes={athletes}
              context={{
                aluno: selectedId ?? '',
                ...(tab === 'ai'
                  ? { aba: 'ia' }
                  : tab === 'cycles'
                    ? { aba: 'ciclos' }
                    : {}),
              }}
              path="/planejamento"
            />
          </div>
        )}
      {tab === 'cycles' &&
        (selectedId ? (
          <TrainingCycles
            id={selectedId}
            name={athleteName}
            onLock={setCycleLocked}
            onPlan={async (week) => {
              if (
                hasWeek.current &&
                !(await confirm({
                  title: 'Substituir semana em edição?',
                  description:
                    'Os rascunhos da aba Planejar com IA serão descartados. Os treinos enviados continuam na Garmin.',
                  action: 'Substituir',
                }))
              )
                return;
              hasWeek.current = false;
              setTarget(week);
              setAIKey((v) => v + 1);
              setTab('ai');
            }}
          />
        ) : (
          <p className="muted">Selecione um aluno para consultar os ciclos.</p>
        ))}
      <div hidden={tab !== 'ai'}>
        {selectedId ? (
          <AIWeek
            key={aiKey}
            target={target}
            onWeek={(value) => {
              hasWeek.current = value;
            }}
            id={selectedId}
            name={athleteName}
            garmin={!!athleteId}
            onLock={setAILocked}
            onSent={(day) => {
              setAnchor(day);
              setRevision((v) => v + 1);
            }}
          />
        ) : (
          <p className="muted">Selecione um aluno para preparar a semana.</p>
        )}
      </div>
      <div hidden={tab !== 'calendar'}>
        {athleteId ? (
          <TrainingWeek
            athleteName={athleteName}
            athleteId={athleteId}
            anchor={anchor}
            onNavigate={setAnchor}
            revision={revision}
            locked={busy || importPending}
            draftDate={draft?.date}
            onCreate={openDraft}
          />
        ) : (
          children
        )}
      </div>
      {library && !editing && (
        <WorkoutLibrary
          locked={busy || importPending}
          onEdit={(model) => setEditing({ model })}
          onUse={
            athleteId
              ? (model) => openDraft(draft?.date ?? '', model)
              : undefined
          }
        />
      )}
      {editing && (
        <WorkoutEditor
          {...editorState}
          templateMode
          copy={editing.model}
          date=""
          setDate={() => {}}
          requestId=""
          setRequestId={() => {}}
          onScheduled={() => setEditing(null)}
          onCancel={async () => {
            if (
              await confirm({
                title: 'Descartar alterações?',
                description: 'As alterações feitas no modelo serão perdidas.',
                action: 'Descartar',
              })
            )
              setEditing(null);
          }}
        />
      )}
      {draft && (
        <div
          hidden={tab !== 'calendar'}
          ref={editorRef}
          className="agenda-editor"
        >
          <WorkoutEditor
            key={copyVersion}
            {...editorState}
            athleteId={athleteId}
            copy={draft.copy}
            date={draft.date}
            setDate={(date) => setDraft({ ...draft, date })}
            requestId={requestId}
            setRequestId={setRequestId}
            onCancel={async () => {
              if (
                await confirm({
                  title: 'Descartar rascunho?',
                  description:
                    'Você perderá as alterações feitas neste treino. A agenda da Garmin permanecerá como está.',
                  action: 'Descartar rascunho',
                })
              )
                closeDraft();
            }}
            onScheduled={(day) => {
              setAnchor(day);
              setRevision((v) => v + 1);
              closeDraft();
            }}
          />
        </div>
      )}
    </>
  );
}
