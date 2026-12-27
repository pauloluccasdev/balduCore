# ADR-014 — Garmin Personal para validação individual local

Status: uso temporário pessoal e desenho de acesso/persistência aprovados pelo responsável em 26/12/2026. Implementação em validação local; não representa acesso Business. Integração Business continua aguardando liberação externa solicitada pelo responsável.

## Objetivo e limites

Permitir que o titular leia suas próprias atividades reais no piloto local, sem API não oficial, senha Garmin, scraping ou aceites simulados. Não habilita conexão de outros alunos por chave pessoal, uso produtivo/comercial da Personal API, publicação de treinos ou compartilhamento com outros treinadores. Documentação oficial distingue uso pessoal individual e Business para integrações de múltiplos usuários; conferir os termos aceitos pelo titular.

## Contrato oficial confirmado

Fontes consultadas em 26/12/2026:

- [Personal API FAQ](https://developer.garmin.com/gc-developer-program/personal/personal-faq/): chave pessoal é criada pelo titular no Garmin Connect; gera access token, com validade máxima de 24 horas ou até expirar a chave. Não existe refresh token. A chave não é usada diretamente nas consultas de atividades.
- [Swagger oficial](https://developer.garmin.com/gc-developer-program/personal/swagger-docs/): OpenAPI 3.0.1, título Garmin Connect Personal API, versão 1.0.0. Especificação inspecionada no JSON embutido no bundle público da própria página, sem executar código remoto ou obter dados pessoais.
- Servidor global documentado: `https://personal.connectapi.garmin.com`. Servidor China é distinto e não será selecionado por entrada livre do cliente.
- FAQ documenta `POST /personalapitoken-service/personal-api/personal-api-key/token` com `Authorization: ApiKey ...`. Formato confirmado no [cliente oficial Garmin](https://github.com/garmin/connect-personal-api-python): token JWT em texto puro; dados usam Authorization Bearer. `exp` orienta somente validade do cache, nunca identidade/autorização.
- Swagger documenta `GET /activitylist-service/activities/search/activities` (paginação start/limit), `GET /activity-service/activity/{activityId}` (ActivitySummaryDTO) e download de arquivos compactados por atividade. O primeiro incremento usará apenas JSON de resumos, sem download ZIP/FIT, GPS ou dados de saúde diária.

ID int64 deve ser validado sem arredondamento silencioso. Campos ausentes continuam ausentes/null; datas, duração e unidades devem seguir os DTOs documentados, sem atribuir UTC a horários locais sem evidência. Resumos não comprovam disponibilidade de séries temporais ou splits completos. Nenhuma chamada autenticada executada nesta preparação.

## Problema no domínio atual

A política compartilhada de autorização esportiva exige vínculo ativo e os documentos DEMO_DOCUMENTS aceitos, inclusive em leituras de atividades, análises, dashboard e monitoramento. Esses documentos declaram explicitamente que não autorizam coleta real. Não criar EnrollmentSession, convites ou ConsentEvidence fictícios para contornar a política; também não remover a verificação de consentimento de todos os alunos.

## Alternativas

| Alternativa                                                                        | Trade-off                                                                                                                                     |
| ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Reutilizar os aceites demonstrativos                                               | Pouca alteração, mas produz evidência falsa; descartada.                                                                                      |
| Implementar toda a jornada Business, textos de acompanhamento e convite real agora | Serve ao produto futuro, mas mistura leitura pessoal com compartilhamento profissional e depende de definições ainda não concluídas.          |
| Acesso pessoal explícito, restrito ao titular, com vínculo persistido próprio      | Acrescenta um registro e uma alternativa estreita na autorização, sem fingir acompanhamento de aluno. Recomendada para este incremento local. |

## Decisão aprovada

1. Provider separado `garmin_personal`, somente `AUTH_MODE=local`, ambiente não produtivo, origem e bind loopback. Continua desabilitado até configuração válida. Business e mock permanecem contratos separados.
2. Credencial privada no `.env` ignorado, sem valores no Git, frontend ou logs. Distinguir Personal API Key de access token; aceitar somente o formato confirmado. Token expirado exige nova autorização/troca documentada, sem inventar refresh. Sem URLs externas configuráveis para envio de segredos; TLS, timeouts, limites de resposta, redirects proibidos e tratamento de 401/403/429/5xx.
3. Fixar uma única conta de treinador habilitada para operar o piloto pela configuração local de owner; o dono físico da Garmin é o aluno do teste, não o treinador. Recurso pessoal autenticado confere esse ID, sessão e CSRF. A primeira vinculação exige escolher explicitamente um aluno existente desse treinador e confirmar que representa o titular Garmin no teste. Outro coach, aluno de outro treinador e reassociação posterior são recusados. Trocar titular/chave exige desconexão explícita para impedir reassociação silenciosa de históricos.
4. Introduzir `PersonalDataAccess`: vínculo persistido entre a conta de treinador do piloto e o Athlete/CoachAthleteRelationship do titular Garmin selecionado, com FKs compostas, unicidade, versão/hash do texto de confirmação, data de aceite e retirada. Sem chave/token nesse registro. O titular Garmin confirma no perfil do aluno que aquele cadastro o representa neste teste local e autoriza a leitura nesse contexto. Não declarar e-mail verificado, consentimento de aluno ou termos jurídicos de acompanhamento profissional.
5. Usar somente cadastro de aluno já criado pelo treinador e selecionado explicitamente no perfil; não criar atleta com nome/e-mail do treinador nem inferir associação por e-mail. Estado de acesso pessoal, conexão Garmin e execução da sincronização permanecem separados.
6. Adicionar à autorização uma alternativa estrita para o acesso pessoal vigente, dono correspondente e vínculo ativo; preservar integralmente a política atual dos demais recursos. Aplicar a regra em consultas Prisma/SQL, gráficos, análises e worker. Retirada encerra o acesso e impede publicação tardia.
7. Usar GarminConnection com provider `garmin_personal`, `isSynthetic=false` e proveniência real nas atividades. Strings já existentes não exigem criar outro modelo de atividade. Não transferir ou converter histórico mock. Incluir a fonte real em filtros/DTOs/rótulos, sem chamá-la de Business ou sincronização por webhook.
8. Primeira sincronização acionada pelo titular, assíncrona pela fila PostgreSQL existente, limitada a um lote recente (proposta: 20 atividades); indicar claramente que não é o histórico completo. Execuções concorrentes, idempotência por conexão/atividade e atualização por conteúdo devem impedir duplicidade ou alteração de aluno. Sem polling contínuo ou reimportação ilimitada automática.
9. Normalizar os resumos disponíveis, preservar métricas ausentes e publicar pela mesma fronteira transacional de atividades/análises/monitoramento. Recuperar retentativas transitórias com limite e Retry-After; expiração/revogação deve ficar visível sem expor payload ou segredo.
10. Desconexão bloqueia consultas externas e novos jobs/publicações. Apagar a chave no Garmin Connect é ação distinta e deve ficar explícita; o provider pessoal não inventará endpoint de revogação remota. Retenção/exclusão dos dados pessoais importados precisa de controle explícito; não converter em dados de demonstração.

A persistência e autorização do acesso pessoal foram aprovadas explicitamente pelo responsável antes da implementação. O pedido de uso da credencial pessoal não é aprovação presumida para remover guardas de acesso ou compartilhar dados com alunos.

## Critérios de aceitação

- Titular local configura sua credencial de forma privada e conecta somente a própria conta; outro treinador recebe recusa, mesmo conhecendo IDs dos recursos.
- Modo pessoal recusa produção, origem/bind públicos e acesso de alunos diferentes do titular; modo desabilitado não efetua chamadas externas.
- Atividades recebidas são identificadas como reais e de origem Garmin Personal. Não há aluno, atividade, aceite ou sensação inventados.
- Testes controlados cobrem timeout, redirecionamento, autenticação inválida, expiração, 429, payload/tamanho inválido, normalização, dados ausentes e logs sem segredos.
- Integração PostgreSQL cobre isolamento, idempotência, concorrência, retirada/desconexão durante sincronização e publicação tardia. Regressões mantêm os aceites e isolamento existentes.
- E2E cobre habilitação pessoal, estados de sincronização/erro, lista real e desconexão. Chamada real somente com credencial configurada pelo titular; testes sintéticos permanecem isolados do operacional.
- Atualizar ADR, arquitetura/domínio, operação e roadmap; PR para main, sem merge automático e sem declarar Business disponível.

## Configuração e validação

Titular confirmou Personal API Key e autorizou reutilizar a chave privada do Diazen. Somente a chave foi copiada para o `.env` ignorado do BalduCore; configuração/banco do Diazen preservados. Uma troca real por token e consulta mínima de perfil foram aceitas pela API oficial, sem registrar token ou dados do perfil e sem importar atividades nessa checagem. O titular confirma o acesso pessoal em Configurações antes da importação. Aguardar aprovação Business para a jornada comercial de alunos.

## Correção do fluxo pelo responsável — 26/12/2026

O responsável esclareceu que Arthur é o treinador e que a Garmin é a sua própria, utilizada como aluno de Arthur. Essa instrução corrige a interpretação anterior de perfil esportivo do treinador. O fluxo atual é **Alunos → cadastrar/abrir Paulo → Convite e conexão Garmin → confirmar o cadastro → Conectar Garmin do aluno → sincronizar**. Por enquanto, não há envio de e-mail, criação de convite ou login público fictício.

Sem migration ou transferência de dados: a mesma PersonalDataAccess vincula o treinador do piloto a exatamente um aluno selecionado e pertencente a ele. `GARMIN_PERSONAL_OWNER_COACH_ID` continua como nome de configuração legado para a conta de treinador autorizada a operar o piloto, não como identidade física do dono da Garmin. Configurações mostra um atalho para gerenciar o aluno; conexão e sincronização ficam no contexto do perfil.

Primeira seleção fica persistida e imutável, inclusive após desconexão; outro aluno exige revisão explícita, nunca reassociação silenciosa. Corpo de conexão exige athleteId, confirmação e versão, não aceita coachId e revalida ownership/vínculo na transação. Chave não é enviada ao browser. Não há criação automática de aluno ou nome/e-mail do treinador copiado para Athlete. A confirmação local é versionada separadamente; não simula e-mail verificado, aceite jurídico de aluno ou aprovação Business.

Inspeção antes da mudança: uma conta local Arthur Balduino, zero alunos, zero vínculos pessoais e zero atividades pessoais. Nenhum registro precisou ser removido ou transferido. Uso continua limitado ao desenvolvimento local com a Garmin do próprio responsável; não habilita conectar outros titulares por essa chave ou operar o fluxo comercial Business.

### Atualização — sincronização automática no piloto
O responsável autorizou consultar novos treinos sem ação do treinador. Com o worker local ativo, verificar a cada minuto se a conexão pessoal está elegível e se passaram 15 minutos desde a última consulta. Usar a fila e o limite de 20 atividades existentes, respeitando pedidos pendentes, retirada de acesso e espera indicada pela Garmin. O agendamento sobrevive ao reinício por meio dos horários persistidos. A consulta manual permanece disponível.
