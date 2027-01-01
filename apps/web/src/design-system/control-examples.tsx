'use client';
import { useState } from 'react';
import { Accordion, Stepper, Switch } from './primitives';
export function ControlExamples() {
  const [active, setActive] = useState(true);
  const [sessions, setSessions] = useState(3);
  return (
    <div className="glass-workspace">
      <Switch label="Mostrar progresso" checked={active} onChange={setActive} />
      <Stepper
        label="Sessões revisadas"
        min={0}
        max={7}
        value={sessions}
        onChange={setSessions}
      />
      {active && (
        <label>
          Revisadas na semana · {sessions} de 7
          <progress value={sessions} max={7} />
        </label>
      )}
      <Accordion title="Resumo da semana">
        <p>{7 - sessions} sessões de exemplo aguardam revisão.</p>
      </Accordion>
    </div>
  );
}
