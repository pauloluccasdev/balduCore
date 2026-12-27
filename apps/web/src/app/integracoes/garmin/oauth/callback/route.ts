import { NextRequest } from 'next/server';
import { API_ORIGIN } from '../../../../../lib/server-auth';

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const headers = new Headers({
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
    'Content-Type': 'text/plain; charset=utf-8',
  });
  if (!params.size)
    return new Response('BalduCore · Retorno da Garmin disponível.', {
      headers,
    });
  const code = params.get('code'),
    state = params.get('state');
  if (!code || !state || params.has('error'))
    return new Response(
      'Autorização não concluída. Abra novamente o convite para conectar a Garmin.',
      { status: 400, headers },
    );
  const browser =
    request.cookies.get('__Host-balducore_garmin_business') ??
    request.cookies.get('balducore_garmin_business');
  if (!browser)
    return new Response('Sessão expirada. Reabra o convite neste navegador.', {
      status: 403,
      headers,
    });
  try {
    const result = await fetch(API_ORIGIN + '/public/garmin-business/finish', {
      method: 'POST',
      redirect: 'error',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        Origin: request.nextUrl.origin,
        Cookie: browser.name + '=' + encodeURIComponent(browser.value),
      },
      body: JSON.stringify({ code, state }),
      signal: AbortSignal.timeout(30000),
    });
    if (result.ok) {
      const expired = result.headers.get('set-cookie');
      if (expired) headers.set('Set-Cookie', expired);
      return new Response(
        'Garmin conectada ao BalduCore. Você já pode fechar esta página.',
        { headers },
      );
    }
    return new Response(
      'Não foi possível confirmar a conexão. Reabra o convite e tente novamente.',
      { status: result.status, headers },
    );
  } catch {
    return new Response('Serviço temporariamente indisponível.', {
      status: 503,
      headers,
    });
  }
}
