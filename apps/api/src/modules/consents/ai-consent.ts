import type { Prisma } from '../../generated/prisma/client.js';
import type { Scope } from '../garmin-connections/lifecycle.js';
import { digest } from '../auth/security.js';

export const aiStatement =
  'Autorizo o BalduCore a enviar à OpenAI as perguntas do treinador, até três interações recentes da mesma conversa e indicadores de treinos, planejamento, sono e passos disponíveis para análise esportiva. Perguntas podem conter informações pessoais. As respostas e evidências ficam no histórico do treinador. Posso interromper novos envios neste link a qualquer momento, sem encerrar o acompanhamento ou a conexão Garmin. Isso não desfaz envios anteriores.';
export const aiVersion = digest(aiStatement);
export const notesStatement =
  'Também autorizo o envio à OpenAI de até três notas recentes selecionadas pelo treinador sobre mim ou sobre o treino em análise. Podem incluir relatos pessoais. Posso retirar essa permissão a qualquer momento. As respostas anteriores continuam no histórico.';
export const notesVersion = digest(aiStatement + ' ' + notesStatement);
export function allowsNotes(grant: string | null | undefined) {
  return !!grant?.startsWith(notesVersion + ':');
}
export function realProvider(env: NodeJS.ProcessEnv) {
  const key = env.OPENAI_API_KEY?.trim();
  if (
    env.BALDUCORE_AI_ENABLED !== 'true' ||
    env.AI_PROVIDER !== 'openai' ||
    !key ||
    !env.OPENAI_MODEL?.trim()
  )
    return null;
  return {
    AI_PROVIDER: 'openai',
    OPENAI_API_KEY: key,
    OPENAI_MODEL: env.OPENAI_MODEL,
  };
}
export async function grantFor(tx: Prisma.TransactionClient, scope: Scope) {
  const invite = await tx.invitation.findFirst({
    where: {
      coachId: scope.coachId,
      athleteId: scope.athleteId,
      purpose: 'email-accompaniment-v1',
      revokedAt: null,
      consumedAt: { not: null },
      OR: [aiVersion, notesVersion].map((version) => ({
        aiGrant: { startsWith: version + ':' },
      })),
      relationship: { status: 'active', coach: { enabled: true } },
    },
    select: {
      aiGrant: true,
      recipientEmail: true,
      relationship: { select: { athlete: { select: { email: true } } } },
    },
  });
  return invite && invite.recipientEmail === invite.relationship.athlete.email
    ? invite.aiGrant
    : null;
}
