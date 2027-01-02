# BalduCore — roadmap técnico

Atualização de 26/12/2026: discovery da frente TrainingPeaks + planejamento em lote autorizado; proposta de SPRINT 12 abaixo. Leitura e criação na mesma entrega, com decisões de domínio/integração em revisão. Sprints anteriores permanecem com seus limites; IA e integrações produtivas não foram desbloqueadas.

Status atualizado em 21/12/2026: SPRINTS 00–06 e 08–11 aprovadas e mescladas em main. SPRINT 07 adiada como DT-IA-01, sem fornecedor aprovado. Revisão móvel do piloto (PR #14) e correções FIT/mock (PR #15) mescladas. O alcance continua sendo piloto local sintético com login fictício; MVP 1 integral, integrações reais e CI permanecem pendentes.

Uma branch por sprint (`sprint/NN-descricao`), PR para main e nenhuma passagem automática à próxima sprint. Apresentar problema, plano, decisões/trade-offs e aceite antes de implementar. Encerrar com revisão, testes/resultados, limitações e documentação atualizada; merge requer autorização. O PR da SPRINT 00 não equivale a aprovação arquitetural.

| Sprint / estado                 | Escopo                                                                                                                                                                                                                              | Aceite e validação                                                                                                                                                                                                           |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 00 — Discovery / concluída      | Diagnóstico, oito referências, stack, módulos, domínio, fluxos, riscos, ADR e regras no AGENTS.md.                                                                                                                                  | Arquitetura revisada e aprovada pelo responsável técnico. Aprovação recebida; PR #1 mesclado em 12/11/2026.                                                                                                                  |
| 01 — Fundação / concluída       | Monorepo pnpm, Next/React/TS/Tailwind, Nest, PostgreSQL, Prisma, Compose, env, logs, health, design system, sidebar, dark/light, dashboard sintético, testes básicos e README.                                                      | Frontend/API/banco locais; instalação reproduzível, build, lint, formatação, tipos, health/readiness real; temas e sidebar em desktop/tablet/mobile. Sem autenticação ou endpoints de negócio.                               |
| 02 — Auth e alunos / concluída  | Autenticação do coach, sessão, rotas protegidas, cadastro/lista/busca/filtros/perfil, estados de vínculo e isolamento.                                                                                                              | Treinador administra somente seus alunos; E2E login/logout/expiração e testes A/B em cada recurso, CSRF e integridade relacional.                                                                                            |
| 03 — Convites / concluída       | Convite individual, token seguro, expiração/revogação, página responsiva, nome/e-mail, aceites/consentimento, vínculo, confirmação/erros e preparação Garmin; mecanismo seguro de revogação/solicitação de encerramento sem portal. | Convite válido ativa somente seu vínculo; GET não consome, concorrência tem um vencedor, replay/expiração/revogação são rejeitados. Testar identidade e separação do estado Garmin, que não é marcado conectado pelo aceite. |
| 04 — Garmin / concluída         | Provider, mock, autorização, tokens protegidos, inbox/eventos, fila/worker, idempotência, retries/falhas, sincronização, desconexão e auditoria. Oficial somente com acesso/documentação aprovados.                                 | Fluxo completo com mock identificado; integração, replay, entrega fora de ordem, crash/lease, refresh/revogação e isolamento. Se oficial bloqueado, registrar dependência; não apresentar mock como real.                    |
| 05 — Atividades / concluída     | Modelo e normalização detalhados, importação, lista por aluno, filtros, métricas, splits/séries disponíveis, processamento e navegação; FIT manual para desenvolvimento com validação/limites.                                      | Histórico persistido e autorizado; fixtures incompletas e duplicatas, upload inválido/excessivo, proveniência, unidades e estados vazios. Não exigir métricas ausentes.                                                      |
| 06 — Análise / concluída        | Gráficos sincronizados de ritmo/FC/cadência/elevação quando disponíveis; splits, seleção/comparação de segmentos, eventos, resumo determinístico e análises persistidas/versionadas.                                                | Métricas rastreáveis e cálculos com fixtures conhecidas; pausas, tempo em movimento/decorrido, distância parcial, ausência de séries e análise obsoleta testados.                                                            |
| 07 — IA / adiada                | Provider, AI Coach contextual e assistente independente, consultas por aluno/atividade, histórico, insights/evidências, dados ausentes e limites.                                                                                   | Respostas sobre dados reais autorizados; testes controlados de invenção de métricas, referências inválidas, acesso cruzado, prompt injection, custo/timeout e falha parcial.                                                 |
| 08 — Feedback / concluída       | Observações, decisões, validação independente de evento/hipótese, contexto atividade/aluno/segmento, edição controlada e histórico.                                                                                                 | Registrar/consultar avaliações com autoria e revisões; autorização, concorrência de edição e preservação da proveniência do contexto.                                                                                        |
| 09 — Monitoramento / concluída  | Novas atividades, análises, eventos, erros/pendências, filtros, leitura e navegação; evitar excesso de notificações.                                                                                                                | Coach identifica atenção; eventos idempotentes, destinatário correto, estado lido e acesso ao recurso validado.                                                                                                              |
| 10 — Dashboard real / concluída | Indicadores persistidos, alunos/Garmin, atividades, insights, eventos, volume, navegação, estados vazios/erro.                                                                                                                      | Totais reproduzíveis por consultas autorizadas; nenhum indicador depende de fixture; períodos, modalidades e falhas parciais validados.                                                                                      |
| 11 — Piloto MVP 1 / concluída   | E2E, segurança/autorização, erros, responsividade, acessibilidade, performance, observabilidade, documentação e checklist de deploy.                                                                                                | Fluxos locais sintéticos ensaiados, backup/restauração e migrations verificados. CI, políticas e fornecedores reais seguem pendentes; sem aprovação para produção ou dados reais.                                            |

## Pendências atuais — 21/12/2026

Esta seção consolida o estado atual. As seções posteriores preservam o histórico de propostas, revisões e validações; menções antigas a PRs em revisão não indicam bloqueios ainda abertos.

| Frente                    | Situação e próximo passo                                                                                                                                                                                                                                                                                                                                                                                                   |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Piloto local              | Fluxos já revisados com dados sintéticos. Coletar o aceite funcional do responsável técnico e registrar novos achados; não há nova funcionalidade autorizada por esta atualização.                                                                                                                                                                                                                                         |
| CI                        | Template em `infra/github-actions-ci.yml` ainda inativo. Publicação anterior recusada por credencial sem escopo `workflow`. Disponibilizar credencial autorizada, publicar em `.github/workflows/ci.yml` por PR e verificar a execução efetiva no Actions.                                                                                                                                                                 |
| Docker/WSL                | Comando Docker ainda indisponível nesta distro na verificação de 21/12. Habilitar a integração correta e validar Compose. PostgreSQL local foi usado como alternativa nos testes anteriores.                                                                                                                                                                                                                               |
| IA — DT-IA-01             | Sprint 07 adiada por decisão do responsável técnico. Revisar fornecedores, custos, uso de dados e critérios de avaliação antes de autorizar sua retomada. Não há IA funcional entregue.                                                                                                                                                                                                                                    |
| Login local e identidade  | E-mail/senha do treinador e convite por e-mail aprovados em 21/12. Google deixa de ser requisito futuro. Implementação pendente; plano e decisões técnicas em [ADR-012](decisions/adr-012-local-auth-email.md). Padrão aprovado: relay HTTPS Lucx Tech → SMTP Hostinger, como Liora. Rota BalduCore dedicada e configuração pendentes; sem integração direta com Mail API. Verificação atual do aluno ainda demonstrativa. |
| Garmin oficial            | Obter aprovação, documentação e permissões oficiais; implementar e validar o adapter conforme o acesso concedido. Mock e FIT sintético não comprovam integração real.                                                                                                                                                                                                                                                      |
| Dados reais e privacidade | Aprovar termos e políticas aplicáveis, verificação de identidade, retenção, exclusão e procedimentos de atendimento antes de ampliar o piloto. Não há declaração de conformidade jurídica.                                                                                                                                                                                                                                 |
| Operação e deploy         | Definir ambiente, domínio/TLS, gestão e rotação de segredos, backup externo, recuperação, monitoramento e responsáveis antes de exposição pública. Ensaios locais anteriores não substituem validação do ambiente de destino.                                                                                                                                                                                              |
| Achado de console         | Investigar o erro de `Performance.measure` com timestamp negativo observado no navegador durante QA. Causa e reprodução consistente ainda não isoladas; não atribuir correção aos PRs #14/#15 nem presumir falha funcional.                                                                                                                                                                                                |
| Assets visuais            | Fontes e logo originais seguem dependentes de fornecimento; manter a alternativa provisória aprovada e as oito referências visuais.                                                                                                                                                                                                                                                                                        |

Concluído nesta revisão do piloto: PR #14 mesclado em 21/12/2026 às 20:22:59 UTC, com correção de overflow móvel e verificação reforçada; PR #15 mesclado às 17:58:23 UTC, com correção do decoder FIT em desenvolvimento e data estável/recente para novas simulações. Ambos estão na main; não é necessário outro PR para essas correções.

Evidências já registradas: revisão móvel com 15 E2E pertinentes e 18 visitas; correções FIT/mock com 28 testes unitários/HTTP/SDK, 50 de integração e revalidação pelo Agent Browser. São execuções anteriores, não testes repetidos nesta atualização documental. O estado atual de disponibilidade dos processos locais não foi validado nesta entrega.

Frente de produto autorizada em 21/12: planejar a substituição do OIDC por login local e envio dos convites por e-mail, conforme ADR-012. Decisões técnicas pendentes de revisão antes de código. CI continua pendência operacional independente. Retomar IA, integrações reais ou deploy requer definição de escopo pelo responsável técnico. MVP 2 continua fora do escopo; planejamento, prescrição e envio de treinos não são pendências autorizadas desta etapa.

## Dependências entre sprints

SPRINT 04 precisa de um envelope mínimo de atividade e proveniência para testar ingestão; o histórico e contrato esportivo completo ficam na 05, evitando implementar essa sprint antecipadamente. A infraestrutura emite eventos operacionais desde o pipeline, mas central de monitoramento e contadores reais só são entregues nas 09/10. O dashboard da 01 usa fixtures isoladas, sem simular APIs/autenticação/integração reais.

## Riscos e decisões pendentes

| Tema                | Proposta / trade-off                                                                                                                                                                                                                                                     | Resolver até                            |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------- |
| Stack e execução    | Next/Nest modular com banco único; maior custo que Next apenas, em troca de domínio/worker independentes da UI. API ESM, versões estáveis e banco Compose/apps host aprovados para a 01. Instalação e builds locais verificados; Compose ainda requer Docker disponível. | Antes da 01.                            |
| Identidade visual   | Oito PNGs locais revisados, cor #EF3338; fontes/logo originais ausentes. Alternativa provisória aprovada: Arial/Helvetica e marca textual com símbolo genérico; substituir pelos assets originais quando fornecidos. Adaptar mobile sem reinventar identidade.           | UI da 01.                               |
| Auth                | OIDC + sessão opaca recomendado; escolher fornecedor, custos e política de entrada dos coaches. Auth local aumenta manutenção de senhas e recuperação.                                                                                                                   | 02.                                     |
| Identidade do aluno | Cadastro por coach e vínculo separado propostos; confirmar política de e-mail e verificação, compartilhamento indevido de link e futuro multi-coach. Sem organizações/RBAC complexo inicial.                                                                             | 02–03; validar restrições Garmin na 04. |
| Revogação pública   | Capability restrita, verificação de identidade e confirmação; canal e recuperação sem portal precisam de definição.                                                                                                                                                      | 03–04.                                  |
| Garmin              | Aprovação, modalidade, credenciais, autenticidade, quotas, séries, múltiplas autorizações e histórico; nenhum endpoint inventado ou garantia de tempo real.                                                                                                              | 04 oficial; bloqueio externo explícito. |
| Fila                | Biblioteca PostgreSQL mantida, transação/outbox, leases, dead-letter e retries; Redis só se justificado.                                                                                                                                                                 | 04.                                     |
| FIT e volume        | Parser, limites de bytes/amostras/CPU, deduplicação e retenção de raw; testar antes de adicionar storage ou particionamento.                                                                                                                                             | 05.                                     |
| IA                  | Provider, orçamento, dados mínimos, retenção/região/contratos, transferência internacional e avaliações.                                                                                                                                                                 | 07 com dados reais.                     |
| LGPD e operação     | Bases legais, controlador/operador, textos, menores, retirada, retenção/exclusão/backups e direitos; secret manager/rotação e rate limit compartilhado.                                                                                                                  | Antes de dados reais/piloto.            |

## MVP 2 — não autorizado

Calendário, treinos estruturados, prescrição individual, aquecimento, intervalos, recuperação, metas, envio Garmin quando permitido, status de publicação, comparação planejado/executado e AI Coach sobre prescrição. Sem pagamentos, assinaturas ou SaaS complexo por antecipação. Portas externas e domínio desacoplado permitem evolução sem implementar essas entidades agora.

## Evidências da SPRINT 00

Repositório antes desta revisão: commit inicial 10c0e83 em main com seis Markdown e oito PNGs; nenhuma aplicação. Nesta revisão: AGENTS.md conciso, documentos reconciliados com contexto mestre, referências relidas e compatibilidade declarada consultada em fontes oficiais/registro npm. Checks documentais verificam links relativos, PNGs, contagem das referências, fences e diff; sem testes de produto executáveis, sem instalações ou migrations. Aprovação arquitetural recebida; implementação da 01 autorizada em seguida.

## Entrega da SPRINT 01 — 2026-11-15

Branch `sprint/01-fundacao`, PR #2 mesclado em main em 15/11/2026. SPRINT 02 autorizada posteriormente; decisões próprias em revisão.

Implementado: monorepo pnpm, Next App Router/React/TypeScript/Tailwind, Nest ESM, Prisma 7 com adapter PostgreSQL, configuração validada, health/readiness, Swagger local, logs JSON sem URL/query/headers/body, Compose PostgreSQL 17.7 e modelo de pipeline CI (ativação pendente de permissão workflow). Design system inicial com tokens, cards/badges, sidebar responsiva, menu mobile com foco/Escape, dark/light persistido e dashboard sintético com filtro funcional de período. README contém execução e validação.

Arquivos centrais: `apps/web/src/features/dashboard/dashboard.tsx`, `apps/web/src/app/globals.css`, `apps/web/src/components/`, `apps/api/src/app.ts`, `apps/api/src/health.ts`, `apps/api/src/database.ts`, `apps/api/prisma/schema.prisma`, `infra/compose.yaml`, `tests/e2e/foundation.spec.ts`, `infra/github-actions-ci.yml` e `README.md`.

Smoke de `pnpm dev`: web retornou HTTP 200 e o proxy de readiness retornou banco up; processos encerrados após validação.

Validação local: instalação frozen-lockfile e peer dependencies sem conflitos; builds de ambas as aplicações; tipos; lint TypeScript/Next/hooks; formatação; 3 testes de configuração/HTTP/logs; 2 testes com Prisma e banco real/inacessível; 6 E2E em Chromium (desktop 1600px, tablet 834px e mobile 390px), incluindo proxy Next → Nest → Prisma → PostgreSQL. Capturas dark/light geradas nos três formatos e inspecionadas. Resultados locais em test-results; o modelo de CI prevê artefatos de navegador após ativação.

Limitação ambiental: Docker indisponível nesta distribuição WSL. Para a validação real de banco, foi iniciado PostgreSQL 17.7 temporário fora do repositório, restrito a loopback. Isso valida API/Prisma/banco, mas não execução do Compose; é necessário habilitar Docker/WSL e executar `pnpm db:up`. O modelo de CI prevê serviço PostgreSQL equivalente; ainda não há resultado de Actions.

Limites e débitos: sem auth, dados de pessoas reais, Garmin, IA, upload ou worker. Fixtures e estados são explicitamente sintéticos, com data-base fixa; não são seeds de produção. Fonte/logotipo provisórios aprovados. Nenhuma tabela ou migration artificial: migrations de domínio entram com a persistência necessária na 02. Recharts será instalado quando houver gráfico real a implementar. API/web usam portas locais documentadas; hospedagem e segurança de produção continuam para etapas posteriores. Teste de smoke do CI não substitui revisão visual ou aceite.

Próxima proposta: SPRINT 02, começando pela decisão do fornecedor de autenticação e política de identidade do aluno. Não iniciar sem autorização.

Pendência de CI identificada ao publicar: GitHub rejeitou o push com `.github/workflows/ci.yml` porque o OAuth App não tem escopo `workflow`. Workflow preservado como modelo em `infra/github-actions-ci.yml`; não existe execução de Actions nesta entrega. Ativar em PR posterior com credencial autorizada. O push recusado não alterou main.

## Preparação da SPRINT 02

Branch `sprint/02-auth-alunos` criada a partir de origin/main após confirmar merge do PR #2. Escopo: autenticação/sessão/rotas protegidas e gestão de alunos com isolamento por coach. O planejamento foi registrado no ADR-002 e depois aprovado pelo responsável técnico. A implementação descrita abaixo começou após essa aprovação.

## Entrega da SPRINT 02 — em revisão

PR #3 na branch sprint/02-auth-alunos. Google OIDC e cadastro por treinador aprovados. Implementados login/logout, sessão opaca revogável, rotas protegidas SSR/API, Google provider validado por biblioteca, allowlist, state/nonce/PKCE, checks cifrados, CSRF e rate limiting persistido. Alunos: cadastro, lista paginada, busca/filtro, perfil/edição com controle de versão, vínculo pendente, Garmin não conectada, auditoria e isolamento por coach. Migration inicial aplicada em bancos PostgreSQL reais, incluindo banco de testes novo e separado.

Validação: builds, tipos, lint, formatação, 6 testes unitários/HTTP/criptografia e 3 cenários de integração de OIDC/concorrência/isolamento; 12 E2E em desktop/tablet/mobile passaram para login com emissor de teste, cadastro, edição, busca, logout e bloqueio anônimo. Capturas geradas para revisão visual. Testes cobrem assinatura/audiência/nonce/expiração inválidos, cookies/state, replay, limite de tentativas, CSRF, colisão de e-mail, criação simultânea de coach, edição concorrente e FK entre tenants.

Arquivos: apps/api/src/modules/auth, apps/api/src/modules/athletes, apps/api/prisma/migrations, apps/web/src/app/(coach), apps/web/src/app/login, apps/web/src/features/athletes e tests/e2e/athletes.spec.ts. README/ADR-002 documentam configuração e operação. O dashboard permanece sintético, protegido e separado dos alunos persistidos.

Pendências: configurar cliente OAuth real e primeiro treinador autorizado, executar smoke Google e revisar entrega; Docker/WSL e ativação do workflow GitHub continuam bloqueios ambientais herdados. Limites de login compartilham IP do proxy local; revisar topologia antes de escala. Fonte/logo provisórios. Naquele momento não havia convites/consentimentos implementados nem autorização da SPRINT 03. Garmin, FIT e IA reais continuam futuros.

## Ajuste da SPRINT 02 — 2026-11-18

Login fictício solicitado para testar agora, sem entrada real no Google. AUTH_MODE=demo, duas contas fixas, banner de dados sintéticos, sessão real e isolamento por treinador; modo bloqueado em produção e fora de loopback. Emissor OIDC de teste continua exclusivo da suíte. Contas demo não se confundem com identidades Google e seus dados não são tratados como reais.

Configuração Google e smoke com conta real são adiados, deixando de bloquear a revisão demonstrativa da SPRINT 02. Nenhum aceite de uso produtivo é presumido. README/.env.example explicam a entrada com Demo 1 e Demo 2. PR #3 concentra esse ajuste; a SPRINT 03 ainda não estava autorizada nessa etapa.

Validação do ajuste demo: build e tipos das duas aplicações, lint e formatação; 7 testes unitários/HTTP/segurança, 4 cenários de integração e 15 E2E (12 de regressão OIDC/gestão e 3 de demo em desktop/tablet/mobile) passaram. Smoke adicional no entrypoint normal confirmou login sem credenciais Google e sessão isSynthetic=true; captura da página de entrada inspecionada. Nenhuma migration ou dependência nova foi necessária. Revisão/merge permanecem com o responsável técnico.

## Preparação da SPRINT 03 — 2026-11-18

Autorizado seguir para o planejamento de convites e página pública. PR #3 da 02 segue aberto, sem merge automático. Branch sprint/03-convites criada sobre a implementação da 02; dependência explícita até seu merge. [ADR-003](decisions/adr-003-invitations-consents.md) propõe resgate seguro, estados independentes, identidade e consentimentos demonstrativos, critérios e testes. Na preparação, código simulado, documentos demo e encerramento aguardavam revisão; nenhuma funcionalidade ou migration foi criada antes da aprovação subsequente.

## Implementação da SPRINT 03 — 2026-11-18

Responsável técnico aprovou seguir com o ADR-003: código simulado somente no demo, textos de aceite demonstrativos e retirada encerrando vínculo. Implementados convites de 48 horas, resgate único para sessão pública de 30 minutos, código de dez minutos/cinco tentativas, reemissão/revogação e mudança de destinatário segura. Aceites versionados e ativação atômicos; encerramento por capability distinta de sete dias, resgatada para sessão de 30 minutos, confirmação explícita, evidências append-only e recuperação por novo link do coach. Nenhuma autenticação real do aluno ou conexão Garmin é alegada.

Arquivos principais: modules/invitations, modules/consents, migration 20261118000100_invitations_consents, features/invitations, páginas /convite e /encerrar, perfil do aluno, testes de integração e E2E. PR #4 em sprint/03-convites depende do PR #3 ainda aberto; nenhum merge automático. Entrega aguarda revisão/aceite, sem declarar sprint concluída ou iniciar 04.

Validação final: build, typecheck, lint, Prettier e diff sem erros; sete testes unitários/HTTP/segurança, dez cenários de integração PostgreSQL e 21 E2E passaram (nove demo/convites e 12 regressões, em desktop/tablet/mobile). Testes cobrem resgate único, aceite versus revogação, concorrência de confirmação/encerramento, prazos/cinco tentativas, CSRF/origem, destinatário alterado, reemissão, FKs de tenant/aluno e retomada após verificação. Duas migrations aplicadas também em banco vazio temporário. Smoke pelo main normal, sem emissor OIDC de teste, confirmou login fictício, convite, aceites, encerramento e ausência de sessão de coach no browser público. Capturas dark/light e mobile inspecionadas; sem overflow ou erros de JavaScript no E2E.

Limitações/débitos: código e documentos são exemplos, não verificação de identidade/termos reais; recuperação depende de compartilhamento manual do coach; TTLs explícitos sem configuração extra; chave efêmera exige reemissão de códigos após reinício. Retenção/exclusão produtiva, serviço de e-mail e recuperação real ainda precisam de definição. PostgreSQL 17.7 temporário validado; Docker/WSL e ativação do CI continuam pendentes ambientais. Fonte/logo provisórios preservados. Próxima sprint sugerida: 04 (provider Garmin/mock e processamento), somente após revisão desta entrega e nova autorização.

## Merges confirmados e autorização da SPRINT 04

PR #3 mesclado em 2026-11-18 (93e1495) e PR #4 em 2026-11-18 (0854a73), após revisão/ação do responsável técnico. As seções anteriores registram o estado histórico de cada entrega; as SPRINTS 02 e 03 agora estão concluídas na main. Branch sprint/04-garmin criada dessa base. Usuário autorizou continuar até o fim da SPRINT 04, sem iniciar a 05. Decisões e trade-offs no [ADR-004](decisions/adr-004-garmin-processing.md).

## Entrega da SPRINT 04 — em revisão

ActivityProvider/GarminMockProvider, autorização pública após aceites com state de uso único/browser/prazo, credenciais cifradas e renovação com lease/versionamento, entrega mock assinada e inbox/job transacionais, worker pg-boss separado, envelope mínimo Activity sintético, deduplicação e revisões monotônicas. Retry transitório com backoff até cinco tentativas; falha permanente/revisão e redrive do dono; crash/lease e execução atrasada protegidos por fencing. Desconexão/retirada bloqueiam recebimento/publicação imediatamente e persistem revogação para processamento assíncrono. Falhas de revogação não reativam conexão/vínculo.

Recuperação após expiração: convite de finalidade Garmin para aluno já ativo, nova verificação demonstrativa, sem duplicar aceites ou reativar vínculo encerrado. Perfil/lista refletem estados Garmin; Configurações mostra integração e processamento. Ferramentas de simulação locais, erro/pendências e reprocessamento no perfil; sem histórico esportivo da 05 ou central da 09. pnpm garmin:setup prepara somente chaves locais no .env ignorado. pnpm dev inicia API/web/worker com build inicial único.

Principais arquivos: modules/garmin-connections, modules/activity-processing, worker.ts, migration 20261118000200_garmin_processing, features/garmin, /garmin/mock, /configuracoes, perfil/lista, testes e ADR-004. Nenhum endpoint/escopo/payload Garmin oficial foi inventado. Credenciais/aprovação/documentação autorizada ausentes; integração oficial continua desabilitada.

Pendências externas e limites: Google/e-mail/termos reais permanecem adiados, Docker/WSL e ativação do CI dependem do ambiente/credencial workflow. pg-boss tem schema gerenciado pela versão fixada e só é iniciado para mock local; política de deploy/migração produtiva deve ser definida ao habilitar integração oficial. Namespace e chaves devem permanecer estáveis; rotação requer estratégia aprovada para dados pendentes. Retenção/exclusão de metadados e payloads em falha exige política antes de dados reais. Sem GPS, séries, FIT, IA ou prescrição. Entrega aguarda revisão/aceite e merge, sem declaração de sprint concluída antes dessa aprovação.

Validação final da SPRINT 04: build, typecheck, lint, Prettier e diff passaram; nove testes unitários/HTTP/segurança e 21 cenários de integração PostgreSQL passaram. 24 E2E passaram (12 demo/convites/Garmin e 12 regressões) em desktop/tablet/mobile, incluindo novo link na mesma URL, recusa/autorização, recebimento assíncrono, duplicatas, retries, reconexão e retirada. Capturas dark/light e mobile inspecionadas. Três migrations e schema pg-boss validados em banco vazio. Smoke de pnpm dev normal confirmou API/worker separados, retry transitório em três tentativas, recebimento e disconnect/revogação; OpenAPI v0.4.0 conferida. PostgreSQL temporário 17.7 usado; sem alegar Compose ou Actions executados.

PR da entrega: [#5 — SPRINT 04: Garmin mock e processamento assíncrono seguro](https://github.com/pauloluccasdev/balduCore/pull/5), branch sprint/04-garmin para main, pronto para revisão. Nenhum merge ou início da SPRINT 05 executado.

## Autorização da SPRINT 05

PR #5 mesclado pelo responsável técnico em 2026-11-18 (2cd6f20). SPRINT 04 concluída na main. Autorizado seguir para atividades; branch sprint/05-atividades criada dessa base. Proposta de persistência de séries e importação em [ADR-005](decisions/adr-005-activities-fit.md), aguardando revisão das decisões novas antes da implementação dependente. A SPRINT 06 permanece não autorizada.

Atualização da decisão de parser na SPRINT 05: responsável técnico escolheu o SDK oficial @garmin/fitsdk após esclarecer manutenção, gratuidade e licença própria. Dependência fixada em 21.222.0; compatibilidade/leitura verificadas por testes sintéticos. Persistência de séries e fluxo de processamento/retenção do FIT continuam em revisão, sem migrations ou upload implementados.

Validação da preparação do SDK: build da API, 11 testes unitários/HTTP/segurança (incluindo dois cenários FIT com casos de leitura e corrupção) e lint/formatação passaram. A importação de produto, migrations e políticas de armazenamento continuam pendentes da revisão arquitetural solicitada.

## Implementação da SPRINT 05

PR #6 (preparação do SDK/alternativas) mergeado pelo responsável técnico em 2026-11-18 (299329e). Aprovação posterior das recomendações do ADR-005 recebida; branch sprint/05-atividades-implementacao criada dessa main para novo PR. Não reutilizar PR já mergeado. SPRINT 06 continua não autorizada.

Entregas para revisão: histórico autorizado e paginado, filtros, indicadores derivados dos registros disponíveis, resumo lateral, detalhe de métricas/splits/amostras, navegação pelo perfil/sidebar, estados vazios/erro, importação FIT de teste pelo SDK oficial com limites e thread isolada, staging/fila atômicos, publicação assíncrona, idempotência por coach/hash, cancelamento e isolamento por recurso. Amostras/splits em tabelas próprias e revisão mock atômica. Dados ausentes continuam null; nenhuma atividade é apresentada como sincronização Garmin oficial.

Arquivos principais: modules/activities, ActivityProcessing, schema/migration 20261118000300_activities_fit, páginas /atividades e /atividades/[id], features/activities, perfil, testes e ADR-005. Interface preserva tokens, sidebar, dark/light e organização das referências; gráficos/insights não são antecipados. Validação e PR registrados ao encerrar a revisão técnica. Sprint não declarada concluída antes do aceite do responsável técnico.

Limitações/débitos: FIT manual restrito ao demo local/arquivos sintéticos, uma sessão, 5 MiB/5 s/128 MiB, 20 mil amostras/2 mil splits; sem GPS/bruto. Retenção/exclusão produtiva e homologação de arquivos/dispositivos reais permanecem pendentes. Garmin oficial bloqueada por aprovação/documentação/credenciais; login fictício mantido. Docker/WSL, ativação do CI e fontes/logo originais continuam pendências herdadas. Próxima proposta: SPRINT 06, somente após revisão e nova autorização.

Validação da SPRINT 05: builds e tipos das duas aplicações, lint, Prettier e diff passaram; 16 testes unitários/HTTP/SDK, 25 cenários de integração PostgreSQL e 27 E2E passaram (12 fundação/alunos, 12 demo/convites/Garmin e 3 atividades/FIT), em desktop/tablet/mobile. FIT cobre integridade/CRC/truncamento/tamanho, multissessão, excesso de amostras, ordem/ausência de horário, unidades/zero/null. Integração cobre fila sem Garmin, replay/hash, FK e isolamento, lease/falha terminal, encerramento e substituição de detalhes por revisão. Capturas dark/light e detalhe responsivo inspecionadas; sem overflow ou erros JS no fluxo FIT. Quatro migrations e inicialização de fila/worker com Garmin desabilitada validadas também em banco vazio. PostgreSQL temporário 17.7; Compose/Actions não executados. Modelo de CI inativo atualizado com o comando da suíte FIT serial, sem relaxar quotas reais.

PR da implementação: [#7 — SPRINT 05: histórico de atividades e importação FIT oficial](https://github.com/pauloluccasdev/balduCore/pull/7), branch sprint/05-atividades-implementacao para main, pronto para revisão. Nenhum merge ou início da SPRINT 06 executado.

## Merge da SPRINT 05 e preparação da SPRINT 06

Responsável técnico confirmou merge e autorizou seguir. PR #7 mesclado em 2026-11-19 00:18:58 UTC (18/11 no horário de Brasília), commit 78eb10e. SPRINT 05 concluída na main. Branch sprint/06-analise-esportiva criada diretamente dessa origem, com árvore limpa.

Relidas as referências Análise esportiva dark/light e revisados modelo de amostras/splits, pipeline/fila e regras de autorização. [ADR-006](decisions/adr-006-sports-analysis.md) apresenta escopo, alternativas, persistência/execução, política de segmentos/qualidade, regras iniciais e critérios de aceitação. Propõe snapshot versionado de análise/eventos, worker existente, seleção sem interpolação e gráficos Recharts com validação de versão antes da instalação. AI Coach e feedback permanecem nas 07/08.

Preparação documental apenas: nenhuma migration, dependência ou funcionalidade da 06 implementada antes da revisão das decisões novas. Validar formatação/diff desta entrega; os testes da 05 não são apresentados como execução nova. Após aprovação, implementar a 06 nesta mesma branch e atualizar o PR, sem iniciar a 07.

## Implementação da SPRINT 06 — em revisão

Responsável técnico aprovou o ADR-006 e autorizou começar. Implementação na branch sprint/06-analise-esportiva e PR #8, inicialmente documental e atualizado para a entrega completa. SportsAnalysis/snapshot versionados, execução automática após publicação de mock/FIT, solicitação explícita para atividades antigas, status/retry/obsolescência e cancelamento. Regras determinísticas de variação de ritmo, FC/cadência entre splits elegíveis, com evidências, sem causalidade ou inferências clínicas.

Interface: entrada funcional na sidebar e por histórico/perfil, tela baseada nos PNGs dark/light, seis indicadores, gráficos sincronizados de ritmo/FC/cadência/elevação, marcadores de splits com eventos, seleção por gráfico/split/tempo/km, comparação de dois trechos, eventos paginados e painel contextual determinístico. Ausência de séries, distância inválida e processamento pendente têm estados explícitos. Recharts/React-is fixados e compatibilidade verificada localmente. AI Coach e feedback permanecem nas 07/08; SPRINT 07 não iniciada.

Arquivos centrais: modules/sports-analysis, ActivityProcessing/fit-processing, migration 20261118000400_sports_analysis, features/analysis, /analise-esportiva e /analise-esportiva/[id], testes/fixtures e ADR-006. Nenhuma tabela de evento independente, provider novo, microsserviço ou armazenamento bruto acrescentado. Validação final e limitações registradas ao concluir a revisão técnica; não declarar sprint concluída sem aceite.

Validação final da SPRINT 06: instalação frozen-lockfile/strict-peer-dependencies, builds e tipos das duas aplicações, lint, formatação e revisão do diff passaram. 23 testes unitários/HTTP/SDK, 29 cenários de integração PostgreSQL e 30 E2E passaram: 12 fundação/alunos, 12 demo/convites/Garmin e seis atividades/análise, em desktop/tablet/mobile. Cobertura nova: regras/limiares, bases temporais, zero/null/lacunas, agregação, resolução integral versus redução visual sincronizada, GET sem mutação, análise automática e idempotente, hash/revisão/obsolescência, lease expirado e crash na tentativa final, retirada durante cálculo, FK/isolamento e transação de enfileiramento. E2E valida upload até análise, clique direto no gráfico sem depender de hover, seleção de splits/km, comparação, evidências/marcadores e limpeza do contexto. Capturas dark/light inspecionadas, sem overflow/erros JS no fluxo de análise. Cinco migrations e inicialização de fila/worker validadas em banco vazio PostgreSQL 17.7; Docker Compose e Actions não executados.

Limitações/débitos: heurísticas demonstrativas fixas e sem calibração individual; ausência de interpolação e de eventos de pausa para inferir tempo em movimento; séries faltantes continuam faltantes. Marcadores identificam início do split e só a página atual de eventos. Snapshot preserva evidências, sem reconstruir séries antigas substituídas. Retenção/exclusão produtiva, quotas distribuídas, Garmin oficial, Google real, Docker/CI e assets originais permanecem pendências conhecidas. PR #8 atualizado para implementação; revisão e merge com o responsável técnico. Próxima proposta: SPRINT 07 (IA contextual), somente após aceite e nova autorização.

## Merge da SPRINT 06 e preparação da SPRINT 07

Responsável técnico confirmou merge e autorizou seguir. PR #8 mesclado em 2026-11-19 01:21:21 UTC (18/11 em Brasília), commit d47b4ff. SPRINT 06 concluída na main. Branch sprint/07-inteligencia-artificial criada dessa origem, sem alterações locais pendentes.

Usuário escolheu revisar provedores antes da escolha. [ADR-007](decisions/adr-007-ai-provider-grounding.md) compara OpenAI, Anthropic e Gemini com fontes oficiais, exemplos de custo e limites de interpretação dessa comparação. Propõe um adapter real + mock, contexto autorizado/evidências, AIRun/referências, fila AI separada no pg-boss existente, saída validada antes de exibição e controles de uso/custo. Fornecedor/modelo/SDK/orçamento não estão aprovados. Nenhuma instalação, migration, código de produto ou chamada de geração nesta preparação.

Plano após revisão: contexto e contrato/testes, persistência/fila/limites, AI Coach e Assistente independente, adapter escolhido e avaliação controlada. Sem agentes autônomos, banco vetorial, streaming não validado, feedback ou SPRINT 08. Formatação/diff documentais serão verificados; validação de produto da 06 permanece registro histórico, sem alegar execução nova.

## DT-IA-01 — IA adiada — 2026-11-19

Decisão do responsável técnico: deixar a IA como débito técnico e priorizar o restante do produto. A SPRINT 07 não está concluída: escolha de provedor/modelo/SDK, orçamento, contrato de dados, adapter/mock, contexto autorizado, persistência/fila, AI Coach, Assistente IA e avaliações ficam pendentes. O ADR-007 permanece uma proposta não aprovada; seus valores e alternativas devem ser revalidados na retomada. Nenhuma chamada externa, dependência ou funcionalidade de IA foi adicionada.

Próxima entrega proposta: SPRINT 08 — Feedback do treinador, sem depender da IA. Observações, decisões técnicas, autoria e histórico podem usar aluno/atividade e análises/eventos determinísticos existentes. Validação de insights gerados por IA fica dependente de DT-IA-01, sem criar insights fictícios para preencher esse fluxo. A implementação da 08 e decisões de persistência/edição dependem de aprovação do plano correspondente.

As SPRINTS 09 e 10 podem consumir eventos e análises determinísticas; indicadores de IA devem permanecer indisponíveis, sem contagens fictícias. Na 11, explicitar a ausência de IA no escopo do piloto; não declarar o MVP 1 integralmente entregue com a 07 pendente. Retomada de DT-IA-01 exige autorização, revisão do ADR-007, seleção do fornecedor/orçamento e testes de evidências, isolamento e falhas.

Validação desta alteração: documentação formatada e diff revisado; sem alteração de produto ou nova execução de testes de aplicação.

## Preparação da SPRINT 08 — 2026-11-19

Plano autorizado após o adiamento da IA. Proposta no [ADR-008](decisions/adr-008-coach-feedback.md): diário por atividade, revisões imutáveis, controle otimista, pontos de atenção e avaliação de eventos determinísticos com contexto versionado. Perfil do aluno agrega diários das atividades; notas sem atividade e validação de hipóteses de IA ficam fora desta proposta. Nenhuma funcionalidade ou migration implementada. Aprovação pendente para persistência, edição, limites e escopo detalhado.

Branch sprint/08-feedback-treinador criada após a documentação do adiamento da IA na branch da 07, cujo PR #9 ainda está aberto. O PR para main inclui essa base documental enquanto #9 não for mesclado; não depende de código de IA. Verificação desta preparação: formatação dos documentos e diff; sem novos testes de produto.

## Entrega da SPRINT 08 — em revisão — 2026-11-19

Responsável técnico aprovou o ADR-008 e autorizou implementar. Branch sprint/08-feedback-treinador; PR #10 para main. SPRINT 08 não é marcada concluída antes do aceite e merge. IA continua pendente como DT-IA-01; não há provider ou chamada externa de IA.

Implementado: diário único por atividade, análise da execução/observações/decisões, pontos por atividade inteira ou intervalo (metros/segundos decorridos), origem explícita do contexto e avaliação opcional dos eventos determinísticos reais. Revisões preservam autor, instante, revisão/hash de atividade e análise de referência; edição exige versão esperada, concorrência tem um vencedor e auditoria é atômica. Corpo validado até 64 KiB somente na rota PUT do diário; demais JSONs mantêm 16 KiB. Eventos e histórico são paginados.

UI contextual por atividade e análise, diários no perfil do aluno e listagem paginada própria; dark/light e desktop/tablet/mobile conforme referências. Estados de erro, salvamento, conflito e saída com alterações não salvas preservam o rascunho local. Recarregar exige confirmação se houver alterações. Contexto antigo fica identificado, exige confirmação explícita e retira pontos/avaliações antigos da edição nova. Não há criação automática de hipóteses ou sensações; feedback funciona sem análise concluída e sem IA.

Arquivos principais: apps/api/src/modules/coach-feedback, apps/api/prisma/migrations/20261119010000_coach_feedback, apps/api/src/feedback.integration.test.ts, apps/web/src/features/feedback, rotas atividades/[id]/feedback e alunos/[id]/feedback e tests/e2e/feedback.spec.ts. README e ADR-008 documentam operação e limitações.

Validação local: build, tipos, lint e formatação; 23 testes unitários e 35 testes de integração; 33 cenários E2E entre as suítes base, demo e atividades/análise/feedback nos três formatos. Integração cobre CSRF/autoria/isolamento, versões e replay, concorrência, campos/intervalos/eventos inválidos, contexto obsoleto, consentimento retirado, paginação, integridade relacional, limites HTTP/UTF-8 e rollback real após falha de auditoria. E2E cobre salvar/reabrir, revisão histórica, erro controlado sem perda de texto, conflito com outra sessão, isolamento e responsividade. Cenários de feedback revalidados após a revisão visual nos três formatos, com navegação por teclado, aviso de saída e navegador em America/Sao_Paulo; datas do diário são explicitamente UTC para hidratação consistente. Capturas dark/light inspecionadas. Seis migrations aplicadas também em banco novo temporário, removido após validação. PostgreSQL 17.7 local temporário; sem execução de Docker Compose ou GitHub Actions.

Limitações/débitos: IA/validação de hipóteses em DT-IA-01, integração Garmin oficial e login Google real continuam adiados; retenção/exclusão produtiva pendem de política aprovada. Histórico é somente leitura pela UI/API, não uma garantia contra alteração por administrador direto do banco. Sem exclusão, notas gerais desvinculadas de atividade, anexos ou compartilhamento com aluno. Não adiciona prescrição, monitoramento ou dashboard consolidado.

Próxima sprint sugerida: 09 — Central de Monitoramento, somente após revisão da 08 e autorização do plano correspondente. PR #9 permanece aberto com a base documental do adiamento da IA; PR #10 inclui essa base até o merge de #9, sem qualquer dependência de código de IA.

## Merge da SPRINT 08 e preparação da SPRINT 09 — 2026-11-19

Responsável técnico confirmou merge e autorizou seguir. PR #10 mesclado em 19/11/2026 às 15:51:51 UTC (12:51:51 em Brasília), commit e93b9af5f839545d47c69d99aa6c5f450fc254d6. Branch sprint/09-central-monitoramento criada diretamente de origin/main, com workspace limpo. SPRINT 08 concluída; registros anteriores de revisão descrevem a entrega antes desse aceite.

[ADR-009](decisions/adr-009-monitoring.md) propõe projeção MonitoringEvent no PostgreSQL, atualização transacional junto às fontes, deduplicação, leitura versionada, conciliação explícita em lotes e consulta autorizada. Compara com projeção calculada sob demanda e nova fila/outbox. Central abrange atividades, análises determinísticas, eventos agrupados, falhas terminais e ausência de feedback significativo na revisão atual; IA continua DT-IA-01.

Decisões pendentes: aprovar persistência transacional/impacto nos produtores e recuperação, regra de “sem feedback nesta revisão”, marcação independente de resolução, limites de consulta e reconstrução explícita do histórico existente. Sem nova dependência, migration ou funcionalidade de produto nesta preparação. Validação documental: Prettier e diff; não houve nova execução dos testes de produto citados na entrega anterior.

## Entrega da SPRINT 09 — em revisão — 2026-11-19

Responsável técnico aprovou o ADR-009 e autorizou implementar. Branch sprint/09-central-monitoramento; PR #11 para main. SPRINT 09 não está marcada concluída antes do aceite e merge; SPRINTS 10–11 continuam não autorizadas.

Implementado: Central de Monitoramento /monitoramento ativa na sidebar; projeção persistida com deduplicação, FKs tipadas, versões e leitura independente de resolução. Atividades, análises e eventos determinísticos agrupados, ausência de feedback significativo na revisão atual e falhas operacionais terminais alimentam a lista. Retentativas não criam aviso por tentativa; recuperação resolve e execução antiga não reabre alerta atual. Feedback salvo resolve sua pendência, limpar conteúdo/contexto novo pode reabrir conforme análise atual. Não há insight fictício ou chamada de IA.

Filtros por aluno/categoria/período UTC/leitura/estado, resumo no mesmo escopo e paginação de 20 itens. Consulta e marcação revalidam recursos, vínculo/aceites e contexto da fonte; a projeção nunca concede acesso por si. GET não escreve e marcar não muda posição temporal. Interface dark/light responsiva, links para aluno/atividade/análise/diário/conexão, atualização manual e erros/conflitos explícitos. Busca auxiliar de alunos só retorna recursos ainda autorizados.

CLI de conciliação no maintenance, com coach/tipo/limite explícitos, cursor e lotes de até 100, permite projetar fontes existentes sem varredura automática ou dados inventados. Visita repetida preserva leitura/ordenação. Dados anteriores sem horário confiável de falha são identificados pela data da reconstrução. Não executar conciliação global ou expurgo automático.

Arquivos principais: apps/api/src/modules/monitoring, migration 20261119020000_monitoring, hooks em activity-processing/activities/sports-analysis/coach-feedback/garmin-connections, scripts/maintenance.ts, apps/web/src/features/monitoring, rota monitoramento, sidebar e tests/e2e/monitoring.spec.ts. Sem dependências novas; teste E2E dedicado em playwright.monitoring.config.ts preserva rate limiting real. Template CI inativo atualizado, sem alegar execução de Actions.

Validação: build das aplicações, tipos, lint e formatação/diff; 25 unitários e 41 integração, incluindo seis cenários de monitoramento com fronteiras de dia UTC em sessão PostgreSQL America/Sao_Paulo, rollback real de publicação/feedback, isolamento e fontes obsoletas, leitura idempotente, pendência resolvida/reaberta, paginação, integridade e reconciliação. 36 E2E (12 base, 12 demo, 9 atividades/análise/feedback e 3 monitoramento), cobrindo três formatos e capturas dark/light inspecionadas. Sete migrations aplicadas em banco existente e em banco novo temporário. PostgreSQL 17.7 local; Docker/WSL e GitHub Actions continuam limitações ambientais herdadas.

Limitações/débitos: atualização manual, sem push ou envio externo; dashboard consolidado fica na 10; IA em DT-IA-01, Google real e Garmin oficial continuam adiados/bloqueados. Backfill não recupera transições transitórias sobrescritas; retenção/exclusão e escala da projeção requerem política/medição antes de produção. A transação da fonte inclui a projeção: falha nessa escrita desfaz publicação e usa o retry existente, trade-off aprovado.

Próxima sprint sugerida: 10 — Dashboard consolidado, após aceite/merge da 09 e autorização do plano correspondente. Nenhuma implementação da 10 iniciada.

## Merge da SPRINT 09 e preparação da SPRINT 10 — 2026-11-19

Responsável técnico confirmou merge e autorizou seguir. PR #11 mesclado em 19/11/2026 às 20:45:55 UTC (17:45:55 em Brasília), commit fea105962bc2b326989e51df1f0d5a82aa0d0c71. Branch sprint/10-dashboard-consolidado criada diretamente de origin/main com workspace limpo. SPRINT 09 concluída; os registros anteriores de revisão descrevem a entrega antes desse aceite.

[ADR-010](decisions/adr-010-dashboard.md) propõe GET /dashboard com agregações autorizadas no PostgreSQL, snapshot consistente e nenhuma tabela/cache adicional. Define fotografia cadastral, conexão local, atividades por início UTC, volume com cobertura de dados, atividades com eventos atuais e pendências operacionais segundo o recorte da central. Prévia limitada não limita os totais. Card de insights preserva espaço visual e informa IA adiada, sem fixtures; planejamento segue MVP 2.

Decisões pendentes: aprovar endpoint consolidado, definições/escopos dos indicadores, limites de prévias, indisponibilidade derivada e estado visual de IA. Nenhuma implementação de produto, instalação ou migration nesta preparação. Referências Dashboard dark/light reinspecionadas; Prettier e diff documentais verificados. Testes de produto não foram executados novamente nesta etapa.

## Entrega da SPRINT 10 — em revisão — 2026-11-19

ADR-010 aprovado pelo responsável técnico; implementação na branch sprint/10-dashboard-consolidado, PR #12 para main. Dashboard substitui fixtures por snapshot autorizado do PostgreSQL: cadastros/vínculos, conexão local, atividades recentes, volume por modalidade/proveniência, eventos determinísticos atuais e pendências operacionais. Sem tabelas, migrations ou dependências novas. SPRINT 10 aguarda aceite/merge e SPRINT 11 não foi iniciada.

DashboardModule usa transação Repeatable Read, totais independentes das prévias e validação integral de análises em lotes de 100. Elegibilidade compartilhada com atividades/conexão evita divergência de consentimentos; pendências reutilizam a consulta autorizada da central. Null/zero, cobertura, revisão/hash/algoritmo atuais e indisponibilidade derivada são explícitos. Interface mantém referências dark/light, filtros UTC, ações contextuais e atualização manual com aviso de snapshot antigo em falha.

Arquivos principais: apps/api/src/modules/dashboard, garmin-connections/eligibility.ts, apps/web/src/features/dashboard, página inicial e passagem de filtros no índice de análise, testes dashboard unitários/integração/E2E e playwright.dashboard.config.ts. Removido demo-data.ts sem consumidores. IA adiada como DT-IA-01 e planejamento futuro claramente identificados; nenhuma interpretação fictícia ou chamada a fornecedor.

Limitações: leitura sob demanda sem cache/push; consultas e validação integral precisarão ser medidas com volume produtivo antes de otimizações. Garmin oficial, Google real, IA e políticas de retenção/exclusão seguem pendentes. Docker e GitHub Actions não executados neste ambiente; template de CI permanece inativo. Próxima sprint sugerida: 11 — preparação do piloto, somente após revisão desta entrega e autorização do plano.

Validação da SPRINT 10: builds da API/web, validação de tipos, lint, Prettier e revisão do diff passaram. 26 testes unitários e 47 de integração PostgreSQL passaram; cobrem totais completos, null/zero, proveniência, A/B, retirada, GET sem efeitos de negócio, análise inválida/obsoleta, fronteiras UTC em sessão America/Sao_Paulo e 106 análises além do primeiro lote. 39 E2E passaram: 12 fundação/alunos, 12 demo/convites/Garmin, nove atividades/análise/feedback, três monitoramento e três dashboard, nos formatos desktop/tablet/mobile. Capturas dark/light verificadas. Execução com PostgreSQL 17.7 local; Docker e GitHub Actions não executados. Não houve nova migration.

## Merge da SPRINT 10 e preparação da SPRINT 11 — 2026-11-19

Responsável técnico confirmou merge e autorizou continuar. PR #12 mesclado em 19/11/2026 às 22:38:08 UTC (19:38:08 em Brasília), commit a5fa5c002d5f438f56719b7c7561ef126e738ae1. Branch sprint/11-qualidade-piloto criada diretamente de origin/main com workspace limpo. SPRINT 10 concluída; registros anteriores descrevem a entrega antes do aceite.

[ADR-011](decisions/adr-011-pilot-readiness.md) propõe revisão de segurança/autorização, UX/acessibilidade, erros/observabilidade, medição delimitada, migrations em banco vazio, backup/restauração isolados e checklist de operação. Recomenda piloto técnico local sintético; piloto externo real requer outro gate, pois Google real, Garmin oficial, verificação/textos reais e retenção continuam pendentes. IA permanece DT-IA-01; não declarar todo o MVP 1 entregue.

Decisões para aprovação: alcance local/sintético desta entrega e ativação do CI no GitHub Actions (execução e consumo de quota em PR/push). Não habilitar serviços externos, deploy, dados reais ou expurgo automático. Preparação documental sem alteração de produto, dependência ou migration; validação de formatação/diff apenas, sem apresentar os testes da 10 como execução nova. Após aprovação, implementar o plano nesta branch e atualizar o mesmo PR.

## Entrega da SPRINT 11 — em revisão — 2026-11-19

Responsável técnico aprovou piloto local sintético e ativação do CI. Implementação na branch sprint/11-qualidade-piloto e PR #13, sem deploy, fornecedor, dependência ou migration novos. Não marcar sprint concluída antes do aceite; MVP 1 integral permanece incompleto pela IA DT-IA-01 e pelos bloqueios para dados reais.

Criado ensaio pnpm db:recovery:drill: admin local explícito, bancos source/restore aleatórios criados pelo próprio processo, migrations em banco vazio, dataset sintético de 200 atividades/análises, dump/restore, fingerprint integral public/pgboss, canário cifrado/chave externa, leitura Prisma/dashboard e retomada de uma tarefa de prova de fila. Guardas testadas impedem produção/destino externo/remoção de banco alheio. Limpeza no finally; sem dump no Git. Medições delimitadas de serviços sem HTTP: dashboard mediana 105 ms, atividades 26 ms, análise 17 ms; sem SLA ou extrapolação para carga real.

Revisão de autorização/CSRF/entradas/retirada e testes existentes; reforço de teste de logs/JSON malformado sem expor cabeçalhos/cookies/corpo/URL. Correção de acessibilidade: skip link com destino focável nas telas protegidas e tabelas largas com regiões nomeadas e foco para scroll por teclado. Layout/temas preservados. Runbook e evidências em [operação do piloto](operations/pilot.md), com startup/parada, sinais API/banco/worker/fila, recuperação, limites e gate de produção.

CI autorizado, mas GitHub recusou push de .github/workflows/ci.yml por OAuth App sem escopo workflow. Template atualizado permanece em infra/github-actions-ci.yml, com recuperação, peers estritos, cliente PostgreSQL 17 e suites sequenciais; sem upload de traces/capabilities. Actions não executado, Docker indisponível na distro WSL. Esse bloqueio não é tratado como execução bem-sucedida. Ativar com credencial autorizada via PR, sem merge direto.

Pendências: aceite do PR, credencial de workflow/execução de CI, Google/identidade reais, Garmin oficial, políticas de dados/retenção/exclusão e retomada explícita da IA. Não iniciar MVP 2 ou ampliar o piloto automaticamente. Detalhes dos checks executados registrados no relatório de operação ao concluir a verificação.

Validação local da SPRINT 11: instalação congelada/peers estritos, build API/web, tipos, lint, formatação e diff passaram; 27 testes unitários/HTTP/SDK, 47 de integração PostgreSQL e 39 E2E (12 base, 12 demo, nove atividades/análise/feedback, três central, três dashboard) passaram nos três formatos. Recuperação isolada com sete migrations, 38 tabelas/427 linhas, fingerprint idêntico, canário cifrado e tarefa de fila retomada passou; bancos/dumps próprios removidos. Capturas dark/light e interações por teclado verificadas. Docker/Actions continuam não executados pelos bloqueios registrados. Aceite/merge pendentes no PR #13.

## Merge da SPRINT 11 e revisão do piloto local — 2026-11-19

Responsável técnico confirmou merge e escolheu revisar/testar o piloto local antes de retomar IA ou integrações reais. PR #13 mesclado em 19/11/2026 às 23:26:15 UTC (20:26:15 em Brasília), commit 6eb866550e1a56e91e9e46c4b117c7f4e40928e7. SPRINT 11 concluída no alcance técnico local aprovado, com pendência explícita de CI. O MVP 1 integral não está concluído: IA DT-IA-01 e condições para dados reais continuam pendentes.

Branch sprint/11-validacao-piloto criada da main para registrar aceite, preparar execução local e organizar revisão manual. Não é SPRINT 12 nem autorização de MVP 2. Próximo passo aprovado: executar o piloto com login fictício, banco/API/web/worker locais e dados sintéticos; registrar problemas encontrados para priorização. Sem fornecedor, dependência, migration ou funcionalidade nova.

Achado na revisão do piloto: seletor de modalidade no dashboard ultrapassava 390 px de viewport sem filtro. Correção CSS mínima e verificação de overflow reforçada para usar clientWidth, evitando falso negativo com innerWidth móvel. Nenhuma mudança arquitetural ou de domínio; resultado da revalidação registrado no runbook.

Validação da revisão: build API/web, migrations sem pendências, lint/formatação/diff e 15 E2E pertinentes (12 base/alunos + três dashboard) passaram. Smoke no banco local: 18 visitas (seis páginas × três viewports), readiness 200, login/logout fictícios, sem overflow/erro JS, sem criar/remover alunos ou atividades. Ambiente local deixado ativo para revisão manual. Histórico dos checks completos da 11 não foi apresentado como execução nova.

## Correções do piloto autorizadas — FIT e data mock — 2026-12-21

Responsável técnico autorizou criar branch e corrigir os dois achados do Agent Browser. Branch sprint/11-correcoes-fit-mock criada diretamente de origin/main; na ocasião, o PR #14 permanecia separado e aberto; ambos já estão mesclados, conforme o resumo atual. Não constitui SPRINT 12, retomada de IA ou ampliação para dados reais.

Causa FIT reproduzida em node --watch: WATCH_REPORT_DEPENDENCIES faz o loader emitir mensagens watch:import pelo parentPort; o decoder tratava a primeira como resultado e encerrava a thread. A thread agora recebe cópia do ambiente sem essa sinalização interna. Mantidos SDK oficial, integridade/estrutura, timeout, heap, limites e isolamento. Teste em subprocesso real --watch cobre arquivo válido e CRC inválido.

Nova simulação ancora início 30 minutos antes da primeira simulação, dentro do material mock já cifrado da geração. Replays, concorrência, revisões e refresh mantêm a mesma data. Atividades legadas conservam sua data para não reescrever histórico nem introduzir colisão de revisão/hash; não há backfill silencioso. Sem dependência, migration ou contrato Garmin oficial novo.

Validação: 28 testes unitários/HTTP/SDK, 50 integração PostgreSQL e tipos/lint/formatação aprovados. Três novos cenários de integração cobrem data recente/duplicatas concorrentes/revisões, histórico legado e refresh em andamento. Fixture da central atualizada para metadados de publicação atuais: dois testes antigos dependiam de createdAt/updatedAt fixados em novembro e ficavam fora do filtro de 30 dias em dezembro; não alterado comportamento da central.

Agent Browser em pnpm dev: novo aluno fictício, aceites, mock, upload de FIT detalhado, publicação em uma tentativa, 44 amostras/dois splits, quatro gráficos e comparação de 0–1 km com 1–2 km (diferença 30 s/km). Dashboard padrão de 30 dias mostra atividade mock e FIT com datas recentes. Não houve repetição das suites Playwright de 39 E2E nesta correção; evidência de navegador é do Agent Browser no piloto em execução. PR #15 mesclado em 21/12/2026 às 17:58:23 UTC; correções disponíveis na main.

## Atualização do PR #14 após merge do PR #15 — 2026-12-21

Main incorporada à branch sprint/11-validacao-piloto para resolver conflitos documentais em docs/operations/pilot.md e docs/roadmap.md. Preservados os registros da revisão móvel e das correções FIT/mock, sem substituir um histórico pelo outro. Código da API permanece idêntico à main; correção CSS e testes de overflow do PR #14 permanecem os mesmos. Atualização somente da branch do PR, sem merge direto em main.

## Encerramento da revisão e atualização de pendências — 2026-12-21

PR #14 mesclado pelo responsável técnico, commit 2ec493a898137b3818d3b97b80d3c5f4fb4b84d7. PR #15 também mesclado, commit d187dd38a028daa8c28fa4d1b3ade3d12af87adf. Atualizados README, resumo operacional e pendências acima, sem código de produto, dependências ou migrations. Nenhuma nova sprint iniciada.

## SPRINT 12 proposta — TrainingPeaks e planejamento para vários alunos

Estado: discovery autorizado e documentação em revisão; implementação de domínio/migration ainda não iniciada. Branch sprint/12-trainingpeaks-planejamento criada de origin/main em worktree separado, preservando a aplicação local e os PRs #16/#17. O usuário pediu leitura e criação na mesma etapa, seleção explícita dos alunos e aproveitamento conjunto de Garmin/TrainingPeaks. Isso antecipa somente a parte delimitada de planejamento descrita no ADR-013; não abre todo o MVP 2.

Entregas propostas: catálogo mínimo de atletas externos com busca/seleção; criar ou associar aluno local mediante confirmação; aceites/seleção/estado das fontes independentes; resultados normalizados e duplicidade tratada; editor mínimo de treino estruturado versionado; atribuição para vários alunos com prévia individual; publicação pelo provider e conferência por destinatário; falha parcial/reconciliação sem retries cegos. Sem geração de treinos por IA, novo microsserviço, cobrança, biblioteca avançada ou envio Garmin.

Checkpoints da mesma entrega: (A) prova sintética de leitura e publicação com conteúdo/destino revisados; (B) domínio e implementação após revisão do [ADR-013](decisions/adr-013-trainingpeaks-planning.md); (C) testes integrados e aceite do responsável técnico. Nenhum checkpoint é automaticamente marcado concluído. Fluxos e testes em [TrainingPeaks](integrations/trainingpeaks.md).

Achados: acesso autenticado à conta de treinador, calendário/biblioteca e atleta de exemplo comprovados. Nenhum treino criado/publicado nem dados importados. Activity ainda tem FK GarminConnection e filtros garmin_mock/manual_fit; expansão exige migration e regressões de Garmin/FIT/análise/feedback/dashboard. Credenciais de teste ficaram no .env ignorado da pasta original, sem cópia para o worktree ou Git.

Pendências: aprovar cadastro único/associações, registros de fonte/correlação, versão imutável/atribuição e execução serializada por conexão; confirmar permissões para automação, ciclo de consentimento por fonte, contrato efetivo da interface e operação das sessões. Não declarar API oficial, criação em lote, sincronização completa ou operação com dados reais como entregues. Validação desta preparação é documental; testes de produto anteriores não são apresentados como nova execução.

## Reformulação visual autorizada — 2026-12-26

Responsável técnico solicitou reformular o design system a partir de nova referência e confirmou manter vermelho #EF3338. Branch sprint/11-design-system criada de origin/main, independente do PR documental #16. Não é início automático de nova sprint funcional, retomada de IA ou implementação de autenticação.

Tokens, controles, superfícies, sidebar e estados visuais atualizados no CSS compartilhado. Referência preservada e regras em [design system](design/design-system.md). Dark/light e layout responsivo mantidos; nenhuma dependência, migration ou mudança de negócio. Entrega permanece em revisão visual, sem declarar aceite. Validação: build frontend, typecheck web, lint, formatação e diff passaram. Agent Browser: 48 visitas em dark/light e desktop/tablet/mobile conforme matriz do design system, sem overflow; gráficos, menu móvel, filtro e foco verificados. Sem erros de página nessa sessão. Suites de domínio/API não repetidas para CSS; aceite visual pendente.

## Consolidação dos PRs #16, #17 e #18 — 2026-12-26

A pedido do responsável técnico, as três frentes foram reunidas na branch sprint/12-trainingpeaks-planejamento e no PR #18, com destino main. Os PRs #16 e #17 passam a ser substituídos por essa entrega única; suas referências anteriores neste documento preservam o histórico. Nenhum merge direto em main foi realizado.

Escopo consolidado: pendências e plano de login local/e-mail via relay Lucx Tech (ADR-012), redesign grafite/vermelho com navegação original preservada, e proposta TrainingPeaks/seleção de alunos/treinos em lote (ADR-013). A simplificação de telas foi desfeita e não integra o resultado. As implementações futuras de autenticação, envio e TrainingPeaks não se tornam concluídas ou aprovadas por essa consolidação.

Conflitos limitados ao roadmap foram resolvidos conservando os registros das três frentes. Código da aplicação comparado e confirmado idêntico ao PR #17 após a reversão. Ancestralidade das três frentes, formatação dos documentos, links locais e diff verificados; testes históricos não foram apresentados como nova execução.

## Relay Lucx Tech autorizado — 2026-12-26

Transporte concreto adicionado ao BalduCore no PR consolidado #18 e rota dedicada preparada no [PR #1 do repositório Lucx Tech](https://github.com/pauloluccasdev/lucxtech/pull/1). Os projetos são distintos: a rota exige PR/deploy naquele repositório, sem tocar no relay Liora. Sem dependência ou migration nova. EMAIL_PROVIDER permanece disabled e convites ainda não chamam o transporte; nenhuma mensagem externa enviada.

33 testes unitários/HTTP/SDK do BalduCore e oito do relay passaram; build/tipos da Lucx Tech verificados. Banco/E2E não repetidos para esse transporte. Segredo compartilhado dedicado preparado apenas nos arquivos locais ignorados, sem cópia de SMTP ao BalduCore. Configuração remota não verificada porque a conexão Vercel exige reautenticação. Publicação/configuração e integração do convite com intenção/expiração/revogação continuam pendentes. Ver [e-mail](integrations/email.md).

## Base local limpa — 2026-12-26

Limpeza dos dados de demonstração autorizada e executada no banco operacional local, sem alterar código/schema: 2 alunos e 3 atividades sintéticas removidos com dependências e jobs relacionados, após cópia integral do banco e verificação de escopo. Resultado: zero alunos/atividades; configurações, credenciais e auditoria preservadas. GARMIN_PROVIDER local desabilitado para impedir novas simulações pela integração. Contas de acesso demo permanecem até implementação do login real. Evidência e recuperação em [operação do piloto](operations/pilot.md#limpeza-operacional-autorizada--2026-12-26). Não representa ativação das integrações reais.

## Login por e-mail/senha autorizado — 2026-12-26

Solicitado retirar as contas fictícias para o próprio responsável criar uma conta de teste; login/senha autorizados. Implementados LocalCredential/Argon2id, entrada/saída com sessões e CSRF existentes, limites por IP/identificador e primeiro cadastro exclusivamente local, transacional e de uso único. UI mantém o design aprovado; modo local não mostra botões demo/Google. Histórico/ownership de demo/OIDC não é reaproveitado por e-mail coincidente.

Duas contas fictícias operacionais removidas após backup integral verificado, sem dados esportivos associados. Ambiente local usa AUTH_MODE=local e primeira configuração habilitada; usuário define sua própria senha, sem conta gerada pelo agente. O deploy/migration não apaga contas automaticamente. Registro operacional em [piloto](operations/pilot.md#login-local-e-retirada-das-contas-fictícias--2026-12-26); decisões no ADR-012.

Validação: 35 testes unitários, 51 de integração e um E2E cobrindo cadastro/entrada/saída em desktop, tablet e celular passaram; migration em banco existente e vazio, builds, tipos, lint, formatação e diff verificados. Alteração fica no PR consolidado #18 para revisão, sem merge em main e sem nova sprint declarada concluída. Recuperação de senha, provisionamento produtivo, convites por e-mail, IA e integrações esportivas reais permanecem pendentes.

## Garmin Personal — preparação para validação individual, 2026-12-26

Responsável solicitou uso da própria credencial pessoal enquanto aguarda liberação Developer/Business. Contrato público Personal/Swagger inspecionado e [ADR-014](decisions/adr-014-garmin-personal-development.md) preparado com alternativas e recorte recomendado: leitura somente do titular em ambiente local, proveniência real, lote assíncrono limitado pela fila existente, idempotência e acesso pessoal explícito. Não habilita outros alunos, produção ou publicação de treinos.

Antes de implementar schema/política: aprovar PersonalDataAccess e autorização restrita ao titular; identificar tipo de credencial e configurá-la privadamente. Aceites demonstrativos atuais não serão apresentados como autorização para dados reais. Nenhum provider pessoal, migration ou chamada autenticada entregue nesta preparação; Business continua dependência externa.

## Garmin Personal implementada para revisão — 26/12/2026

ADR-014 aprovado pelo responsável antes da implementação. Provider oficial pessoal, chave privada reutilizada do Diazen, conta titular local fixa, PersonalDataAccess separado dos aceites demonstrativos, conexão/retirada, sincronização assíncrona de até 20 resumos recentes, normalização mínima, origem real e idempotência implementados. Autorização Prisma/SQL permanece equivalente, com revalidação no worker e bloqueio de publicação tardia. Sem SDK/API não oficial, senha Garmin, importação simulada no operacional, novo serviço ou dependência adicional.

Token/perfil reais aceitos pela Garmin, sem importar atividades automaticamente pelo agente. Titular confirma o uso próprio em Configurações antes de sincronizar. Backup anterior à migration, aplicação em banco existente/vazio e configuração local registrados na [operação](operations/pilot.md#garmin-personal-local--26122026). Ambiente disponível em localhost:3002, worker online; Business segue aguardando liberação já solicitada.

Validação: 40 unitários, 53 de integração e dois E2E passaram; builds, tipos, lint, formatação e diff verificados. Uso pessoal/local, limitado a resumos e lote recente. Histórico completo/curvas/FIT, exclusão definitiva automatizada, jornada Business de alunos, e-mail de convites, IA e TrainingPeaks real continuam pendentes. Entrega no PR consolidado #18, sem merge ou próxima sprint automática.

## Correção de fluxo Garmin — aluno distinto do treinador, 26/12/2026

Instrução do responsável corrigiu a interpretação anterior: Arthur é treinador; a Garmin do responsável deve representar seu cadastro como aluno. Conexão/sincronização movidas para Convite e conexão Garmin no perfil do aluno. Configurações mostra somente atalho. Backend exige aluno já cadastrado do treinador e impede reassociação posterior; não cria Athlete com dados do Coach. Confirmação local versionada, mesmo provider/modelo/fila, sem migration ou movimentação de históricos.

O piloto não envia e-mail/convite nem simula sua entrega. A chave privada já configurada conecta exclusivamente o aluno confirmado pelo titular durante o teste local; Business continua pendente. Operação e limites no ADR-014/runbook. 40 unitários, 53 de integração e dois E2E passaram; builds/tipos/lint/formatação/diff verificados. Alteração segue no PR consolidado #18, sem merge ou conclusão automática de sprint.

### Revisão visual local — Baldu Insights v3

Referência HTML fornecida pelo responsável aplicada ao shell, tipografia, superfícies, controles e login, preservando as melhorias de interação solicitadas. Ver [design system](design/design-system.md). Build/typecheck/lint pertinente e dois E2E visuais/interativos passaram, com matriz desktop/tablet/mobile e dark/light. Regressão ampliada anterior ainda pendente. Alterações exclusivamente locais, sem commit/push por instrução explícita; sem conclusão de sprint ou aprovação estética presumida.

Piloto Garmin Personal: leitura do original sob demanda na análise implementada localmente. Validada na corrida de teste com amostras reais e voltas, sem upload manual.

## Prioridades aprovadas para acompanhamento de alunos

1. Convite por e-mail, vínculo e autorização individual via Garmin Business Activity API, processamento push idempotente e notificação ao treinador. A credencial Starter está aprovada. O retorno publicado é de teste. Validar o contrato no portal antes de implementar a troca de tokens e a entrega push. Homologação depende de backend, worker, banco e relay acessíveis.
2. Comparação por aluno, período e modalidade com acesso às evidências de cada treino. Primeira entrega na ficha do aluno com duração, distância, ritmo e FC média das sessões disponíveis.
4. Sono e passos mediante Health API e autorização específica. Planejamento opcional no BalduCore com Training API, começando por uma prescrição individual revisada e confirmação no calendário. O treinador pode manter seu planejamento externo.

Assistente de IA adiado pelo responsável. A sequência mantém a integração com TrainingPeaks fora do caminho necessário para receber atividades da Garmin. Nenhuma sprint declarada concluída.

Etapa do ponto 1 implementada: emissão do convite de acompanhamento via relay, revisão e aceite público, encerramento pelo titular. OAuth Business, recebimento push e validação com um atleta autorizado permanecem pendentes. Especificação pública do OAuth consultada: https://developerportal.garmin.com/sites/default/files/OAuth2PKCE.pdf.

OAuth Business implementado no fluxo de convite por e-mail e testado com transporte simulado: autorização individual, troca PKCE, consulta de identidade/permissões e vínculo ao aluno. Pendente homologação no ambiente público e integração do contrato Push/Activity Files.

### Garmin Business — atividades, acompanhamento diário e prescrição individual

O receptor oficial, a importação de resumos e FIT, o histórico de sono e passos e o envio opcional de treinos por tempo estão implementados para homologação. A comparação por aluno continua disponível na ficha. A entrega usa as permissões de cada aluno e o planejamento externo continua opcional. Operação, configuração no portal e limites estão em [Garmin](integrations/garmin.md). Pendentes a homologação com aluno autorizado e a confirmação dos produtos Health e Training no portal. IA segue adiada.

A transição do piloto para a Garmin oficial inclui um início guiado no dashboard, acesso ao convite logo após o cadastro do aluno e estados distintos para falta de atividades e busca sem resultados. Configurações apresenta a disponibilidade da integração no ambiente.

### 29/12/2026 — Piloto local do assistente contextual

Sprint 07 retomada para revisão do treinador. No ambiente de desenvolvimento, abrir a análise de uma atividade, expandir o Assistente do treinador e escolher corrida fictícia e pergunta. As alternativas cobrem ritmo das voltas e frequência cardíaca, incluindo ausência de parciais. O modo simulado permite testar sem custo; o modo OpenAI exige chave e modelo configurados no backend. Escopo e limites registrados no ADR-007. Sprint em andamento.

No perfil do aluno, a aba Importações do ambiente local aceita uma atividade FIT ou TCX por arquivo (até 5 MiB). O worker registra origem manual e preserva a distinção entre arquivos reais e registros sintéticos históricos. O modo demo continua aceitando FIT de teste. O leitor TCX coleta métricas de sessão, voltas e amostras disponíveis e descarta coordenadas e identificadores de dispositivo. O piloto de IA continua usando exclusivamente seus exemplos fictícios.

### Sprint 07 — tela Assistente IA em revisão
A rota do treinador reúne investigação semanal com métricas calculadas localmente e rascunho de semana-base de corrida para vários alunos. A seleção de treino abre voltas, agenda e cobertura de sono. O treinador revisa conflitos e confirma as sessões individualizadas antes do envio pela integração Garmin existente. O rascunho dura enquanto a tela está aberta. Esta etapa não envia métricas reais à OpenAI. Estresse, interpretação generativa de dados reais e importação de planilhas de grupo dependem de etapas posteriores.

Atualização de escopo: o Assistente IA abre diretamente no painel individual do aluno. O planejamento semanal em grupo foi retirado dessa tela.

### Sprint 07 · acompanhamento do treinador (em revisão)

A fila de revisão abre o painel do aluno. A interface usa novamente o design Baldu Insights v3. O piloto externo segue o escopo de dados do ADR 007.

O dashboard e a página Assistente IA compartilham a conversa sobre uma
atividade. O treinador escolhe entre os cinco treinos recentes do filtro e
abre o painel semanal para aprofundar a revisão. A leitura local consulta o
resumo e até cem voltas da sessão. O piloto OpenAI usa os temas autorizados
do ADR 007 em desenvolvimento. Ao trocar de treino, o chat recupera as consultas daquela atividade.

### Sprint 07 · histórico de consultas (em revisão)

O dashboard, o Assistente IA e a Análise Esportiva compartilham as perguntas
respondidas por treino. No perfil do aluno, Histórico IA resume os temas,
mostra a última resposta e o número de perguntas em uma única conversa por treino. O treinador pode retomar a conversa no painel lateral da aba Histórico IA. Minimizar mantém o rascunho enquanto a conversa segue montada. Fechar descarta o texto não enviado e preserva as consultas salvas. A implantação exige
a migração `20270101020000_assistant_turns`. O histórico começa com as
consultas feitas após a atualização.

### Sprint 07 · assistente global em revisão

O painel flutuante permanece no layout do treinador. O dashboard oferece atalhos para escolher um aluno. Perfil e análise abrem o contexto da tela. A aba Histórico IA permite retomar tanto uma conversa geral quanto as conversas por treino. O resumo semanal, os temas disponíveis e os limites de uso do provedor estão no [ADR 007](decisions/adr-007-ai-provider-grounding.md).

O seletor com busca prioriza os três alunos ativos mais recentes da sessão. Ao selecionar um aluno ou abrir o assistente flutuante no perfil, o treinador vê a conversa geral e até cinco conversas por treino por página. A prévia da última pergunta geral respeita as mesmas permissões de saúde do chat. “Nova conversa” permite escolher um treino ou preparar uma pergunta geral sobre recuperação, volume ou outro assunto. O envio é manual e reutiliza a conversa correspondente. Mudar de aluno ou sair do chat descarta rascunhos não enviados.

Aplicar a migração `20270101230000_athlete_turns` antes da API. Permanecem pendentes a revisão do treinador, o consentimento específico para dados reais na OpenAI e as políticas de retenção e custo para produção.

### Sprint 07 — Perguntas nos gráficos

No modal de gráficos do Assistente IA, o treinador pode marcar um ponto ou delimitar um trecho por tempo ou distância, inclusive pelo teclado em **Marcar pelo eixo**. A ação **Perguntar à assistente** abre a conversa do treino. A consulta registra a métrica e os limites no histórico. Ao fechar a conversa, a marcação permanece até ser limpa ou substituída. A leitura local identifica as métricas mencionadas e resume as amostras. A validação do piloto externo com dados sintéticos continua pendente.

### Sprint 07 — OpenAI com autorização por aluno, em revisão

Aplicar `20270102040000_ai_grant` antes da API. No backend, usar `BALDUCORE_AI_ENABLED=true`, `AI_PROVIDER=openai`, `OPENAI_MODEL` e `OPENAI_API_KEY` próprios da operação. Reiniciar a API após alterações. Para interromper o tráfego contextual, definir `BALDUCORE_AI_ENABLED=false` e reiniciar. O piloto sintético em desenvolvimento segue a configuração de AI_PROVIDER.

O aluno reabre o convite aceito por e-mail e seleciona **Autorizar análise com OpenAI**. Pode revogar no mesmo link. O treinador reabre a conversa geral, o treino ou a seleção de gráfico para consultar em linguagem livre. Vínculos sem esse consentimento continuam com leitura local para dados reais.

Testes locais cobrem consentimento, revogação durante a consulta, isolamento e histórico com provedor simulado. Pendências para produção incluem validar créditos e respostas reais, revisar retenção e termos, avaliar custo, concorrência e qualidade das interpretações e definir a origem autorizada das métricas de estresse.

### Sprint 07 — Sugestões e reaproveitamento de respostas

O botão **Recentes** abre um menu sobre a conversa com até três perguntas respondidas, altura limitada e rolagem própria. Esc ou um clique fora fecha o menu. A frequência e a ordem das últimas 30 consultas elegíveis carregadas definem a prioridade. A cada dez posições o peso cai pela metade. Em um treino novo, as sugestões iniciais priorizam os temas das últimas 30 consultas do treinador em outros treinos do mesmo aluno, separando atividades reais e de teste. Nenhuma mensagem desses outros treinos é copiada.

A opção **Rever** localiza a resposta original com sua data, sem chamar a OpenAI. Clicar na pergunta preenche um rascunho editável. Enviar novamente solicita uma nova resposta e pode consumir tokens. Perguntas sem resposta e revisões desatualizadas ficam fora das sugestões. Nos gráficos a seleção precisa coincidir com o canal, eixo, limites e versão da atividade.

No chat do gráfico, o ponto ou trecho aparece como citação acima do campo e junto à pergunta salva. O treinador pode remover e recolocar a referência sem perder o rascunho. A seleção permanece ativa para perguntas seguintes até ser removida ou o chat ser fechado.

### Sprint 07 — Navegação do Assistente IA

A navegação principal concentra o acompanhamento em **Visão geral**, **Treinos**, **Comparar** e **Conversas**. Em Treinos, o treinador consulta todos os alunos ou filtra por aluno, modalidade e período. Cada sessão oferece acesso ao chat, aos gráficos e aos detalhes técnicos. Comparar reaproveita a tabela de sessões por aluno. Conversas permite retomar o histórico de cada treino e a conversa geral. As URLs antigas de atividades, análises e seções do perfil continuam disponíveis. A mudança de navegação não amplia os dados enviados à OpenAI.

A listagem de Alunos compartilha o cabeçalho do Dashboard e do Assistente IA. O nome abre o perfil e o atalho **Acompanhar com IA** leva ao painel do aluno ativo. Em telas pequenas, a lista reorganiza contato, vínculo, conexão Garmin e ações sem rolagem horizontal.

O perfil do aluno abre em Dados cadastrais, com edição direta de nome e e-mail. O antigo Resumo também abre essa aba. Importações quando disponíveis, conexão Garmin e notas permanecem no perfil. O Assistente IA concentra histórico de treinos, comparações e conversas. Em Recuperação na semana, o treinador pode abrir o histórico diário de sono e passos. A comparação anterior segue acessível no perfil sem vínculo ativo.

O menu Planejamento reúne a agenda e a prescrição individual existentes. A seleção de alunos ativos e a permissão Garmin para envio de treinos continuam obrigatórias para prescrever. A navegação a partir do perfil ou do Assistente leva o aluno selecionado. Links antigos para as seções transferidas redirecionam ao destino correspondente.

### Sprint 07 — Notas na visão geral

O cartão **Notas do treinador** reúne três prévias, cadastro de nota geral ou vinculada a uma atividade da semana e histórico lateral paginado. Os diários estruturados continuam disponíveis em **Diários de treino** e pela análise da atividade. A antiga aba Notas do perfil redireciona para esses diários.

Antes de publicar a API, aplicar a migração `20270102060000_coach_notes`. A autorização de análise existente exclui notas. O aluno pode autorizar separadamente o uso das notas pelo convite aceito por e-mail. O treinador escolhe individualmente quais notas podem ser usadas na consulta contextual. Ver [ADR-016](decisions/adr-016-coach-notes.md).

### Planejamento individual — calendário interativo

O treinador pode alternar semana e mês, voltar a Hoje no fuso de São Paulo e abrir a prescrição pela data. Em telas estreitas o mês vira uma lista de dias. A leitura mensal reúne de quatro a seis consultas semanais sequenciais da agenda autorizada. Uma falha sinaliza indisponibilidade do período.

O rascunho permanece em memória enquanto o treinador navega pelo calendário do mesmo aluno. Clicar em outra data altera o dia do rascunho. Duplicar exige uma estrutura conhecida e abre uma cópia sem data para revisão. O envio continua manual. Recarregar a página ou trocar de aluno encerra o rascunho. A agenda apresenta prescrições, sem inferir execução.

### Planejamento individual — biblioteca privada

Em Planejamento → Biblioteca, o treinador pode criar, pesquisar, filtrar, visualizar, editar e excluir modelos. O formulário de prescrição também permite salvar como modelo, preservando a edição em andamento. A biblioteca usa páginas de cinco itens. Para agendar, o treinador seleciona o aluno com autorização Garmin e usa o modelo como cópia editável no calendário. A data vem do rascunho de destino, quando presente. Ver [ADR-017](decisions/adr-017-workout-library.md).

A migração 20270102080000_workout_templates é necessária antes de publicar a API. A versão protege contra edições simultâneas. O histórico de versões do modelo não é armazenado.

### Planejamento — grupos com revisão individual

Em Planejamento → Grupos, o treinador mantém grupos privados de alunos ativos. Preparar treino abre a escolha de um modelo e de uma data comum. Cada participante tem revisão e confirmação próprias. O progresso fica na tela durante a revisão e as publicações seguem o fluxo individual Garmin. A alteração ou exclusão do grupo não altera os agendamentos nem exclui alunos. Ver [ADR-018](decisions/adr-018-training-groups.md). Aplicar a migração 20270102090000_training_groups antes de publicar a API.

### Planejamento — semana com IA

Em Planejamento → Planejar com IA, o treinador seleciona aluno, semana, modalidade, objetivo, dias disponíveis e limite de 5 a 180 minutos por sessão. A sugestão da OpenAI exige autorização individual e histórico real. O treinador confere os indicadores e revisa cada sessão no editor existente. Pode manter alterações na tela, salvar um modelo ou confirmar um envio individual à Garmin. Trocar de aluno, recarregar ou sair descarta a semana. Sem migração adicional. Ver [ADR-019](decisions/adr-019-planning-ai.md).

Validação local com PostgreSQL de teste, OpenAI e envio Garmin simulados. Pendente validar com o modelo configurado e conferir conflitos de agenda manualmente.

### Planejamento — ciclos por aluno

Planejamento → Ciclos permite criar, editar e excluir metas de duração por modalidade. O treinador pode analisar uma semana no Assistente IA ou usar a meta para preparar um rascunho semanal. A evolução considera registros reais e preserva as indicações de cobertura. O treinador confere possíveis conflitos e o saldo da semana antes de enviar. Ver [ADR-020](decisions/adr-020-training-cycles.md).

Aplicar a migração 20270102110000_training_cycles antes de publicar a API. Migração validada localmente e no banco de testes. Sem publicação em produção.
