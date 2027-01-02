import { SendEmailInvite } from '../../../../features/invitations/send-email-invite';
import { AthleteComparison } from '../../../../features/activities/athlete-comparison';
import { sportIcon } from '../../../../features/assistant/sport-icon';
import {
  Activity as ActivityIcon,
  Pencil,
  Sparkles,
  ChevronRight,
} from 'lucide-react';
import {
  type Activity,
  sports,
  formatNumber,
  duration,
} from '../../../../features/activities/types';

import {
  PersonalConnection,
  type PersonalStatus,
} from '../../../../features/garmin/personal-connection';
import { AthleteFeedbackHistory } from '../../../../features/feedback/athlete-history';
import { FitImport } from '../../../../features/activities/fit-import';
import { GarminPanel } from '../../../../features/garmin/garmin-panel';
import {
  connectionLabel,
  type GarminSnapshot,
} from '../../../../features/garmin/types';
import Link from 'next/link';
import { InvitationPanel } from '../../../../features/invitations/invitation-panel';
import { notFound, redirect } from 'next/navigation';
import { requireCoach, serverApi } from '../../../../lib/server-auth';
import { Card, Badge } from '../../../../components/ui';
import { AthleteForm } from '../../../../features/athletes/athlete-form';
import { statusLabel, type Athlete } from '../../../../features/athletes/types';
export default async function Profile({
  params,
  searchParams,
}: {
  searchParams: Promise<{
    secao?: string;
    sport?: string;
    from?: string;
    to?: string;
    limit?: string;
    page?: string;
  }>;
  params: Promise<{ id: string }>;
}) {
  const session = await requireCoach();
  const { id } = await params;
  const [response, garminResponse, invitationsResponse] = await Promise.all([
    serverApi(`/athletes/${encodeURIComponent(id)}`),
    serverApi(`/athletes/${encodeURIComponent(id)}/garmin`),
    session.mode === 'demo'
      ? serverApi(`/athletes/${encodeURIComponent(id)}/invitations`)
      : Promise.resolve(null),
  ]);
  if (response.status === 404) notFound();
  if (!response.ok) throw new Error('Não foi possível carregar o perfil.');
  const athlete: Athlete = await response.json();
  if (!garminResponse.ok)
    throw new Error('Não foi possível carregar integração.');
  const garmin: GarminSnapshot = await garminResponse.json();
  if (invitationsResponse && !invitationsResponse.ok)
    throw new Error('Não foi possível carregar convites.');
  const invitations = invitationsResponse
    ? (await invitationsResponse.json()).items
    : [];
  const personalResponse =
    session.mode === 'local' ? await serverApi('/garmin/personal') : null;
  const personal: PersonalStatus | null = personalResponse?.ok
    ? await personalResponse.json()
    : null;
  const canImportFit =
    athlete.relationship?.status === 'active' &&
    (session.mode === 'demo' ||
      (session.mode === 'local' && process.env.NODE_ENV === 'development'));
  const active = athlete.relationship?.status === 'active';
  const filters = await searchParams;
  const { secao: requested } = filters;
  const history = active
    ? '/assistente?aba=treinos&aluno=' + athlete.id
    : '/atividades?athleteId=' + athlete.id;
  const legacy = new URLSearchParams();
  for (const key of ['page', 'limit', 'from', 'to', 'sport'] as const) {
    const value = filters[key];
    if (typeof value === 'string' && value) legacy.set(key, value);
  }
  if (requested === 'prescricao') redirect('/planejamento?aluno=' + athlete.id);
  if (requested === 'atividades')
    redirect(history + (legacy.size ? '&' + legacy : ''));
  if (
    active &&
    (requested === 'pesquisas' ||
      requested === 'comparacao' ||
      requested === 'saude')
  ) {
    legacy.set('aluno', athlete.id);
    if (requested === 'saude') legacy.set('historico', 'saude');
    else
      legacy.set('aba', requested === 'pesquisas' ? 'conversas' : 'comparar');
    redirect('/assistente?' + legacy);
  }
  const sections = {
    resumo: 'Resumo',
    ...(canImportFit ? { importacoes: 'Importações' } : {}),
    ...(!active ? { comparacao: 'Comparar sessões' } : {}),
    conexao: 'Conexão Garmin',
    diario: 'Notas',
    cadastro: 'Cadastro',
  };
  const section =
    requested && Object.hasOwn(sections, requested) ? requested : 'resumo';
  const activityResponse =
    section === 'resumo'
      ? await serverApi(
          '/activities?athleteId=' + encodeURIComponent(id) + '&limit=3',
        )
      : null;
  const result: { items: Activity[] } | null = activityResponse?.ok
    ? await activityResponse.json()
    : null;
  const imports =
    section === 'importacoes'
      ? await serverApi(
          `/athletes/${encodeURIComponent(id)}/fit-imports`,
        ).catch(() => null)
      : null;
  const recent = result?.items ?? null;
  return (
    <main className="main-content athlete-profile" id="dashboard" tabIndex={-1}>
      <header className="page-header athlete-cover">
        <div className="profile-name">
          <span aria-hidden="true" className="athlete-monogram">
            {athlete.name
              .trim()
              .split(/\s+/)
              .slice(0, 2)
              .map((word) => word[0])
              .join('')}
          </span>
          <div>
            <h1>{athlete.name}</h1>
            <p className="subtitle">{athlete.email}</p>
          </div>
        </div>
        <div className="athlete-statuses">
          <Badge
            tone={
              active
                ? 'success'
                : athlete.relationship?.status === 'ended'
                  ? 'neutral'
                  : 'warning'
            }
          >
            Vínculo · {statusLabel[athlete.relationship?.status ?? 'pending']}
          </Badge>
          <Badge>
            Garmin · {connectionLabel(garmin.status, garmin.isSynthetic)}
          </Badge>
        </div>
        <div className="athlete-actions">
          {active && (
            <Link
              className="button primary-button"
              href={'/assistente?aluno=' + athlete.id}
            >
              <Sparkles size={16} aria-hidden />
              Acompanhar com IA
            </Link>
          )}
          <Link className="button athlete-edit" href="?secao=cadastro">
            <Pencil size={14} aria-hidden />
            Editar cadastro
          </Link>
        </div>
      </header>
      <nav className="athlete-sections" aria-label="Seções do perfil">
        {Object.entries(sections)
          .filter(([key]) => key !== 'cadastro')
          .map(([key, label]) => (
            <Link
              key={key}
              href={'/alunos/' + athlete.id + '?secao=' + key}
              scroll={false}
              aria-current={section === key ? 'page' : undefined}
            >
              {label}
            </Link>
          ))}
      </nav>
      <div className="profile-stack">
        {section === 'comparacao' && (
          <AthleteComparison athleteId={id} filters={filters} />
        )}
        {section === 'resumo' && (
          <Card
            title="Treinos recentes"
            className="profile-recent"
            aside={<Link href={history}>Ver todos</Link>}
          >
            {recent === null ? (
              <p role="status">Não foi possível carregar as atividades.</p>
            ) : recent.length ? (
              <ul className="athlete-recent">
                {recent.map((item) => {
                  const Icon = sportIcon(item.sport);
                  const sport = sports[item.sport] ?? item.sport;
                  const title = item.name?.trim() || sport;
                  return (
                    <li key={item.id}>
                      <Link href={'/atividades/' + item.id}>
                        <Icon size={19} aria-hidden />
                        <span>
                          <strong>{title}</strong>
                          <small>
                            {title !== sport && sport + ' · '}
                            {new Date(item.startedAt).toLocaleString('pt-BR', {
                              dateStyle: 'short',
                              timeStyle: 'short',
                              timeZone: 'America/Sao_Paulo',
                            })}
                            {item.isSynthetic && ' · Teste'}
                          </small>
                        </span>
                        <span>
                          <strong>
                            {formatNumber(item.distanceMeters, ' km', 1000)}
                          </strong>
                          <small>{duration(item.durationSeconds)}</small>
                        </span>
                        <ChevronRight size={16} aria-hidden />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="athlete-no-activities">
                <ActivityIcon size={24} aria-hidden="true" />
                <h3>
                  {garmin.provider === 'garmin_business' &&
                  garmin.status === 'connected'
                    ? 'Aguardando a primeira atividade'
                    : 'Nenhuma atividade disponível'}
                </h3>
                {garmin.provider === 'garmin_business' &&
                  garmin.status === 'connected' && (
                    <p>
                      O treino aparecerá aqui quando o aluno sincronizar o
                      dispositivo com o Garmin Connect.
                    </p>
                  )}
              </div>
            )}
          </Card>
        )}
        {section === 'importacoes' && canImportFit && (
          <Card title="Importações">
            <FitImport
              demo={session.mode === 'demo'}
              key={athlete.id}
              athleteId={athlete.id}
              initialItems={imports?.ok ? await imports.json() : null}
            />
          </Card>
        )}
        {section === 'conexao' && (
          <>
            {' '}
            {session.emailInvitations &&
              athlete.relationship?.status === 'pending' && (
                <Card title="Convite de acompanhamento">
                  <SendEmailInvite athleteId={id} />
                </Card>
              )}
            {session.mode === 'demo' && (
              <Card title="Convites e aceites">
                <InvitationPanel
                  initialItems={invitations}
                  athleteId={athlete.id}
                  status={athlete.relationship?.status ?? 'pending'}
                />
              </Card>
            )}
            {garmin.provider === 'garmin_business' ||
            (!garmin.provider &&
              (garmin.businessAvailable ||
                (session.mode !== 'demo' && !personal?.allowed))) ? (
              <Card title="Garmin Connect">
                <div className="status-description">
                  <Badge>{connectionLabel(garmin.status, false)}</Badge>
                  <p className="muted">
                    {garmin.status === 'connected'
                      ? garmin.lastSyncedAt
                        ? 'Última atividade sincronizada em ' +
                          new Date(garmin.lastSyncedAt).toLocaleString(
                            'pt-BR',
                            {
                              timeZone: 'America/Sao_Paulo',
                            },
                          )
                        : 'Aguardando a primeira atividade do Garmin Connect.'
                      : garmin.businessAvailable
                        ? 'O aluno conecta a própria conta pelo link do convite.'
                        : 'A integração Garmin ainda precisa ser configurada neste ambiente.'}
                  </p>
                </div>
              </Card>
            ) : personal?.allowed ? (
              <PersonalConnection
                initial={personal}
                athlete={{ id: athlete.id, name: athlete.name }}
              />
            ) : (
              <Card title="Conexão e sincronização">
                <GarminPanel
                  athleteId={athlete.id}
                  relationshipStatus={athlete.relationship?.status ?? 'pending'}
                  initial={garmin}
                />
              </Card>
            )}
          </>
        )}
        {section === 'diario' && (
          <Card title="Notas do treinador">
            <AthleteFeedbackHistory
              athleteId={athlete.id}
              page={Math.max(
                1,
                Math.min(10000, Math.floor(Number(filters.page) || 1)),
              )}
              limit={
                [5, 10, 20, 50, 100].includes(Number(filters.limit))
                  ? Number(filters.limit)
                  : 5
              }
            />
          </Card>
        )}
        {section === 'cadastro' && (
          <Card title="Editar cadastro">
            <AthleteForm key={athlete.version} athlete={athlete} />
          </Card>
        )}
      </div>
    </main>
  );
}
