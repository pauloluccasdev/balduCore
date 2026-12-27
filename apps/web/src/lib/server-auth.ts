import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
export const API_ORIGIN =
  process.env.API_INTERNAL_ORIGIN ?? 'http://127.0.0.1:3001';
const getSessionCookie = cache(async () => {
  const jar = await cookies();
  return jar.get('__Host-balducore_session') ?? jar.get('balducore_session');
});
export const serverApi = async (path: string) => {
  const session = await getSessionCookie();
  return fetch(`${API_ORIGIN}${path}`, {
    headers: session
      ? { cookie: `${session.name}=${encodeURIComponent(session.value)}` }
      : {},
    cache: 'no-store',
  });
};
export const requireCoach = cache(async () => {
  if (!(await getSessionCookie())?.value) redirect('/login');
  const response = await serverApi('/auth/session');
  if (response.status === 401) redirect('/login');
  if (!response.ok) throw new Error('Não foi possível verificar sua sessão.');
  return (await response.json()) as {
    emailInvitations?: boolean;
    mode: 'google' | 'demo' | 'local';
    coach: { id: string; name: string; email: string };
  };
});
