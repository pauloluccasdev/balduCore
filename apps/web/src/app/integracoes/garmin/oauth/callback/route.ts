import { NextRequest } from 'next/server';
import { API_ORIGIN } from '../../../../../lib/server-auth';

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const headers = new Headers({
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
    'Content-Type': 'text/plain; charset=utf-8',
  });
  function finish(status: string) {
    headers.set(
      'Location',
      '/integracoes/garmin/oauth/resultado?status=' + status,
    );
    return new Response(null, { status: 303, headers });
  }
  if (!params.size)
    return new Response('BalduCore · Retorno da Garmin disponível.', {
      headers,
    });
  const code = params.get('code'),
    state = params.get('state');
  if (!code || !state || params.has('error')) return finish('denied');
  const browser =
    request.cookies.get('__Host-balducore_garmin_business') ??
    request.cookies.get('balducore_garmin_business');
  if (!browser) return finish('expired');
  try {
    const result = await fetch(API_ORIGIN + '/public/garmin-business/finish', {
      method: 'POST',
      redirect: 'error',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        Origin: process.env.APP_ORIGIN ?? request.nextUrl.origin,
        Cookie: browser.name + '=' + encodeURIComponent(browser.value),
      },
      body: JSON.stringify({ code, state }),
      signal: AbortSignal.timeout(30000),
    });
    if (result.ok) {
      const expired = result.headers.get('set-cookie');
      if (expired) headers.set('Set-Cookie', expired);
      return finish('connected');
    }
    if (result.status === 403) return finish('expired');
    if (
      result.status === 409 &&
      (await result.json()).message ===
        'Compartilhamento de atividades não autorizado.'
    )
      return finish('permission');
    return finish('failed');
  } catch {
    return finish('failed');
  }
}
