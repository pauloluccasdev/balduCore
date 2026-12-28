import Image from 'next/image';

const messages = {
  connected: [
    'Garmin conectada',
    'As novas atividades compartilhadas poderão aparecer no BalduCore após a sincronização do dispositivo com a Garmin. Você pode fechar esta página.',
  ],
  denied: [
    'Autorização não concluída',
    'Para conectar sua conta em outro momento, abra o convite recebido por e-mail.',
  ],
  expired: [
    'Sessão de conexão expirada',
    'Abra o convite no mesmo navegador e selecione Conectar Garmin para iniciar uma nova autorização.',
  ],
  permission: [
    'Compartilhamento de atividades necessário',
    'Reabra o convite e autorize o compartilhamento de atividades na Garmin para continuar.',
  ],
  failed: [
    'Não foi possível conectar a Garmin',
    'Seu vínculo com o treinador continua ativo. Reabra o convite recebido por e-mail e selecione Conectar Garmin para tentar novamente.',
  ],
};

export default async function GarminResult({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { status } = await searchParams;
  const [title, description] =
    messages[
      Object.hasOwn(messages, status ?? '')
        ? (status as keyof typeof messages)
        : 'failed'
    ];
  return (
    <main className="email-invite-page">
      <section className="email-invite-card">
        <div className="email-invite-brand">
          <Image src="/marca/balducore.png" width={40} height={40} alt="" />
          BalduCore
        </div>
        <h1>{title}</h1>
        <p>{description}</p>
      </section>
    </main>
  );
}
