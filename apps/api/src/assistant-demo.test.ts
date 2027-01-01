import assert from 'node:assert/strict';
import test from 'node:test';
import { askDemo } from './modules/sports-analysis/assistant-demo.js';

test('corrida com voltas compara o ritmo e cita as três parciais', async () => {
  const reply = await askDemo({ scenario: 'laps', question: 'pace' }, {});
  assert.match(reply.answer, /segunda volta/);
  assert.deepEqual(reply.evidence, [
    'Volta 1: 1 km a 5:00 min/km.',
    'Volta 2: 1 km a 5:15 min/km.',
    'Volta 3: 1 km a 4:55 min/km.',
  ]);
});
test('resumo preserva ausência de amostras', async () => {
  const result = await askDemo({ scenario: 'summary', question: 'heart' }, {});
  assert.match(result.answer, /insuficiente/);
  assert.equal(result.evidence.length, 1);
});
test('rejeita texto livre antes de chamar o provedor', async () => {
  await assert.rejects(
    askDemo({ scenario: 'laps', question: 'pace', athlete: 'identidade' }, {}),
    /Selecione/,
  );
});
test('chamada externa delimitada usa apenas contexto sintético', async () => {
  const result = await askDemo(
    { scenario: 'laps', question: 'heart' },
    { AI_PROVIDER: 'openai', OPENAI_MODEL: 'test', OPENAI_API_KEY: 'fixture' },
    async (_, options) => {
      const req = JSON.parse(String(options?.body));
      assert.equal(req.store, false);
      assert.equal(req.max_output_tokens, 512);
      assert.match(req.input, /140 e 144 bpm/);
      return Response.json({
        status: 'completed',
        output: [
          {
            type: 'message',
            role: 'assistant',
            content: [{ type: 'output_text', text: 'As amostras aumentaram.' }],
          },
        ],
      });
    },
  );
  assert.equal(result.provider, 'OpenAI');
});
test('uma resposta incompleta falha explicitamente', async () => {
  await assert.rejects(
    askDemo(
      { scenario: 'summary', question: 'pace' },
      {
        AI_PROVIDER: 'openai',
        OPENAI_MODEL: 'test',
        OPENAI_API_KEY: 'fixture',
      },
      async () => Response.json({ status: 'incomplete', output: [] }),
    ),
    /OpenAI/,
  );
});

test('explica quando os créditos do projeto acabaram', async () => {
  await assert.rejects(
    askDemo(
      { scenario: 'laps', question: 'heart' },
      {
        AI_PROVIDER: 'openai',
        OPENAI_MODEL: 'test',
        OPENAI_API_KEY: 'fixture',
      },
      async () =>
        Response.json(
          { error: { code: 'credit_balance_exhausted' } },
          { status: 429 },
        ),
    ),
    /créditos disponíveis/,
  );
});

test('falhas do assistente orientam o treinador sem expor detalhes do provedor', async () => {
  const env = {
    AI_PROVIDER: 'openai',
    OPENAI_MODEL: 'test',
    OPENAI_API_KEY: 'fixture',
  };
  const ask = (send: typeof fetch) =>
    askDemo({ scenario: 'laps', question: 'pace' }, env, send);
  for (const [status, code, expected] of [
    [429, 'rate_limit_exceeded', /Limite de consultas/],
    [429, 'insufficient_quota', /créditos disponíveis/],
    [404, 'model_not_found', /acesso ao modelo/],
    [401, 'invalid_api_key', /verificar o acesso/],
    [503, 'server_error', /Não recebemos uma resposta/],
  ] as const) {
    await assert.rejects(
      ask(async () =>
        Response.json({ error: { code, message: 'privado' } }, { status }),
      ),
      (error: Error) =>
        expected.test(error.message) && !error.message.includes('privado'),
    );
  }
  await assert.rejects(
    ask(async () => {
      throw new DOMException('timeout', 'TimeoutError');
    }),
    /demorou para responder/,
  );
});
