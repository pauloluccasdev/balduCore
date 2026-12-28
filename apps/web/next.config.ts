import type { NextConfig } from 'next';
const config: NextConfig = {
  poweredByHeader: false,
  devIndicators: false,
  // Callbacks OAuth carregam código/state na URL; não registrar requests do dev server.
  logging: false,
  // Regras permanentes do projeto são mantidas no AGENTS.md da raiz.
  agentRules: false,
  async rewrites() {
    const origin = new URL(
      process.env.API_INTERNAL_ORIGIN ?? 'http://127.0.0.1:3001',
    ).origin;
    return [{ source: '/api/:path*', destination: origin + '/:path*' }];
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'X-Frame-Options', value: 'DENY' },
        ],
      },
    ];
  },
};
export default config;
