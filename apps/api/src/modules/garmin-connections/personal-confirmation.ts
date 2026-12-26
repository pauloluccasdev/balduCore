import { digest } from '../auth/security.js';
export const PERSONAL_CONFIRMATION_VERSION = 'personal-1';
export const PERSONAL_CONFIRMATION =
  'Confirmo que a chave Garmin e as atividades são minhas. Autorizo a leitura dos meus dados esportivos para análise pessoal neste ambiente local do BalduCore, sem compartilhamento com outros treinadores ou alunos. Posso encerrar esse acesso nas Configurações; excluir a chave no Garmin Connect é uma ação separada.';
export const PERSONAL_CONFIRMATION_HASH = digest(PERSONAL_CONFIRMATION);
