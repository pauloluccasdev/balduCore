import { digest } from '../auth/security.js';
export const PERSONAL_CONFIRMATION_VERSION = 'personal-student-local-1';
export const PERSONAL_CONFIRMATION =
  'Neste teste local, sou o titular da Garmin configurada e confirmo que o cadastro de aluno selecionado me representa. Autorizo a leitura dos meus dados esportivos nesse cadastro para validar o acompanhamento pelo treinador do teste. Posso encerrar o acesso pelo perfil do aluno. A chave não poderá ser vinculada a outro aluno neste piloto.';
export const PERSONAL_CONFIRMATION_HASH = digest(PERSONAL_CONFIRMATION);
