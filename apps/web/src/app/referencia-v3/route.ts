import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { requireCoach } from '../../lib/server-auth';

export async function GET() {
  await requireCoach();
  const html = await readFile(
    path.resolve('../../docs/design/references/lucx-baldu-insights-v3.html'),
    'utf8',
  );
  return new Response(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy':
        "sandbox allow-scripts; connect-src blob: data:; form-action 'none'",
      'Cache-Control': 'no-store',
    },
  });
}
