# ADR-012 — Login local do treinador e convites por e-mail

Status: direção de produto aprovada em 21/12/2026; implementação de login por e-mail/senha e primeiro cadastro local autorizada em 26/12/2026. Login local implementado para revisão. Recuperação e integração dos convites com e-mail permanecem pendentes. Substitui a escolha de Google OIDC do ADR-002 para o fluxo futuro; não altera retroativamente as entregas existentes.

## Decisão aprovada

O treinador entra no BalduCore com e-mail e senha cadastrados na plataforma. Google não será requisito de autenticação. O aluno recebe convite por e-mail com link/código, usa somente a jornada pública e não recebe senha nem sessão de treinador. Aceite do acompanhamento, verificação do e-mail e autorização Garmin continuam independentes. Envio manual do link pode continuar disponível, mas não substitui a verificação do destinatário.

O responsável aprovou seguir o padrão existente de Liora Closet e Lucx Tech: **backend BalduCore → relay HTTPS da Lucx Tech → SMTP Hostinger**. O BalduCore recebe apenas URL e segredo do relay; credenciais SMTP ficam na Lucx Tech. A integração direta com a Hostinger Mail API deixa de fazer parte da solução escolhida. Nenhuma mensagem externa foi enviada nesta etapa.

O modo demo permanece restrito ao desenvolvimento local até a implementação e validação do fluxo real. Este registro não habilita uso com dados reais.

## Alternativas e recomendação

| Escolha               | Alternativas e trade-offs                                                                                                                                 | Recomendação para revisão                                                                                                                                                                     |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contas de treinador   | Criação controlada limita abuso e evita cadastro público prematuro; cadastro público exige política de entrada, verificação e operação adicionais.        | Criação controlada da primeira conta, com definição de senha pelo titular. Nunca enviar senha por e-mail.                                                                                     |
| Hash de senha         | Argon2id exige biblioteca compatível; scrypt assíncrono está disponível no Node e evita dependência nativa adicional, com custo de memória a dimensionar. | Argon2id por biblioteca estabelecida; verificar versão, compatibilidade e custo no ambiente antes de instalar. Scrypt é alternativa caso haja impedimento documentado.                        |
| E-mail                | SMTP local permite inspecionar mensagens sem envio externo; fornecedor real exige conta, credenciais, remetente/domínio e validação de entrega.           | Relay HTTPS Lucx Tech aprovado, com SMTP Hostinger somente no relay; transporte isolado para testes.                                                                                          |
| Sessão                | Reaproveitar sessão opaca, cookies, CSRF e autorização reduz mudança; JWT no browser criaria novo ciclo de revogação sem necessidade atual.               | Manter sessão opaca existente.                                                                                                                                                                |
| Identidade persistida | Acrescentar credencial ao coach é simples, mas mistura perfis demo/OIDC/local; separar credencial local permite ciclo de senha independente.              | Credencial local vinculada ao coach com e-mail normalizado único no universo de login local; validar migration antes da implementação. Não unir contas existentes automaticamente por e-mail. |

A tabela registra as alternativas originais. O recorte de login/primeira conta foi autorizado e concretizado na seção de 26/12/2026; as demais recomendações continuam pendentes. O padrão de relay HTTPS Lucx Tech com SMTP Hostinger já está aprovado. Publicação de rota própria para BalduCore e configuração permanecem pendentes.

## Contrato existente e adaptação para BalduCore

Referências de código inspecionadas em 21/12/2026:

- `lucxtech/app/api/email/liora/route.ts`: endpoint Next.js autenticado por Bearer, envio Nodemailer para SMTP Hostinger e remetente determinado pelo servidor.
- `liora-closet/apps/api/app/Mail/LucxEmailRelay.php`: cliente HTTPS com JSON, redirecionamentos desabilitados e prazo total de 10 segundos.

Contrato comum observado: POST com `to` (lista), `subject`, `text` e `html`; pelo menos um corpo deve estar presente. O endpoint atual aceita até três destinatários e limita assunto a 180, texto a 20.000 e HTML a 60.000 caracteres. Limite declarado de requisição é 90.000 bytes; para a rota BalduCore verificar também os bytes efetivamente lidos, independentemente de Content-Length. O remetente e Reply-To são configurações do relay, não campos controláveis pelo cliente. Embora o cliente Liora possa enviar `replyTo`, a rota inspecionada não o utiliza.

Resposta atual de sucesso é HTTP 200 com `{ "ok": true }`; o cliente Liora também aceita 204. Isso indica conclusão da chamada SMTP no relay, sem comprovar entrega na caixa do destinatário. Erros incluem 400/401/413/502/503. Não há chave de idempotência implementada no endpoint inspecionado.

### Configuração e separação dos projetos

- No backend BalduCore: `EMAIL_PROVIDER=lucx-relay`, `EMAIL_RELAY_URL` e `EMAIL_RELAY_SECRET` (nomes planejados; ainda não disponíveis no código). Sem senha SMTP ou token Hostinger Mail API.
- No projeto Lucx Tech: manter `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER` e `SMTP_PASSWORD`; adicionar segredo e configuração de identidade próprios do BalduCore. Não reutilizar `LIORA_EMAIL_RELAY_SECRET` nem remetente com nome Liora.
- Proposta de rota dedicada: `/api/email/balducore`, ainda inexistente. Configurar URL somente após implementar e publicar o endpoint no projeto Lucx Tech. Não direcionar BalduCore para `/api/email/liora`.
- Segredos no `.env` ignorado ou variáveis privadas da hospedagem; `.env.example` apenas nomes sem valores reais. Mensagens, links de recuperação e tokens não vão para logs.

Reutilizar o contrato não exige novo serviço, SDK ou credenciais SMTP no BalduCore. Rota dedicada reduz mistura entre aplicações, mas exige alteração e deploy no projeto Lucx Tech, a serem entregues em branch/PR próprios respeitando suas instruções locais.

### Falhas, repetição e testes

Manter prazo total de 10 segundos e proibir redirects no cliente, evitando encaminhar o Bearer. O Liora repete uma vez em rede/5xx, mas isso não assegura envio único: SMTP pode ter aceitado a mensagem antes da falha de resposta. No BalduCore, classificar resultado ambíguo e não prometer exatamente uma entrega; antes de habilitar repetição automática de envio, definir deduplicação no relay ou tratamento explícito do resultado desconhecido. Não regenerar tokens de domínio a cada tentativa nem multiplicar retries do cliente e da fila.

Testes devem cobrir autenticação recusada, payload e bytes excessivos, limites/timeout, redirects, resposta inválida e falha após possível aceitação, além de remetente fixo por aplicação. Usar transporte de teste sem e-mail externo; teste real fica dependente de configuração e destinatário autorizado.

A documentação da Hostinger Mail API foi analisada anteriormente, mas não bloqueia este caminho e não será usada como contrato de envio. O contrato acima vem do código local dos dois projetos, não de endpoints presumidos.

## Plano de implementação

1. Fechar criação de contas e preparar rota dedicada BalduCore no relay Lucx Tech conforme o contrato acima; confirmar estratégia de credencial/hash e migration. Contas demo e históricos OIDC preservam identidade e ownership; nenhuma transferência por coincidência de e-mail.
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

## Infraestrutura de envio preparada — 2026-12-26

A pedido do responsável técnico, preparado relay dedicado na Lucx Tech e cliente backend no BalduCore. Uma mensagem por destinatário, segredo independente do Liora, identidade de envio no servidor e nenhum retry cego. Configuração desabilitada por padrão. Detalhes, testes e ativação em [e-mail](../integrations/email.md). Isso não altera a aprovação pendente das demais decisões de autenticação/persistência nem habilita envio real automaticamente.

## Login local autorizado — 2026-12-26

Aprovação: responsável solicitou retirar as duas contas fictícias para criar sua própria conta de teste e autorizou implementar login/senha. Escopo desta entrega: entrada e saída por e-mail/senha, primeiro cadastro controlado local e retirada operacional dos acessos demo. Não inclui cadastro público de treinadores, recuperação por e-mail, migração de ownership ou ativação de integrações esportivas.

- `AUTH_MODE=local`: apenas credenciais locais emitem sessões; Google falha fechado e o controller demo não é registrado. Modos legados explícitos continuam disponíveis para regressão isolada; não há botões demo no modo local.
- `LocalCredential` separa e-mail normalizado único e hash do perfil Coach; issuer `urn:balducore:local`, subject aleatório. Não vincular contas por e-mail coincidente. Sessão opaca/cookie/CSRF/auditoria existentes preservados; login renova token e revoga a sessão anterior do navegador. Desativação do coach e expiração/revogação são verificadas em cada acesso.
- Biblioteca `argon2@0.45.3` fixada após consulta ao registro npm e [documentação oficial](https://github.com/ranisalt/node-argon2), compatível com Node 24 do projeto. Build nativo explicitamente permitido no pnpm; Argon2id, memória de 64 MiB, três iterações, paralelismo 1 e salt aleatório gerado pela biblioteca. Hash codificado inclui versão/parâmetros/salt. Senhas entre 15 e 128 caracteres, sem trim ou conversão de caixa; não são retornadas ou registradas.
- Respostas genéricas para conta ausente/senha errada/inativa; verificação contra hash fictício para conta ausente. Limite por IP e por identificador derivado, inclusive entre IPs; logs HTTP sem corpo/URL/segredos.
- `LOCAL_SETUP_ENABLED=true` libera apenas a **primeira conta** e somente em ambiente não produtivo, bind e origem loopback. `POST /auth/local/setup` exige origem exata e JSON validado. Lock transacional PostgreSQL e nova contagem sob lock impedem dois cadastros concorrentes; credencial, perfil e auditoria são atômicos. Após a primeira credencial, UI mostra somente login e novas tentativas de criação são rejeitadas, mesmo mantendo a variável true. Desabilitar a variável após configurar.
- A primeira senha é definida diretamente pelo titular na tela local, sem e-mail ou senha predefinida. Isso permite validar login enquanto o relay não está publicado; não declara e-mail verificado. Provisionamento produtivo e recuperação por link continuam pendentes e bloqueiam uso como autenticação produtiva completa.
- `AUTH_SECRET` estável de 32 bytes em base64 é obrigatório no modo local. Nenhuma chave efêmera como no demo e nenhum segredo no frontend.

A migration adiciona somente LocalCredential, FK para Coach e unicidade de e-mail. A remoção dos coaches de teste é operação local explícita com backup, não efeito da migration nem do deploy. Históricos reais nunca são transferidos ou apagados por coincidência de e-mail.
