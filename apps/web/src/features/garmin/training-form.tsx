'use client';
import { useState } from 'react';
import { Card } from '../../components/ui';
import { notifySuccess, notifyError } from '../../components/toast';
import { mutate } from '../../lib/client-api';

export function TrainingForm({ athleteId }: { athleteId: string }) {
  const [steps, setSteps] = useState([{ intensity: 'ACTIVE', minutes: 30 }]);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [requestId, setRequestId] = useState('');
  return (
    <Card title="Agendar treino na Garmin">
      <form
        onChange={() => {
          setRequestId('');
          setSent(false);
        }}
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy || sent) return;
          const fields = new FormData(e.currentTarget);
          const id = requestId || crypto.randomUUID();
          setBusy(true);
          setRequestId(id);
          try {
            await mutate(
              '/athletes/' + athleteId + '/garmin/training',
              'POST',
              {
                id,
                name: fields.get('name'),
                date: fields.get('date'),
                sport: fields.get('sport'),
                steps,
              },
            );
            setSent(true);
            notifySuccess('Treino agendado na Garmin.');
          } catch (err) {
            notifyError(
              err instanceof Error ? err.message : 'Falha ao agendar treino.',
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        <fieldset disabled={busy}>
          <label>
            Nome do treino
            <input required name="name" maxLength={100} />
          </label>
          <label>
            Data do treino
            <input required type="date" name="date" />
          </label>
          <label>
            Modalidade
            <select name="sport">
              <option value="RUNNING">Corrida</option>
              <option value="CYCLING">Ciclismo</option>
            </select>
          </label>
          {steps.map((step, i) => (
            <div key={i}>
              <label>
                Etapa {i + 1}
                <select
                  value={step.intensity}
                  onChange={(e) =>
                    setSteps(
                      steps.map((s, j) =>
                        j === i ? { ...s, intensity: e.target.value } : s,
                      ),
                    )
                  }
                >
                  <option value="WARMUP">Aquecimento</option>
                  <option value="ACTIVE">Parte principal</option>
                  <option value="RECOVERY">Recuperação</option>
                  <option value="COOLDOWN">Volta à calma</option>
                </select>
              </label>
              <label>
                Duração em minutos
                <input
                  type="number"
                  required
                  min={1}
                  max={600}
                  value={step.minutes || ''}
                  onChange={(e) =>
                    setSteps(
                      steps.map((s, j) =>
                        j === i ? { ...s, minutes: Number(e.target.value) } : s,
                      ),
                    )
                  }
                />
              </label>
            </div>
          ))}
          <button
            type="button"
            disabled={steps.length >= 100}
            onClick={() => {
              setSent(false);
              setRequestId('');
              setSteps([...steps, { intensity: 'ACTIVE', minutes: 5 }]);
            }}
          >
            Adicionar etapa
          </button>
          {steps.length > 1 && (
            <button
              type="button"
              onClick={() => {
                setSent(false);
                setRequestId('');
                setSteps(steps.slice(0, -1));
              }}
            >
              Remover última etapa
            </button>
          )}
          <button className="button primary" disabled={sent || busy}>
            {busy
              ? 'Enviando…'
              : sent
                ? 'Treino agendado'
                : 'Confirmar e enviar à Garmin'}
          </button>
        </fieldset>
      </form>
    </Card>
  );
}
