'use client';
import { useState, type FormEvent } from 'react';
export function LocalLogin({ setupAvailable }: { setupAvailable: boolean }) {
  const [setup, setSetup] = useState(setupAvailable);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setError('');
    setNotice('');
    const body = {
      email: data.get('email'),
      password: data.get('password'),
      ...(setup ? { name: data.get('name') } : {}),
    };
    try {
      const response = await fetch(
        `/api/auth/local/${setup ? 'setup' : 'login'}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        },
      );
      if (!response.ok) {
        if (response.status === 429)
          throw new Error('Muitas tentativas. Aguarde um minuto.');
        if (setup && response.status === 409) {
          setSetup(false);
          throw new Error(
            'A configuração inicial já foi concluída. Entre com sua conta.',
          );
        }
        throw new Error(
          setup
            ? 'Não foi possível criar a conta. Confira os dados e tente novamente.'
            : 'Não foi possível entrar. Confira seu e-mail e senha.',
        );
      }
      if (setup) {
        setSetup(false);
        form.reset();
        setNotice(
          'Conta criada. Entre com o e-mail e a senha que você definiu.',
        );
      } else window.location.assign('/');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível acessar. Tente novamente.',
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="athlete-form local-login-form" onSubmit={submit}>
      {setup && (
        <p className="small muted">
          Crie a primeira conta de treinador deste ambiente local.
        </p>
      )}
      {setup && (
        <label>
          Nome
          <input
            name="name"
            autoComplete="name"
            minLength={2}
            maxLength={100}
            required
            disabled={busy}
          />
        </label>
      )}
      <label>
        E-mail
        <input
          name="email"
          type="email"
          autoComplete="username"
          maxLength={254}
          required
          disabled={busy}
        />
      </label>
      <label>
        Senha
        <input
          name="password"
          type="password"
          autoComplete={setup ? 'new-password' : 'current-password'}
          minLength={15}
          maxLength={128}
          required
          disabled={busy}
          aria-describedby={setup ? 'password-hint' : undefined}
        />
      </label>
      {setup && (
        <p id="password-hint" className="small muted">
          Use de 15 a 128 caracteres. Você pode usar uma frase como senha.
        </p>
      )}
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      <button className="button primary-button" disabled={busy} type="submit">
        {busy ? 'Aguarde…' : setup ? 'Criar minha conta' : 'Entrar'}
      </button>
    </form>
  );
}
