'use client';
import { useEffect, useRef, useState } from 'react';
import { ImagePlus } from 'lucide-react';
import { notifyError } from '../../components/toast';
import { runStepLabel, workoutImageDraft } from './workout-image-draft';

export function WorkoutImageImport({
  sport,
  onApply,
  onPending,
}: {
  sport: string;
  onApply: (draft: ReturnType<typeof workoutImageDraft>) => void;
  onPending: (value: boolean) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  const [text, setText] = useState<string | null>(null);
  const [preview, setPreview] = useState('');
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  const [source, setSource] = useState('');
  const draft = workoutImageDraft(text ?? '', sport, source);
  async function read(file?: File) {
    if (!file) return;
    if (
      !['image/png', 'image/jpeg', 'image/webp'].includes(file.type) ||
      file.size > 10 * 1024 * 1024
    ) {
      notifyError('Escolha uma imagem PNG, JPG ou WebP de até 10 MB.');
      return;
    }
    setPreview(URL.createObjectURL(file));
    setSource('');
    setReading(true);
    onPending(true);
    setText(null);
    let worker;
    try {
      const { createWorker, PSM } = await import('tesseract.js');
      worker = await createWorker('por');
      const image = await createImageBitmap(file);
      const scale = Math.min(4, 3000 / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const context = canvas.getContext('2d')!;
      context.fillStyle = 'white';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.imageSmoothingQuality = 'high';
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      image.close();
      if (sport === 'LAP_SWIMMING')
        await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK });
      if (sport === 'RUNNING')
        await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
      const result = await worker.recognize(canvas);
      setText(result.data.text.trim());
    } catch {
      onPending(false);
      notifyError(
        'Não foi possível ler a imagem. Confira a conexão ou escolha outra foto.',
      );
    } finally {
      setReading(false);

      if (worker) await worker.terminate();
    }
  }
  return (
    <div className="workout-image-import">
      <input
        type="file"
        hidden
        ref={input}
        accept="image/png,image/jpeg,image/webp"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          void read(file);
        }}
      />
      <div className="workout-import-bar">
        <span className="workout-import-symbol" aria-hidden="true">
          <ImagePlus size={22} />
        </span>
        <div className="workout-import-copy">
          <h3>Importar imagem do treino</h3>
          <p className="form-hint" id="workout-import-hint">
            {!sport
              ? 'Selecione a modalidade para escolher uma imagem.'
              : sport === 'LAP_SWIMMING'
                ? 'Exemplo de série: 4 × 50 m · 200 m de volume · 20 s de descanso.'
                : sport === 'RUNNING'
                  ? 'Inclua as etapas com duração ou distância e faixa de ritmo.'
                  : 'Use uma etapa por linha, com a duração em minutos.'}
          </p>
        </div>
        <button
          className="button"
          type="button"
          disabled={reading || !sport}
          aria-describedby="workout-import-hint"
          onClick={() => input.current?.click()}
        >
          {reading ? 'Lendo imagem…' : 'Escolher imagem'}
        </button>
      </div>
      {text !== null && (
        <section className="workout-import-review">
          <details>
            <summary>Conferir imagem original</summary>
            <img
              className="workout-source-preview"
              src={preview}
              alt="Treino original enviado para conferência"
            />
          </details>
          {draft.choices.length > 1 && (
            <fieldset>
              <legend>Qual prescrição usar?</legend>
              {draft.choices.map((c) => (
                <label key={c.id} style={{ display: 'block' }}>
                  <input
                    type="radio"
                    name="workout-source"
                    checked={source === c.id}
                    onChange={() => setSource(c.id)}
                  />{' '}
                  {c.title} ·{' '}
                  {c.series.reduce((n, r) => n + r.reps * r.meters, 0)} m
                </label>
              ))}
            </fieldset>
          )}
          {draft.notice && <p>{draft.notice}</p>}
          {(draft.series.length > 0 ||
            draft.steps.length > 0 ||
            draft.runSteps.length > 0) && (
            <div>
              <h3>Prévia do treino</h3>
              <ol className="workout-draft-preview">
                {draft.runSteps.length
                  ? draft.runSteps.map((s, i) => (
                      <li key={i}>{runStepLabel(s)}</li>
                    ))
                  : draft.table
                    ? draft.series.map((s, i) => (
                        <li key={i}>
                          {s.label && s.label + ' · '}
                          {s.reps} × {s.meters} m
                          {s.rest || !draft.notice
                            ? ' · ' + s.rest + ' s de descanso'
                            : ''}
                        </li>
                      ))
                    : draft.steps.map((s, i) => (
                        <li key={i}>
                          {
                            {
                              ACTIVE: 'Parte principal',
                              WARMUP: 'Aquecimento',
                              RECOVERY: 'Recuperação',
                              COOLDOWN: 'Volta à calma',
                            }[s.intensity]
                          }{' '}
                          · {s.minutes} min
                        </li>
                      ))}
              </ol>
            </div>
          )}

          <label className="form-field">
            Texto reconhecido
            <textarea
              rows={5}
              value={text}
              placeholder="Nenhum texto reconhecido. Escolha outra foto ou digite as etapas."
              onChange={(e) => {
                setSource('');
                setText(e.target.value);
              }}
            />
          </label>
          <p role="status">
            {draft.runSteps.length
              ? draft.runSteps.length +
                ' etapas por distância e ritmo identificadas.'
              : draft.table
                ? draft.series.length + ' séries identificadas.'
                : draft.steps.length + ' etapas por tempo identificadas.'}
            {draft.issues.length > 0 &&
              ' Revise as linhas indicadas antes de aplicar o rascunho.'}
          </p>
          {draft.issues.length > 0 && (
            <ul className="workout-import-issues">
              {draft.issues.map((issue, i) => (
                <li key={i}>{issue}</li>
              ))}
            </ul>
          )}
          <div className="garmin-step-actions">
            <button
              type="button"
              className="button"
              disabled={
                Boolean(draft.issues.length) ||
                (!draft.steps.length &&
                  !draft.series.length &&
                  !draft.runSteps.length)
              }
              onClick={() => {
                onApply(draft);
                setText(null);
                setPreview('');
                onPending(false);
              }}
            >
              Substituir etapas pelo rascunho
            </button>
            <button
              type="button"
              className="button"
              onClick={() => {
                setText(null);
                setPreview('');
                onPending(false);
              }}
            >
              Descartar leitura
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
