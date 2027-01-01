'use client';
import { useState } from 'react';
import Link from 'next/link';
import { Sparkles } from 'lucide-react';
import { Select } from '../../components/select';
import { AIReading } from '../assistant/ai-reading';
import { formatNumber, sports } from '../activities/types';
import type { DashboardData } from './types';

export function CoachDesk({ data }: { data: DashboardData }) {
  const [selected, setSelected] = useState('');
  const items = data.activities.items;
  const current = items.find((a) => a.id === selected) ?? items[0];
  if (!current)
    return (
      <section className="card activity-conversation">
        <header className="agent-head">
          <h2>
            <Sparkles size={20} aria-hidden />
            Assistente do treinador
          </h2>
        </header>
        <div className="agent-welcome">
          <h3>Escolha um treino para começar</h3>
          <p>
            Sem atividades nos filtros atuais. Consulte a semana de um aluno ou
            amplie o período.
          </p>
        </div>
        <Link className="button primary-button" href="/assistente">
          Consultar aluno
        </Link>
      </section>
    );
  const dia = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/Sao_Paulo',
  }).format(new Date(current.startedAt));
  const href =
    '/assistente?' +
    new URLSearchParams({ aluno: current.athleteId, dia, treino: current.id });
  return (
    <AIReading
      athleteId={current.athleteId}
      key={current.id + '-' + current.revision}
      href={href}
      activityId={current.id}
      eligible={
        process.env.NODE_ENV === 'development' &&
        current.isSynthetic &&
        ['manual_fit', 'garmin_mock'].includes(current.source)
      }
      activityLabel={
        <Select
          aria-label="Treinos recentes"
          value={current.id}
          onChange={(e) => setSelected(e.target.value)}
        >
          {items.map((a) => (
            <option value={a.id} key={a.id}>
              {a.athleteName} · {sports[a.sport]} ·{' '}
              {new Date(a.startedAt).toLocaleString('pt-BR', {
                timeZone: 'America/Sao_Paulo',
                dateStyle: 'short',
                timeStyle: 'short',
              })}
              {a.distanceMeters !== null
                ? ' · ' + formatNumber(a.distanceMeters, ' km', 1000)
                : ''}
              {a.isSynthetic ? ' · Teste' : ''}
            </option>
          ))}
        </Select>
      }
    />
  );
}
