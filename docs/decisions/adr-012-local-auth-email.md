# ADR-012 — Login local do treinador e convites por e-mail

Status: direção de produto aprovada em 21/12/2026; detalhes técnicos abaixo propostos para revisão. Implementação ainda não iniciada. Substitui a escolha de Google OIDC do ADR-002 para o fluxo futuro; não altera retroativamente as entregas existentes.

## Decisão aprovada

O treinador entra no BalduCore com e-mail e senha cadastrados na plataforma. Google não será requisito de autenticação. O aluno recebe convite por e-mail com link/código, usa somente a jornada pública e não recebe senha nem sessão de treinador. Aceite do acompanhamento, verificação do e-mail e autorização Garmin continuam independentes. Envio manual do link pode continuar disponível, mas não substitui a verificação do destinatário.

O serviço de e-mail escolhido pelo responsável técnico é o da **Lucx Tech**, para convites e mensagens de autenticação. Documentação, transporte (API ou SMTP), remetente autorizado e configuração ainda precisam ser fornecidos/validados. Não presumir endpoints, autenticação, limites ou confirmação de entrega. Credenciais serão configuradas fora do Git; nenhuma mensagem externa foi enviada nesta etapa.

O modo demo permanece restrito ao desenvolvimento local até a implementação e validação do fluxo real. Este registro não habilita uso com dados reais.

## Alternativas e recomendação

| Escolha               | Alternativas e trade-offs                                                                                                                                 | Recomendação para revisão                                                                                                                                                                     |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contas de treinador   | Criação controlada limita abuso e evita cadastro público prematuro; cadastro público exige política de entrada, verificação e operação adicionais.        | Criação controlada da primeira conta, com definição de senha pelo titular. Nunca enviar senha por e-mail.                                                                                     |
| Hash de senha         | Argon2id exige biblioteca compatível; scrypt assíncrono está disponível no Node e evita dependência nativa adicional, com custo de memória a dimensionar. | Argon2id por biblioteca estabelecida; verificar versão, compatibilidade e custo no ambiente antes de instalar. Scrypt é alternativa caso haja impedimento documentado.                        |
| E-mail                | SMTP local permite inspecionar mensagens sem envio externo; fornecedor real exige conta, credenciais, remetente/domínio e validação de entrega.           | Lucx Tech escolhida; definir adapter conforme sua documentação. Captura local permanece alternativa de teste, sem envio real.                                                                 |
| Sessão                | Reaproveitar sessão opaca, cookies, CSRF e autorização reduz mudança; JWT no browser criaria novo ciclo de revogação sem necessidade atual.               | Manter sessão opaca existente.                                                                                                                                                                |
| Identidade persistida | Acrescentar credencial ao coach é simples, mas mistura perfis demo/OIDC/local; separar credencial local permite ciclo de senha independente.              | Credencial local vinculada ao coach com e-mail normalizado único no universo de login local; validar migration antes da implementação. Não unir contas existentes automaticamente por e-mail. |

As recomendações ainda dependem de revisão do responsável técnico; não constituem aprovação presumida de pacote ou migration. A escolha da Lucx Tech já está aprovada; o contrato técnico permanece pendente.

## Plano de implementação

1. Fechar criação de contas e validar o contrato de envio da Lucx Tech; confirmar estratégia de credencial/hash e migration. Contas demo e históricos OIDC preservam identidade e ownership; nenhuma transferência por coincidência de e-mail.
2. Implementar credencial local, entrada/saída, erros genéricos, validação de entradas e limites por origem e identificador. Persistir somente hash com salt e parâmetros versionados; senha nunca aparece em logs, auditoria ou fila.
3. Reaproveitar sessões e CSRF; após autenticação emitir sessão nova. Alteração/recuperação de senha revoga sessões existentes. Desativar entrada Google no modo local; retirar configuração/dependência OIDC somente após revisão dos usos e testes.
4. Implementar definição inicial e recuperação por link temporário de uso único. Guardar somente hash do token; separar finalidades, consumo atômico, expiração e revogação. GET não altera senha nem consome o link; scanners de e-mail não podem executar a ação.
5. Adicionar adapter Lucx Tech conforme documentação, transporte de teste isolado e processamento assíncrono pela infraestrutura existente. Material necessário ao envio deve ficar cifrado, com retenção curta e sem logs sensíveis; não persistir token bruto na fila. Registrar estado de envio sem confundir envio com entrega/leitura ou aceite.
6. Integrar convite ao destinatário esperado. Código de verificação vai somente ao e-mail do aluno, não ao painel do treinador. Reutilizar os estados e a autorização pública já existentes; código não cria sessão de coach. Expiração/revogação impedem envio tardio útil; retries não recriam vínculo ou novos tokens a cada tentativa.
7. Atualizar login/recuperação e painel de convite mantendo o design aprovado, estados acessíveis e layout responsivo. Documentar configuração, provisionamento e tratamento de falhas.

## Critérios de aceitação e testes

- Treinador provisionado entra por e-mail/senha e sai; senha errada, conta inexistente, entrada inválida e abuso não expõem existência de contas ou segredos.
- Banco não contém senha em claro; credencial não é retornada por API. Login não une coach demo/OIDC/local nem permite acesso cruzado.
- Sessões/CSRF, cookie e isolamento continuam cobertos; modo demo mantém guardas locais.
- Definição e recuperação: token válido funciona uma vez; expiração, replay, finalidade incorreta e consumo concorrente são rejeitados. Senha antiga e sessões anteriores deixam de funcionar após troca.
- Convite é encaminhado ao destinatário esperado pelo transporte de teste; validar o envio Lucx Tech em ambiente autorizado antes de ativar uso real. Reenviar respeita limites/expiração/revogação. Falha de envio fica visível sem expor capability.
- Aluno comprova acesso ao e-mail, aceita o vínculo e continua sem acesso ao dashboard. Garmin não passa a conectada por aceite ou entrega de e-mail.
- Migration em banco vazio e existente, testes unitários, integração PostgreSQL, E2E críticos, build, tipos, lint e formatação devem passar antes de marcar a implementação entregue.

## Limites e referências

Lucx Tech aprovada como serviço de envio; isso não autoriza contratar plano pago ou enviar mensagens de teste a terceiros. Cadastro público e migração automática de identidades permanecem sem aprovação. IA, Garmin oficial, CI e deploy não fazem parte desta alteração.

Referências consultadas em 21/12/2026: [OWASP — armazenamento de senhas](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) e [OWASP — recuperação de senha](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html). A orientação usada é hashing adaptativo com salt e recuperação por token temporário de uso único; parâmetros e limites serão validados na implementação.
