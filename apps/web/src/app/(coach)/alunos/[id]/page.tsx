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
}: {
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
  return (
    <main className="main-content" id="dashboard" tabIndex={-1}>
      <header className="page-header">
        <div>
          <Link className="muted small" href="/alunos">
            ← Voltar para alunos
          </Link>
          <h1>{athlete.name}</h1>
          <p className="subtitle">{athlete.email}</p>
        </div>
        <Badge>{statusLabel[athlete.relationship?.status ?? 'pending']}</Badge>
      </header>
      <div className="students-layout">
        <div className="profile-stack">
          <Card title="Dados do aluno">
            <AthleteForm key={athlete.version} athlete={athlete} />
          </Card>
          {session.mode === 'demo' && (
            <Card title="Convites e aceites">
              <InvitationPanel
                initialItems={invitations}
                athleteId={athlete.id}
                status={athlete.relationship?.status ?? 'pending'}
              />
            </Card>
          )}
          {personal?.allowed ? (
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
          <Card title="Diários do treinador">
            <AthleteFeedbackHistory athleteId={athlete.id} />
          </Card>
          <Card title="Histórico esportivo">
            <p className="muted small">
              Atividades disponíveis durante o vínculo ativo e com aceites
              válidos.
            </p>
            <Link
              className="button"
              href={`/atividades?athleteId=${athlete.id}`}
            >
              Consultar histórico →
            </Link>
            <Link
              className="button"
              href={`/analise-esportiva?athleteId=${athlete.id}`}
            >
              Análises do aluno →
            </Link>
            {session.mode === 'demo' &&
              athlete.relationship?.status === 'active' && (
                <FitImport athleteId={athlete.id} />
              )}
          </Card>
        </div>
        <Card title="Acompanhamento">
          <dl className="profile-status">
            <dt>Vínculo esportivo</dt>
            <dd>{statusLabel[athlete.relationship?.status ?? 'pending']}</dd>
            <dt>Garmin</dt>
            <dd>{connectionLabel(garmin.status, garmin.isSynthetic)}</dd>
          </dl>
          <p className="muted small">
            {personal?.allowed
              ? 'No piloto local, a conexão é feita neste cadastro, sem envio de e-mail. Vínculo do aluno e conexão Garmin continuam estados separados.'
              : 'Vínculo e autorização Garmin são independentes. O aceite será feito pelo aluno na página pública.'}
          </p>
        </Card>
      </div>
    </main>
  );
}
