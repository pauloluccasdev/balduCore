import { API_ORIGIN } from '../../lib/server-auth';
import { LocalLogin } from '../../components/local-login';
import { DemoLogin } from '../../components/demo-login';
import { ThemeToggle } from '../../components/theme-toggle';
export const dynamic = 'force-dynamic';
export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  let configured = false;
  let mode: 'google' | 'demo' | 'local' = 'local';
  let setupAvailable = false;
  try {
    const response = await fetch(`${API_ORIGIN}/auth/status`, {
      cache: 'no-store',
    });
    if (response.ok) {
      const status = await response.json();
      configured = Boolean(status.configured);
      mode =
        status.mode === 'local'
          ? 'local'
          : status.mode === 'demo'
            ? 'demo'
            : 'google';
      setupAvailable = status.setupAvailable === true;
    }
  } catch {
    /* Falha fechada: não prometer login disponível. */
  }
  const { error } = await searchParams;
  return (
    <main className="login-page">
      <div className="login-card card">
        <div className="login-brand">
          Baldu<span>Training</span>
        </div>
        <p className="muted">Gestão e inteligência esportiva</p>
        <h1>
          {mode === 'local' && setupAvailable
            ? 'Crie sua conta.'
            : mode === 'local'
              ? 'Entre na sua conta.'
              : 'Seu acompanhamento começa aqui.'}
        </h1>
        <p>
          {mode === 'demo'
            ? 'Acesso demonstrativo com contas fictícias. Nenhuma autenticação Google é necessária.'
            : 'Acesso exclusivo para treinadores.'}
        </p>
        {error && (
          <p role="alert" className="form-error">
            Não foi possível entrar. Verifique a conta autorizada e tente
            novamente.
          </p>
        )}
        {mode === 'local' && configured ? (
          <LocalLogin setupAvailable={setupAvailable} />
        ) : mode === 'demo' && configured ? (
          <DemoLogin />
        ) : configured ? (
          <a className="button primary-button" href="/api/auth/google">
            Entrar com Google
          </a>
        ) : (
          <p role="status" className="empty-state">
            O acesso está temporariamente indisponível. Entre em contato com o
            responsável pela plataforma.
          </p>
        )}
        <p className="small muted">
          O aluno participa somente pela página de convite. Não é necessário
          criar uma conta de treinador.
        </p>
        <ThemeToggle />
      </div>
    </main>
  );
}
