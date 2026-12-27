import Image from 'next/image';
import { API_ORIGIN } from '../../lib/server-auth';
import { LocalLogin } from '../../components/local-login';
import { DemoLogin } from '../../components/demo-login';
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
      <div className="login-layout">
        <div className="login-card card">
          <div className="login-logo">
            <Image
              className="brand-mark"
              src="/marca/balducore.png"
              width={30}
              height={30}
              alt=""
              unoptimized
            />
            <strong>BalduCore</strong>
          </div>
          <h1>{setupAvailable ? 'Criar conta' : 'Entrar'}</h1>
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
        </div>
        <aside className="login-right">
          <div className="hero-shine" />
          <div className="hero-diagonal one" />
          <div className="hero-diagonal two" />
          <div className="hero-emblem" aria-hidden="true">
            B
          </div>
          <div className="hero-top">
            <div className="hero-label">
              <span className="dot" />
              BalduCore
            </div>
            <span className="hero-version">MVP v0.1</span>
          </div>
          <div className="hero-content">
            <h2>
              O copiloto operacional do{' '}
              <span className="accent">treinador moderno</span>.
            </h2>
            <p>
              Acompanhe seus atletas, investigue os treinos e consulte os
              resultados da assessoria.
            </p>
            <div className="hero-card">
              <h3>O que você ganha</h3>
              {[
                'Histórico de atividades',
                'Análise por atleta',
                'Observações do treinador',
              ].map((label) => (
                <div className="hero-feat" key={label}>
                  <span className="ico">✓</span>
                  <strong>{label}</strong>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}
