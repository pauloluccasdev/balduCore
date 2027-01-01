import {
  PersonalConnection,
  type PersonalStatus,
} from '../../../features/garmin/personal-connection';
import Link from 'next/link';
import { requireCoach, serverApi } from '../../../lib/server-auth';
import { Badge, Card } from '../../../components/ui';
import {
  connectionLabel,
  type GarminStatus,
} from '../../../features/garmin/types';
export default async function Settings() {
  const session = await requireCoach();
  const response = await serverApi('/garmin');
  if (!response.ok)
    throw new Error('Não foi possível consultar as configurações.');
  const data: {
    mode: 'disabled' | 'mock' | 'personal';
    businessAvailable: boolean;
    workerOnline: boolean;
    connections: {
      athleteId: string;
      athleteName: string;
      isSynthetic: boolean;
      status: GarminStatus;
      revocationStatus: string;
    }[];
  } = await response.json();
  const personalResponse =
    session.mode === 'local' ? await serverApi('/garmin/personal') : null;
  const personal: PersonalStatus | null = personalResponse?.ok
    ? await personalResponse.json()
    : null;
  return (
    <main className="main-content" id="dashboard" tabIndex={-1}>
      <header className="page-header">
        <div>
          <p className="eyebrow">CONTA E INTEGRAÇÕES</p>
          <h1>Configurações</h1>
          <p className="subtitle">
            Acompanhe autorizações e sincronização dos seus alunos.
          </p>
        </div>
      </header>
      <div className="profile-stack">
        <Card title="Sua conta">
          <p>{session.coach.name}</p>
          <p className="muted small">{session.coach.email}</p>
          <p className="small muted">
            {session.mode === 'demo'
              ? 'Conta fictícia local, sem login Google real.'
              : session.mode === 'local'
                ? 'Acesso por e-mail e senha.'
                : 'Autenticação gerenciada pelo Google.'}
          </p>
        </Card>
        {personal?.active && <PersonalConnection initial={personal} />}
        <Card title="Garmin Connect">
          <div className="status-description">
            <Badge tone={data.businessAvailable ? 'success' : 'neutral'}>
              {data.businessAvailable
                ? 'Integração configurada'
                : 'Configuração pendente'}
            </Badge>
            <p className="small muted">
              {data.businessAvailable
                ? 'Cada aluno autoriza o compartilhamento pelo convite de acompanhamento.'
                : 'Configure as credenciais da Garmin no servidor para habilitar a autorização dos alunos.'}
            </p>
          </div>
          {data.businessAvailable && !data.workerOnline && (
            <p role="status">
              O processamento está offline. As entregas recebidas aguardam na
              fila.
            </p>
          )}
          {!data.connections.length ? (
            <p className="muted">Nenhuma conta vinculada.</p>
          ) : (
            <ul className="invitation-list">
              {data.connections.map((connection) => (
                <li key={connection.athleteId}>
                  <Link href={`/alunos/${connection.athleteId}`}>
                    {connection.athleteName}
                  </Link>
                  <p className="small">
                    {connectionLabel(connection.status, connection.isSynthetic)}
                    {connection.revocationStatus === 'pending'
                      ? ' · Revogação pendente, coleta bloqueada'
                      : ''}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </main>
  );
}
