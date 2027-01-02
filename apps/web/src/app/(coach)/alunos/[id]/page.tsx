import { AssistantButton } from '../../../../features/assistant/global-assistant';
import { AthleteHistory } from '../../../../features/assistant/athlete-history';
import { WellnessHistory } from '../../../../features/garmin/wellness-history';
import { TrainingForm } from '../../../../features/garmin/training-form';
import { SendEmailInvite } from '../../../../features/invitations/send-email-invite';
import { AthleteComparison } from '../../../../features/activities/athlete-comparison';
import { Pagination } from '../../../../components/pagination';
import { Activity as ActivityIcon, Pencil } from 'lucide-react';
import {
  type Activity,
  sports,
  formatNumber,
} from '../../../../features/activities/types';
import { CardActions } from '../../../../components/card-actions';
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
import { notFound } from 'next/navigation';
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
  const sections = {
    atividades: 'Atividades',
    ...(athlete.relationship?.status === 'active'
      ? { pesquisas: 'Histórico IA' }
      : {}),
    ...(canImportFit ? { importacoes: 'Importações' } : {}),
    comparacao: 'Comparar sessões',
    ...(garmin.wellnessAvailable ? { saude: 'Sono e passos' } : {}),
    ...(garmin.trainingAvailable ? { prescricao: 'Prescrever treino' } : {}),
    conexao: 'Conexão Garmin',
    diario: 'Notas',
    cadastro: 'Cadastro',
  } as const;
  const {
    secao: requested,
    limit: rawLimit,
    page: rawPage,
  } = await searchParams;
  const page = Math.min(10000, Math.max(1, Number(rawPage) || 1));
  const pageSize = [5, 10, 20, 50, 100].includes(Number(rawLimit))
    ? Number(rawLimit)
    : 5;
  const section =
    requested && Object.hasOwn(sections, requested) ? requested : 'atividades';
  const activityResponse =
    section === 'atividades'
      ? await serverApi(
          `/activities?athleteId=${encodeURIComponent(id)}&page=${Math.floor(page)}&limit=${pageSize}`,
        )
      : null;
  const result: {
    items: Activity[];
    total: number;
    page: number;
    limit: number;
  } | null = activityResponse?.ok ? await activityResponse.json() : null;
  const imports =
    section === 'importacoes'
      ? await serverApi(
          `/athletes/${encodeURIComponent(id)}/fit-imports`,
        ).catch(() => null)
      : null;
  const recent = result?.items ?? null;
  return (
    <main className="main-content athlete-profile" id="dashboard" tabIndex={-1}>
      <header className="athlete-heading athlete-cover">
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
        <div className="athlete-statuses">
          <Badge>
            Vínculo · {statusLabel[athlete.relationship?.status ?? 'pending']}
          </Badge>
          <Badge>
            Garmin · {connectionLabel(garmin.status, garmin.isSynthetic)}
          </Badge>
        </div>
        {athlete.relationship?.status === 'active' && (
          <AssistantButton athleteId={athlete.id}>
            Acompanhar com IA
          </AssistantButton>
        )}
        <Link className="button athlete-edit" href={`?secao=cadastro`}>
          <Pencil size={14} /> Editar cadastro
        </Link>
      </header>
      <nav className="athlete-sections" aria-label="Seções do perfil">
        {Object.entries(sections)
          .filter(([key]) => key !== 'cadastro')
          .map(([key, label]) => (
            <Link
              key={key}
              href={
                key === 'pesquisas'
                  ? `/assistente?aba=conversas&aluno=${athlete.id}`
                  : key === 'comparacao' &&
                      athlete.relationship?.status === 'active'
                    ? `/assistente?aba=comparar&aluno=${athlete.id}`
                    : `/alunos/${athlete.id}?secao=${key}`
              }
              scroll={false}
              aria-current={section === key ? 'page' : undefined}
            >
              {label}
            </Link>
          ))}
      </nav>
      <div className="profile-stack">
        {section === 'pesquisas' && (
          <AthleteHistory athleteId={id} page={Math.floor(page)} />
        )}
        {section === 'prescricao' && garmin.trainingAvailable && (
          <TrainingForm athleteName={athlete.name} athleteId={id} />
        )}
        {section === 'saude' && garmin.wellnessAvailable && (
          <WellnessHistory
            athleteId={id}
            page={Math.floor(page)}
            limit={pageSize}
          />
        )}
        {section === 'comparacao' && (
          <AthleteComparison athleteId={id} filters={await searchParams} />
        )}
        {section === 'atividades' && (
          <Card
            title="Últimas atividades"
            aside={
              <CardActions
                title="Últimas atividades"
                items={[
                  {
                    label: 'Histórico completo',
                    href:
                      athlete.relationship?.status === 'active'
                        ? `/assistente?aba=treinos&aluno=${athlete.id}`
                        : `/atividades?athleteId=${athlete.id}`,
                  },
                  {
                    label: 'Análises do aluno',
                    href:
                      athlete.relationship?.status === 'active'
                        ? `/assistente?aluno=${athlete.id}`
                        : `/analise-esportiva?athleteId=${athlete.id}`,
                  },
                ]}
              />
            }
          >
            {recent === null ? (
              <p role="status">Não foi possível carregar as atividades.</p>
            ) : recent.length ? (
              <ul className="athlete-recent">
                {recent.map((item) => (
                  <li key={item.id}>
                    <Link href={`/atividades/${item.id}`}>
                      <span className="activity-hover-hint" aria-hidden="true">
                        Visualizar atividade
                      </span>
                      <ActivityIcon size={18} />
                      <strong>
                        {item.name &&
                        item.name.localeCompare(
                          sports[item.sport] ?? item.sport,
                          'pt-BR',
                          { sensitivity: 'base' },
                        ) !== 0
                          ? `${item.name} · `
                          : ''}
                        {sports[item.sport] ?? item.sport}
                      </strong>
                      <span>
                        {new Date(item.startedAt).toLocaleDateString('pt-BR', {
                          timeZone: 'America/Sao_Paulo',
                        })}
                      </span>
                      <span>
                        {formatNumber(item.distanceMeters, ' km', 1000)}
                      </span>
                    </Link>
                  </li>
                ))}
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
            {result && result.total > 0 && (
              <Pagination
                label="Paginação das atividades do aluno"
                page={result.page}
                total={result.total}
                limit={result.limit}
                href={(n) => `?secao=atividades&page=${n}&limit=${pageSize}`}
              />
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
              page={Math.floor(page)}
              limit={pageSize}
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
