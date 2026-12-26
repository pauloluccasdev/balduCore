import { requireCoach } from '../../lib/server-auth';
import { Sidebar } from '../../components/sidebar';
import { SessionBar } from '../../components/session-bar';
export const dynamic = 'force-dynamic';
export default async function CoachLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { coach, mode } = await requireCoach();
  return (
    <>
      <Sidebar />
      <SessionBar name={coach.name} />
      {mode === 'demo' && (
        <div className="demo-session-banner" role="note">
          <span>
            Demonstração · Conta fictícia e dados de teste. Garmin simulado.
          </span>
        </div>
      )}
      {children}
    </>
  );
}
