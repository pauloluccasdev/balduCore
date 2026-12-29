# Integração Garmin

Status: infraestrutura/mock da SPRINT 04 aprovados e mesclados; incremento de atividades/FIT da SPRINT 05 aprovado e mesclado; provider Business bloqueado por dependência externa; Personal individual local implementado para revisão em 26/12/2026. Nenhum endpoint, payload ou escopo Garmin foi presumido. Consulta pública atualizada: 2026-11-18. As seções de fluxo oficial abaixo continuam desenho condicionado ao acesso autorizado.

## Evidência pública e dependências

A [visão oficial do programa](https://developer.garmin.com/gc-developer-program/overview/) distingue Personal, Business Starter e Business Enterprise. Starter anuncia entrega push, capacidade limitada e ausência de histórico; Enterprise oferece alternativas de entrega e histórico conforme condições. Portanto, backfill e polling não são garantias do MVP. Personal destina-se aos próprios dados e não deve ser assumido como solução para alunos de uma plataforma comercial.

A implementação comercial depende de acesso Business adequado, credenciais, documentação privada e termos aprovados. A disponibilidade anunciada não prova aprovação da BalduTraining. O fluxo de autorização será confirmado no portal oficial: não deduzir endpoints, scopes, assinatura de callbacks, refresh, limites ou formato de atividades. URL antiga pública de Activity API consultada retornou 404 e não foi usada como contrato.

## Contrato interno — não representa API Garmin

Porta ActivityProvider com operações conceituais: iniciar autorização, concluir autorização, validar/normalizar entrega, recuperar dados apenas quando permitido, revogar e consultar estado local. Implementação atual GarminMockProvider; adapter oficial futuro condicionado ao contrato autorizado, ainda ausente. DTOs internos descrevem identidade de origem, revisão, timestamp, unidades, disponibilidade e evidência de proveniência; o domínio não importa DTO Garmin.

Mock usa identificadores próprios, relógio controlável e dados isSynthetic=true/source=garmin_mock. Simula sucesso, recusa, expiração, duplicata, atualização, atraso, entrega fora de ordem, payload inválido, indisponibilidade e revogação. Não acessa contas reais. Inicialização de produção falha se provider mock estiver habilitado; seeds nunca criam conexão oficial.

## Convite e autorização

```mermaid
sequenceDiagram
  participant C as Coach autenticado
  participant B as Backend
  participant A as Aluno
  participant G as Garmin oficial
  participant W as Worker
  C->>B: Criar aluno/vínculo pendente e convite
  B-->>C: Token de link exibido uma vez
  C->>A: Compartilhar manualmente por WhatsApp
  A->>B: Abrir link (GET não consome)
  A->>B: Resgatar convite (POST)
  B-->>A: Capability de onboarding restrita
  A->>B: Confirmar identidade e aceites versionados
  B->>B: Transação de aceites e vínculo
  A->>B: Iniciar autorização Garmin
  B->>B: Criar tentativa com state vinculado à sessão
  B-->>A: Redirecionamento oficial validado
  A->>G: Autorizar conta
  G->>B: Retorno oficial
  B->>B: Validar state, sessão, prazo e uso único
  B->>G: Concluir troca conforme contrato oficial
  B->>B: Salvar credenciais cifradas e estado
  B-->>A: Conexão concluída / sincronização pendente
  G->>B: Entrega oficial, se habilitada
  B->>B: Validar autenticidade e persistir inbox/job
  B-->>G: Responder conforme contrato
  W->>B: Normalizar, analisar e atualizar monitoramento
```

Token de convite com pelo menos 32 bytes aleatórios criptograficamente seguros; persistir somente hash. Não consumir em GET: previews do WhatsApp e scanners não podem esgotar convite. Remover token da URL após resgate, bloquear referrer e analytics na jornada e não registrar caminho com segredo. Erros públicos genéricos evitam enumerar alunos. Capability de onboarding não é sessão de coach.

State imprevisível, expira e é consumido atomicamente; PKCE e detalhes OAuth conforme documentação oficial. Vincular tentativa a coach, athlete, conexão e navegador. Callback não aceita athleteId/coachId livres para reassociação. Revalidar vínculo/consentimento antes de salvar tokens; callback repetido não cria outra conexão. Em falha/recusa, manter estado recuperável e não exibir sucesso; refresh concorrente deve ser serializado. Tokens nunca chegam ao browser ou logs.

## Ingestão e processamento

1. Validar tamanho, formato, autenticidade e replay conforme contrato oficial. Sem mecanismo confirmado de autenticidade, ingestão oficial permanece desabilitada; não inventar HMAC.
2. Resolver destinatário por conexão autorizada, sem confiar em coachId fornecido pelo emissor. Eventos desconhecidos vão para quarentena com retenção curta; não criar aluno automaticamente.
3. Persistir inbox e job na mesma transação, usando fila transacional PostgreSQL ou outbox se a biblioteca não compartilhar transação. Acknowledgement apenas depois da durabilidade, segundo exigência oficial; banco indisponível resulta em falha retriável conforme contrato.
4. Worker reivindica job com lease, timeout e recuperação após crash. Entrega pelo menos uma vez, efeitos idempotentes; não prometer exactly-once. Chave de evento é definida pelo contrato real; deduplicação por hash é auxiliar, não substitui ID de atividade/revisão.
5. Normalizar unidades, horário/timezone, amostras faltantes, pausas e qualidade. Nunca fabricar FC/cadência/elevação. Raw cifrado e minimizado, retenção curta a definir; FIT/parser só se formato e necessidade forem confirmados.
6. Calcular métricas e eventos determinísticos versionados. Ritmo depende de distância e duração válidas; splits por km exigem amostras de distância suficientes; sem elas, marcar indisponível. Separar moving/elapsed time e não inferir esforço ou fadiga como fato. Comparação de segmentos exige bases temporais/distâncias compatíveis.
7. Interpretar com IA apenas após análise determinística e dentro de contexto autorizado. Evidências apontam activityRevision, intervalo, medida e regra. Histórico limitado ao mesmo aluno/coach e mesma origem real ou sintética.
8. Persistir resultado e evento de monitoramento atomicamente. Falha de IA não invalida atividade nem métricas; repetir apenas etapa falha. Publicação verifica se a revisão ainda é corrente e se o acompanhamento continua autorizado.

Retry proposto: backoff exponencial com jitter, máximo de cinco tentativas para erros transitórios, respeitando limites externos; autenticação inválida exige reconexão, payload inválido vai para quarentena. Dead-letter persistida com código sanitizado e reprocessamento autorizado/auditado. Não executar polling de histórico sem direito contratual. Conciliação deve usar somente capacidades efetivamente aprovadas.

## IA e rastreabilidade

Prompt recebe dados mínimos normalizados, não credenciais, nome, e-mail ou localização por padrão. Saída estruturada diferencia fato, evento, hipótese e recomendação; valida evidências e rejeita métricas ausentes ou referências não autorizadas. Notas do coach são conteúdo não confiável para instruções ao modelo. Perguntas históricas usam consultas autorizadas prévias, sem SQL livre gerado pelo modelo. Resposta cita atividade/revisão/intervalo; quando faltar dado, informa insuficiência. Provider, política de retenção, custos e transferência de dados aguardam escolha.

## Desconexão e exclusão

Desconexão local bloqueia novas ingestões e jobs imediatamente e limpa/revoga tokens conforme contrato. Falha externa mantém revogação pendente, com retry e visibilidade. Revogação notificada pela Garmin deve invalidar conexão/sessões de autorização. Separar fim do vínculo, retirada de consentimento e revogação Garmin. Exclusão remove derivados e payloads conforme política, cancela jobs e mantém somente evidência mínima legalmente justificada; eventos tardios não ressuscitam dados.

## Checklist antes do provider oficial

Confirmar programa/plano, acesso e contrato, protocolo e URLs oficiais, scopes mínimos, PKCE/refresh, autenticação de entregas e retries, IDs/revisões, formatos/amostras disponíveis, limites, replays, histórico, revogação e restrições de múltiplas conexões. Testar sandbox/ambiente autorizado e deidentificar fixtures conforme termos. Sem essas respostas, apenas o mock pode sustentar desenvolvimento local.

## Aluno após a conexão e evolução futura

Na SPRINT 03, projetar mecanismo público seguro de retirada de autorização e solicitação de encerramento, com token de finalidade restrita e confirmação de identidade, sem conta de dashboard. Na SPRINT 04, integrar suas consequências à desconexão e aos jobs. Não reutilizar capability expirada de onboarding para gestão permanente.

SPRINT 05 admite importação manual de FIT para desenvolvimento, separada de sincronização oficial. Validar formato com parser mantido, tamanho máximo, quantidade de amostras, tempo/memória de processamento e checksum; tratar arquivo como não confiável, não usar nome enviado como caminho e não persistir GPS sem necessidade. Fonte `manual_fit` indica upload, não prova de origem/autenticidade Garmin ou veracidade das medições. Idempotência por tenant/arquivo e identificação de possíveis duplicatas com sincronização precisam de regra explícita, sem descartar silenciosamente atividades por similaridade.

MVP 2: treino estruturado (aquecimento, esforço/repetições, recuperação, desaquecimento, metas, duração/distância) e status de publicação para aluno poderão usar adapter de envio separado se a Training API oficial permitir. Não criar schema, endpoints ou provider de envio no MVP 1. Não prometer histórico ou sincronização instantânea.

## Fronteira implementada na SPRINT 03

A jornada de convite e os aceites demonstrativos foram implementados sem provider Garmin, credenciais, tentativa OAuth ou conexão. Confirmação e perfil mantêm Garmin não conectada; não existe botão que simule autorização oficial concluída. Encerramento público retira aceites de teste e encerra apenas o vínculo local. Integrar revogação de conexão e bloqueio de jobs requer a SPRINT 04 autorizada e os contratos oficiais quando disponíveis.

## Implementação demonstrativa da SPRINT 04

Ver [ADR-004](../decisions/adr-004-garmin-processing.md). GARMIN_PROVIDER=disabled por padrão; mock exige AUTH_MODE=demo, origem/bind locais, fora de produção, chave de criptografia e chave de assinatura válidas e estáveis. pnpm garmin:setup gera chaves no .env ignorado, sem exibi-las. Nenhuma senha Garmin, credential ou segredo de assinatura chega ao frontend.

Aluno com aceites inicia tentativa de dez minutos, state aleatório de uso único e hash do navegador/enrollment; tela /garmin/mock explicitamente BalduCore permite aprovar/recusar, sem redirecionar a domínio Garmin ou autenticar conta real. Credenciais sintéticas do adapter são cifradas com chave externa ao banco. Falha de autorização é registrada; callback revalida vínculo/geração e compensa autorização cancelada. Renovação tem lease de dez segundos e versão, evitando sobrescrita concorrente ou restauração depois de disconnect. Ao expirar a sessão inicial, coach pode emitir convite de finalidade conexão, com nova verificação e aceites anteriores preservados.

Contrato de entrega **exclusivamente mock**: POST /integrations/garmin-mock/events, X-Baldu-Mock-Timestamp (segundos UTC) e X-Baldu-Mock-Signature (HMAC SHA-256 hexadecimal de timestamp + ponto + bytes do corpo bruto). Janela de cinco minutos, limite JSON 16 KiB, DTO estrito de entrega e normalização. Isso não descreve autenticação Garmin real. Conta é resolvida pelo hash de conexão conhecida; evento não pode escolher coachId/athleteId. Assinatura inválida é rejeitada, conta desconhecida/inativa não cria aluno nem atividade. ACK 202 representa recebimento durável, não processamento concluído.

Inbox e job pg-boss são atômicos via fromPrisma. Identidade de entrega e hash evitam duplicação/colisão; mesmo externo usa revisão monotônica, eventos antigos são ignorados e conteúdo conflitante na mesma revisão falha. Worker separado trata envelope mínimo sintético com null em métricas ausentes. pg-boss: prazo de execução de 30 segundos, quatro retries (cinco tentativas), atraso inicial de um segundo e backoff. Erros permanentes/exauridos ficam failed na inbox para revisão manual; redrive valida dono/estado do recurso. Payloads cifrados não são colocados no job, que carrega apenas referência.

Publicação revalida vínculo ativo/aceites, conexão/geração e fencing da execução. Disconnect/retirada impedem imediatamente recebimento e publicação, limpam credenciais ativas e persistem revogação. Falha externa mantém pendência com coleta bloqueada; sucesso limpa o snapshot cifrado. Revogação assinada pelo provider mock bloqueia localmente sem reativação por entregas antigas. Cancelar conexão não encerra vínculo; retirar acompanhamento encerra vínculo e desconecta.

Ferramentas locais no perfil simulam atividade, duplicata, atualização, versão antiga, falhas temporárias/permanentes, payload inválido, expiração/refresh rejeitado, revogação e indisponibilidade de revogação. Não há sincronização automática com uma conta real. Perfil/lista/Configurações distinguem mock, status, pendências e disponibilidade do processamento. API não fornece histórico esportivo completo até a SPRINT 05.

Bloqueio oficial verificado na inspeção: nenhum acesso/credencial ou documentação autorizada fornecidos. A página pública oficial confirma opções Business, mas não substitui aprovação da aplicação. Antes de habilitar produção, confirmar contratos listados no checklist, políticas jurídicas/retenção e deploy/migração/rotação de chaves. Não promover o mock a provider oficial por configuração.

## Incremento da SPRINT 05 — em revisão

Decisões aprovadas no [ADR-005](../decisions/adr-005-activities-fit.md): métricas resumidas em Activity, amostras/splits relacionais com FK composta e publicação de revisão atômica; conexão opcional para origem manual_fit e vínculo direto obrigatório. FitImport registra hash por coach, staging normalizado temporário, estado/tentativas/fencing e atividade resultante. Consulta e publicação exigem vínculo ativo e aceites vigentes, com isolamento por treinador.

FIT usa SDK oficial em thread limitada, somente demo local/arquivos sintéticos; bruto, GPS e identificadores externos são descartados. Fila existente atende mock e FIT independentemente de autorização Garmin; encerramento cancela importações pendentes, desconexão Garmin não cancela importação manual. Dados ausentes não são estimados. Histórico/detalhes paginados não incluem gráficos, análise determinística de eventos ou IA das próximas sprints. Integração oficial e uso produtivo continuam dependências externas e de revisão.

## Data das atividades mock — correção do piloto em 21/12/2026

O simulador inicializa mockActivityStartedAt com 30 minutos antes do primeiro evento válido desta geração, no material mock já cifrado da conexão. Repetições/atualizações/retries preservam o início para manter idempotência; refresh conserva a data mais recente persistida sob lock. Conexões legadas com mock-run-1 publicado reaproveitam o início existente, sem reescrever atividades. Nova autorização/geração recebe material novo. Campo exclusivo do adapter mock, sem nova tabela/migration e sem definir payload ou capacidade Garmin oficial.

## Validação pessoal solicitada — 2026-12-26

Titular solicitou usar a própria credencial pessoal enquanto aguarda acesso Developer/Business já pedido. A documentação pública da Personal API e o Swagger foram inspecionados; desenho proposto no [ADR-014](../decisions/adr-014-garmin-personal-development.md). Personal oferece leitura individual por token/pull, distinta do OAuth e entrega Business. Integração ainda desabilitada, sem credencial pessoal recebida e sem chamada autenticada.

Bloqueio interno encontrado: consultas esportivas exigem documentos demonstrativos, que não autorizam dados reais. Proposta de acesso pessoal explícito, sem forjar aceites de aluno nem afrouxar a autorização global, aguarda aprovação arquitetural. Chaves/tokens ficam somente na configuração privada local e não autorizam outros alunos ou uso comercial da Personal API.

## Garmin Personal implementada — 2026-12-26

[ADR-014](../decisions/adr-014-garmin-personal-development.md) aprovado explicitamente antes das mudanças de persistência e autorização. Provider oficial Personal separado, restrito ao titular configurado, AUTH_MODE=local e origem/bind loopback fora de produção. A chave pessoal privada foi reutilizada do Diazen por solicitação do titular; nenhum outro segredo ou usuário Diazen foi transferido, e aquele projeto não foi alterado.

`pnpm garmin:personal:setup` verifica uma conta local habilitada (ou o ID explicitamente configurado), prepara o owner e mantém a chave de criptografia existente. Exige chave no `.env` ignorado e banco migrado. Reiniciar API/worker após configurar. Não cria conta, perfil, aceite ou atividade automaticamente.

Fluxo corrigido pelo responsável: entrar como treinador → Alunos → cadastrar/abrir o titular Garmin como aluno → Convite e conexão Garmin → confirmar o cadastro selecionado → Conectar Garmin do aluno → validação real da chave/perfil no servidor → PersonalDataAccess vinculado ao aluno existente → Sincronizar atividades recentes → inbox/job transacionais → worker importa até 20 resumos → Atividades/Análises/Monitoramento existentes. A análise determinística é enfileirada na publicação. Não há OAuth público, webhook, convites de outros alunos ou treinamento enviado à Garmin neste modo.

Token retornado em texto puro, como confirmado pelo cliente oficial Garmin, permanece cifrado no banco; API Key fica somente no ambiente privado. JWT exp é lido apenas para o prazo de cache, nunca como identidade; token próximo da expiração é substituído pela troca oficial usando a chave. Consultas são HTTPS para host fixo, com redirects proibidos, timeout de oito segundos e corpo efetivamente lido limitado. 401/403 encerram a credencial ativa e exigem reconexão; 429 respeita Retry-After, reagendado pela fila, com até cinco execuções. Entre consultas concluídas há intervalo mínimo de um minuto. Página consulta estado local, não chama a Garmin periodicamente.

Normalização usa apenas os campos documentados do resumo: UTC explícito de startTimeGMT, distância/duração/FC/elevação quando presentes. Cadência interna em ciclos/min: corrida recebe passos/min divididos por dois; ciclismo usa revoluções/min. Duração continua como fornecida, sem afirmar timer/moving. Ausências e zero permanecem distintos. GPS, nomes/fotos do proprietário, dados de saúde diária e bruto são descartados; nenhuma série temporal, split ou sensor é reconstruído a partir do resumo.

Atividades source=garmin_personal/isSynthetic=false. IDs numéricos fora da representação inteira segura são recusados, sem arredondar. Um lote com proprietários diferentes ou atividade inválida não publica parcialmente. Hash do proprietário externo impede trocar de conta Garmin sobre o mesmo perfil; impressão da chave bloqueia rotação silenciosa. Referência canônica de atividade permanece estável após reconexão, sem duplicar o histórico; conteúdo novo incrementa revisão e dispara nova análise. Jobs revalidam acesso, geração e lease antes de publicar. Heartbeat recupera intenções pessoais com lease expirado, invalida o runToken antigo e reenfileira até o limite de cinco execuções, mesmo se o job de transporte tiver sido perdido.

PersonalDataAccess é uma alternativa estreita aos aceites demonstrativos, aplicada de modo equivalente em Prisma/SQL. Não gera convite, EnrollmentSession ou ConsentEvidence fictício. Desconexão retira o acesso pessoal, cancela sincronizações/análises pendentes e bloqueia leituras esportivas; não revoga a chave no Garmin Connect nem apaga automaticamente o histórico local. Para revogar remotamente, o titular exclui a chave no Garmin Connect. Exclusão definitiva do histórico retido ainda exige operação administrativa explícita e não foi apresentada como funcionalidade entregue.

Chamada real de autenticação e consulta mínima de perfil aceitas pela Garmin. Não foi feita importação operacional automática pelo agente: o titular confirma a conexão na interface antes de buscar seus treinos. Validação automatizada usa dados controlados somente em banco de teste isolado, sem chamadas reais ou seed operacional. Business permanece aguardando liberação/documentação e não está habilitada por essa entrega.

### Treinador e aluno são identidades distintas no piloto

Arthur é a conta de treinador; Paulo é o titular da Garmin usado como aluno. Não se cria atleta a partir do perfil do treinador. O cadastro do aluno deve existir antes de conectar; athleteId é obrigatório e precisa pertencer à conta de treinador configurada. A seleção inicial fica fixa mesmo depois da desconexão. Não há envio de convite, verificação de e-mail ou autorização Business simulados. Configurações direciona para o perfil do aluno; os controles ficam em Convite e conexão Garmin. Correção autorizada e documentada no ADR-014, sem migration ou reassociação de atividades.

### Medições no piloto pessoal

Ao abrir a análise de uma atividade pessoal com apenas resumo, o frontend solicita ao backend o original pelo ID interno. O servidor verifica o titular e o vínculo, resolve o ID Garmin persistido e usa o download oficial. O leitor aceita FIT ou ZIP com um FIT, com limites de tamanho e validação de integridade. Somente as amostras e voltas normalizadas são persistidas. A publicação revalida a conexão e atualiza a revisão da mesma atividade. As sincronizações posteriores de resumos preservam as medições. Atividades sem medições utilizáveis continuam com o resumo.

### Retorno público para cadastro do aplicativo

No portal da Garmin, cadastre `https://balducore.vercel.app/integracoes/garmin/oauth/callback` como URL de redirecionamento OAuth. Nesta etapa a rota responde com uma mensagem de teste. A troca de tokens e a vinculação de contas Business continuam pendentes.

### OAuth Business a partir do convite aceito

O backend habilita a conexão individual na jornada de e-mail quando o relay está ativo e recebe GARMIN_BUSINESS_CLIENT_ID, GARMIN_BUSINESS_CLIENT_SECRET e GARMIN_TOKEN_KEY. Usar o mesmo APP_ORIGIN do callback cadastrado. O frontend encaminha o retorno ao backend configurado em API_INTERNAL_ORIGIN. A troca segue a [especificação oficial OAuth 2.0 PKCE](https://developerportal.garmin.com/sites/default/files/OAuth2PKCE.pdf). O vínculo aceito é revalidado antes de gravar as credenciais cifradas. O compartilhamento de atividades requer ACTIVITY_EXPORT.

Homologação local com transporte Garmin simulado e PostgreSQL de teste. A autorização real, o recebimento Push e a ingestão dos arquivos de atividade precisam de validação separada.

## Recebimento oficial e prescrição individual

No portal Garmin, habilite os resumos de atividades, atividades editadas manualmente e Activity Files (FIT) para o endereço HTTPS público do backend no caminho `/garmin/business/push`. Com Health API habilitada e consentimento do aluno, configure também Dailies e Sleeps no mesmo endereço. A URL de retorno OAuth continua sendo a rota do navegador cadastrada no aplicativo. O receptor identifica a Garmin pelo endereço IP da conexão TCP usando as redes do manual. Em produção, GARMIN_INGRESS=railway seleciona o IP de origem X-Real-IP definido pela borda HTTPS da Railway no domínio público da API. A mesma lista de redes Garmin protege push, alterações de permissões e cancelamentos. Este modo exige ambiente privado apenas com serviços confiáveis e nenhum proxy TCP da API. Fora dele, cabeçalhos encaminhados são ignorados.

A API persiste entregas cifradas e responde HTTP 200. O worker recupera as intenções pendentes, publica os registros de atividade e solicita a análise. Os arquivos FIT usam a URL temporária indicada pela Garmin e são mantidos cifrados entre download e processamento. Dados de sono e passos usam a data de calendário informada pela Garmin e a última atualização recebida para cada tipo. O treinador acessa os registros em **Alunos → perfil → Sono e passos**. A tabela mostra a duração e a pontuação de sono quando fornecidas pela origem.

Em **Prescrever treino**, o treinador monta etapas por tempo de corrida ou ciclismo, escolhe a data e confirma o envio. A aba depende da permissão individual `WORKOUT_IMPORT`. O serviço registra a intenção antes da chamada externa, guarda o identificador do treino criado e solicita o agendamento no calendário. Uma rejeição explícita do agendamento permite repetir a mesma solicitação, usando o treino já criado. Uma resposta ambígua exige conciliação com a Garmin antes de liberar uma nova tentativa. A confirmação corresponde à aceitação do calendário pela Garmin. A entrega ao relógio depende da sincronização do aluno.

Para homologar, aplique as migrações no banco do ambiente, execute API e worker e valide a entrega com o simulador do portal e com um aluno que autorizou a integração. As verificações locais usam dados e respostas controladas. A aprovação exibida no portal corresponde à Activity API. Confirme a habilitação da Health API e da Training API e as permissões individuais antes de testar essas duas abas com dados reais.

Referências do contrato fornecidas pelo responsável técnico incluem Activity API 2.1, Health API 2.1 e Training API V2 2.0. Os manuais do portal permanecem fora do repositório.

Configure as notificações de mudança de permissões no caminho `/garmin/business/permissions` e de remoção da associação em `/garmin/business/deregistration`. A API consulta as permissões atuais na Garmin após a notificação de alteração. A retirada de compartilhamento de atividades encerra a conexão de acompanhamento esportivo. A próxima conexão exige nova autorização.
