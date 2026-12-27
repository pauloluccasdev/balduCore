export function GET() {
  return new Response(
    'BalduCore · Retorno da Garmin disponível para testes. A vinculação de contas ainda está em preparação.',
    {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
      },
    },
  );
}
