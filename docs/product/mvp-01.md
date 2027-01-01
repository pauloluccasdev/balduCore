# BalduCore — MVP 1 (operação inicial BalduTraining)

Status: SPRINTS 00–06 e 08–11 aprovadas e mescladas no alcance local sintético. SPRINT 07 adiada como DT-IA-01; MVP 1 integral e uso com dados reais permanecem pendentes. Revisão manual do piloto autorizada. Atualização: 2026-11-19.

## Objetivo e usuários

Plataforma web exclusiva para treinadores acompanharem alunos e atividades, investigarem métricas e registrarem decisões. O aluno não recebe conta de dashboard: acessa apenas convite público, informa nome e e-mail, aceita acompanhamento e termos aplicáveis, autoriza Garmin e recebe confirmação. Também dispõe de mecanismo público seguro para revogar autorização ou solicitar encerramento do vínculo, sem acesso ao dashboard. O produto poderá atender outros treinadores e assessorias futuramente, sem introduzir organizações, cobrança ou permissões complexas neste MVP.

## Autenticação e convite — direção aprovada em 21/12/2026

Treinador usará e-mail e senha no BalduCore, sem exigir Google. Aluno receberá convite por e-mail com link/código, sem senha ou acesso ao dashboard. Login local implementado para revisão em 26/12/2026; integração dos convites com e-mail permanece pendente. Detalhes e limites no [ADR-012](../decisions/adr-012-local-auth-email.md).

## Escopo funcional e critérios de aceitação

| Área           | Entrega e aceite esperado                                                                                                                                                                                                       |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dashboard      | Resumo de alunos, Garmin, atividades recentes, eventos, insights e indicadores derivados dos dados autorizados; estados vazio, parcial e erro.                                                                                  |
| Alunos         | Busca, filtros, perfil, vínculo, conexão, histórico e acesso a análises; nenhum acesso cruzado entre coaches.                                                                                                                   |
| Convites       | Link individual compartilhável manualmente pelo WhatsApp; expiração, revogação, consumo único e associação verificável ao aluno previsto.                                                                                       |
| Página pública | Nome/e-mail, aceites separados, autorização oficial, confirmação e retomada segura após falha; mecanismo seguro de revogação/solicitação de encerramento; nenhuma navegação para dashboard.                                     |
| Garmin         | Provider oficial condicionado a aprovação; conexão, ingestão, normalização, deduplicação, retry, revogação e estados de sincronização. Mock explicitamente identificado.                                                        |
| Atividades     | Filtros por aluno, modalidade, período e origem; importação manual de FIT para desenvolvimento na SPRINT 05 com validação e limites de segurança; métricas com unidades e disponibilidade; status de processamento e navegação. |
| Análise        | Séries disponíveis de ritmo, FC, cadência e elevação; splits, segmentos, seleção de km/intervalos, eventos, AI contextual e observações. Ausência de amostras não produz gráfico fictício.                                      |
| IA             | Perguntas e comparação histórica apenas sobre dados autorizados; evidências, hipóteses explícitas e resposta de insuficiência de dados.                                                                                         |
| Feedback       | Observações, validação/rejeição de insights, decisões técnicas e histórico autoral; não atribuir sensações não informadas ao aluno.                                                                                             |
| Monitoramento  | Novas atividades, análises concluídas, eventos, erros e pendências; leitura por treinador e acesso ao recurso autorizado.                                                                                                       |
| Configurações  | Conta, autorização, conexão Garmin, última sincronização, erros e desconexão.                                                                                                                                                   |

## Ampliação autorizada — TrainingPeaks e treino para vários alunos

Em 26/12/2026, o responsável técnico autorizou avançar o discovery de uma entrega que reúna seleção de atletas TrainingPeaks, associação/criação de alunos locais, leitura conjunta com Garmin e criação de um treino para vários destinatários. Leitura e criação devem ser entregues juntas; não se trata de autorização geral para todo o MVP 2.

Proposta: um único cadastro por aluno/treinador, associações separadas por fonte e seleção explícita de quem terá dados lidos. O treinador confirma criar cadastro ou associar a existente; ausência de e-mail permanece pendência, sem inventar identidade ou ativar vínculo/consentimento. No planejamento, criar estrutura comum versionada, selecionar vários alunos, revisar metas/data por aluno e acompanhar publicação individual. Não gerar prescrição autônoma por IA nem publicar automaticamente no ecossistema Garmin.

Ainda não implementado. [ADR-013](../decisions/adr-013-trainingpeaks-planning.md) e [fluxos TrainingPeaks](../integrations/trainingpeaks.md) detalham alternativas, critérios e gate antes de código/migration. Acesso à conta de teste foi comprovado, mas coleta e publicação não foram validadas. Uso real de automação e dados continuam condicionados às autorizações aplicáveis.

## Fora do escopo

Pagamentos, assinaturas, finanças, aplicativo nativo, portal completo do aluno, biblioteca avançada, prescrição completa, envio de treinos Garmin e comparação avançada prescrito/executado. MVP 2 não demanda entidades ou endpoints antecipados.

## Referências visuais — inspecionadas

Na inspeção inicial o repositório continha somente `.git`; as imagens estavam fora dele. Após o usuário informar o caminho Windows, o ZIP foi localizado em `/mnt/c/Users/Paulo Lucas/Downloads/Plataforma de Inteligência Esportiva — Protótipo-png.zip`. As oito imagens foram inspecionadas individualmente e, a pedido do usuário, copiadas sem alteração para [docs/design/references](../design/references/). Esses PNGs versionáveis são a fonte de verdade visual para o design system e os layouts do sistema. O ZIP original foi preservado; a implementação não depende de seu caminho externo.

SHA-256 do ZIP: `58f179ab942d26aa3059492c8a97bacffa615a5426fd1ebd752045f9f8079b1b`.

| Referência                                                                                                                | Dimensão em pixels |
| ------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| [Dashboard do coach — modo escuro.png](../design/references/Dashboard%20do%20coach%20%E2%80%94%20modo%20escuro.png)       | 2880 × 2080        |
| [Dashboard do coach — modo claro.png](../design/references/Dashboard%20do%20coach%20%E2%80%94%20modo%20claro.png)         | 2880 × 2080        |
| [Análise esportiva — modo escuro.png](../design/references/An%C3%A1lise%20esportiva%20%E2%80%94%20modo%20escuro.png)      | 2880 × 3830        |
| [Análise esportiva — modo claro.png](../design/references/An%C3%A1lise%20esportiva%20%E2%80%94%20modo%20claro.png)        | 2880 × 3830        |
| [Atividades dos alunos — modo escuro.png](../design/references/Atividades%20dos%20alunos%20%E2%80%94%20modo%20escuro.png) | 2880 × 2000        |
| [Atividades dos alunos — modo claro.png](../design/references/Atividades%20dos%20alunos%20%E2%80%94%20modo%20claro.png)   | 2880 × 2000        |
| [Feedback do treinador — modo escuro.png](../design/references/Feedback%20do%20treinador%20%E2%80%94%20modo%20escuro.png) | 2880 × 3120        |
| [Feedback do treinador — modo claro.png](../design/references/Feedback%20do%20treinador%20%E2%80%94%20modo%20claro.png)   | 2880 × 3120        |

### Identidade observada

- Sidebar vertical com logotipo BalduTraining, ícones lineares, item ativo sobre superfície arredondada e Configurações junto ao rodapé. Conteúdo principal separado por borda vertical.
- Tema escuro com fundo quase preto, sidebar grafite e cards ligeiramente elevados por diferença de superfície e bordas discretas. Tema claro com fundo cinza muito claro, sidebar/cards brancos e sombras suaves.
- Cor principal definida pelo responsável técnico: `#EF3338`. Vermelho no nome da marca, ícones ativos, ações principais, seleção de chips e linha de ritmo; verde, âmbar e vermelho distinguem estados, sempre acompanhados de texto.
- Tipografia sans-serif, títulos e métricas em negrito, rótulos secundários em cinza e unidades menores. Família e pesos exatos não podem ser comprovados por PNG; confirmar fonte antes da implementação, sem apresentar uma substituta como original.
- Cards com cantos arredondados, padding consistente, bordas finas, chips em cápsula, inputs de superfície neutra e tabelas compactas com divisórias horizontais. Preservar proporções, densidade e hierarquia; medidas CSS não são recuperáveis com certeza a partir da escala do export.

### Composição por tela

| Tela       | Organização a preservar                                                                                                                                                                                                                                                                  |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Dashboard  | Cabeçalho com período/estado Garmin/tema; cinco cards de indicadores; atenção e insights lado a lado; tabela de atividades e bloco de planejamento; faixa inferior de alunos e status.                                                                                                   |
| Atividades | Cabeçalho e aviso de origem; quatro indicadores; busca/chips/filtros; tabela larga com scroll interno e painel de detalhamento rápido à direita.                                                                                                                                         |
| Análise    | Breadcrumb e resumo da atividade; seis métricas; gráfico principal de ritmo vermelho com média tracejada e pontos de eventos; três cards para FC/cadência/elevação; segmentos e splits; insights e observações. AI Coach ocupa coluna lateral própria com contexto, sugestões e entrada. |
| Feedback   | Atividades recentes em chips; duas colunas para registro técnico e validação; resumo com quatro métricas; pontos de atenção por atividade/km/intervalo, observações e decisões; histórico em tabela ao final.                                                                            |

Os pares dark/light preservam organização e conteúdo, alterando superfícies, contraste e sombras. Os PNGs são referências de aparência, não código-fonte nem prova de interação funcional.

### Implicações funcionais sem ampliação do MVP

O Feedback separa validação do evento observado (correto/parcial/incorreto) da validação da hipótese causal (inclui “não sei”), com contexto opcional e histórico. O modelo deve preservar essa distinção. Observações podem apontar atividade inteira, quilômetro ou intervalo, e precisam distinguir observação do coach de informação confirmada pelo aluno.

A análise mostra métricas de resumo mesmo quando séries temporais estão indisponíveis; a ausência deve ser explícita, sem inferir uma série a partir de média/máxima. Comparações aproximadas são rotuladas e não substituem métricas exatas.

“Planejamento”, “Treino prescrito” e “MVP 2” aparecem como placeholders: não autorizam prescrição ou envio de treinos. “Pré-visualizar estado” e “Simular erro ao salvar” são controles do protótipo, não requisitos de produção. Rótulos de arquivo FIT real e integração inativa demonstram separação de origem, mas screenshots não fornecem arquivo FIT nem comprovam a realidade dos dados; não copiar números nem tratar exemplos como dados reais. O contexto mestre prevê importação manual de FIT para desenvolvimento na SPRINT 05, somente quando essa sprint for autorizada, com validação e limites de segurança.

### Pendências para implementação visual

Não há referências de mobile, convites, login, gestão completa de alunos ou configurações. Derivar essas telas da identidade existente quando seu escopo for aprovado, apresentando adaptações; não criar outro design system. Validar responsividade, foco, contraste e estados interativos em browser. Evitar reproduzir clipping de tabelas e scrollbars do export como se fossem regra visual; preservar densidade e permitir acesso integral aos dados. Confirmar fonte, asset original do logotipo e persistência do tema antes da UI. Cor principal fixa: `#EF3338`; demais cores e medidas deverão ser amostradas e comparadas na implementação, sem presumir tokens originais.

## Política dos dados

Distinguir fato observado, evento determinístico, hipótese e recomendação para avaliação do treinador. Dados demonstrativos sempre marcados como sintéticos na origem, API e UI. Conclusão de convite não significa conclusão de sincronização. Decisões esportivas continuam com o treinador.

## Navegação

Sidebar: Dashboard, Alunos, Planejamento, Atividades, Análise Esportiva, Assistente IA, Central de Monitoramento e Configurações. Feedback acessível pelo contexto da atividade ou aluno. Funcionalidades futuras devem indicar desenvolvimento claramente; não criar rotas decorativas.

## Estados independentes

- Convite: pendente, utilizado, expirado, revogado.
- Vínculo: pendente, ativo, encerrado.
- Garmin: não conectada, aguardando autorização, conectada, erro, desconectada.

Aceite ativa o vínculo, não a conexão Garmin. Sincronização é eventual; conexão concluída não promete atividade recebida instantaneamente.

## Gate desta entrega

SPRINTS 00–03 aprovadas e mescladas. SPRINT 02 entregou: login Google/OIDC e gestão de alunos isolados por treinador, com login fictício local autorizado para os testes atuais; ativação Google real adiada. SPRINT 03 entregou verificação/aceites demonstrativos e encerramento do vínculo. SPRINT 04 autorizada para infraestrutura Garmin/mock, implementada em revisão; SPRINTS 05–11 não autorizadas. Textos jurídicos reais, retenção produtiva, verificação real do aluno e acesso Garmin permanecem pendentes.

## Entrega demonstrativa de convites — SPRINT 03

Convite de aluno preexistente, nome/e-mail fictícios, código simulado consultável apenas pelo coach dono, aceites independentes versionados e confirmação com Garmin não conectada. Página pública sem sidebar/conta de treinador, nos dois temas e responsiva. Convite de 48 horas, resgate único para jornada de 30 minutos e código de dez minutos/cinco erros. Reemissão e alteração de destinatário revogam acessos pendentes. Retirada pública dos aceites encerra vínculo e mantém histórico; acesso de encerramento separado, de sete dias, com recuperação por reemissão manual pelo coach. Tudo limitado ao demo local; não há e-mail, termos reais ou integração oficial antecipados. Ver [ADR-003](../decisions/adr-003-invitations-consents.md).

## Entrega demonstrativa Garmin — SPRINT 04

Após aceites, aluno pode autorizar/recusar conexão fictícia em simulador explicitamente BalduCore, sem conta real Garmin. Coach acompanha estados no perfil/lista/Configurações e pode simular recebimentos/falhas; dados chegam ao envelope mínimo por worker assíncrono, com duplicidade/revisões controladas. Vínculo ativo, conexão autorizada e atividade recebida são estados distintos. Desconexão mantém vínculo; retirada do acompanhamento encerra vínculo e bloqueia conexão imediatamente. Revogação de teste pendente/falha permanece visível e não permite nova coleta. Recuperação de conexão usa novo convite restrito e verificação demo, sem duplicar aceites ou criar portal. Histórico e análises detalhados continuam futuros. Integração oficial bloqueada até aprovação/documentação/credenciais.

## Incremento da SPRINT 05 — em revisão

Decisões aprovadas no [ADR-005](../decisions/adr-005-activities-fit.md): métricas resumidas em Activity, amostras/splits relacionais com FK composta e publicação de revisão atômica; conexão opcional para origem manual_fit e vínculo direto obrigatório. FitImport registra hash por coach, staging normalizado temporário, estado/tentativas/fencing e atividade resultante. Consulta e publicação exigem vínculo ativo e aceites vigentes, com isolamento por treinador.

FIT usa SDK oficial em thread limitada, somente demo local/arquivos sintéticos; bruto, GPS e identificadores externos são descartados. Fila existente atende mock e FIT independentemente de autorização Garmin; encerramento cancela importações pendentes, desconexão Garmin não cancela importação manual. Dados ausentes não são estimados. Histórico/detalhes paginados não incluem gráficos, análise determinística de eventos ou IA das próximas sprints. Integração oficial e uso produtivo continuam dependências externas e de revisão.

## Incremento da SPRINT 06 — em revisão

[ADR-006](../decisions/adr-006-sports-analysis.md) aprovado: SportsAnalysis persistido com FK composta, revisão/hash/algoritmo, estado e snapshot validado de métricas/eventos/evidências. Worker/fila existentes fazem processamento após publicação, sem cálculo de métricas por IA. Consultas autorizadas e comparação reaplicam vínculo/aceites; revisão obsoleta e retirada impedem resultado tardio. Gráficos sincronizados usam somente séries recebidas, com redução visual que preserva extremos/lacunas; cálculos usam resolução integral. Seleções não interpolam fronteiras e distinguem cronômetro/decorrido. Regras são heurísticas demonstrativas, sem causa ou diagnóstico. IA, feedback e MVP 2 permanecem fora desta implementação.

## Incremento da SPRINT 08 — aprovado e mesclado

[ADR-008](../decisions/adr-008-coach-feedback.md) aprovado. CoachFeedback representa um diário por atividade; CoachFeedbackRevision mantém snapshots JSONB validados e revisões imutáveis pela API, com autor derivado da sessão, revisão/hash da atividade e análise opcional. FKs compostas impedem associação a outro coach/aluno/atividade; transação com lock do vínculo, elegibilidade, controle otimista, revisão e auditoria evita sobrescrita concorrente e publicação parcial. Contexto antigo fica explícito e não reaplica avaliações silenciosamente. Leitura, histórico e edição exigem vínculo ativo/aceites vigentes; dados continuam demonstrativos.

Tela contextual preserva dark/light, sidebar e cards das referências; resumo real, textos opcionais, pontos com origem explícita e intervalos validados, avaliações dos eventos determinísticos disponíveis e histórico somente leitura. Perfil agrega diários por atividade. Não há nota independente de atividade ou validação de hipótese gerada por IA (DT-IA-01), prescrição, notificações ou envio ao aluno. Exclusão/retencão produtiva permanecem pendentes; histórico não é armazenamento eterno obrigatório. Detalhes de execução e testes no README/roadmap.

## Incremento da SPRINT 09 — aprovado e mesclado

[ADR-009](../decisions/adr-009-monitoring.md) aprovado. MonitoringEvent é projeção persistida com destinatário coach, vínculo e referências tipadas por FKs compostas. Produtores projetam publicação/conclusão/falha/recuperação/feedback na mesma transação; chave estável, assinatura e versão impedem duplicatas e preservam leitura/ordenação quando não há mudança. Consulta SQL parametrizada revalida fonte, contexto, vínculo e consentimentos, com contadores/lista no mesmo escopo. Leitura exige versão atual e não resolve pendência por si.

Central funcional na sidebar, filtros e paginação, atualização manual, contextos obsoletos identificados e eventos agrupados. Ausência de feedback significativo atual gera pendência após análise concluída; salvar resolve, limpar ou mudar revisão pode reabrir. CLI explícita e limitada concilia fontes antigas, sem escrita em GET ou varredura global. Sem dados de IA, envio externo ou dashboard consolidado. Detalhes de operação/testes/limitações no README e roadmap; aceite final pendente.

## SPRINT 10 — dashboard consolidado mesclado

[ADR-010](../decisions/adr-010-dashboard.md) aprovado; implementação aprovada e mesclada no PR #12. Read model calculado de cadastros, vínculos/aceites, conexões, atividades/análises e monitoramento existentes. GET /dashboard usa snapshot Repeatable Read, autorização por recurso, totais completos e prévias limitadas; não cria tabelas, migrations ou contadores persistentes.

Alunos/conexões são atuais, esportes usam início UTC e pendências usam atualização sem modalidade. Volume mantém null/zero, cobertura e proveniência. Atenção exige análise da revisão/hash/algoritmo atuais; conteúdo inválido torna o indicador derivado indisponível. Retirada remove acesso esportivo e conexão, preservando a gestão cadastral autorizada. UI deixa explícitos dados sintéticos, Garmin oficial indisponível, IA adiada e planejamento MVP 2. Detalhes de operação e validação no README/roadmap; SPRINT 11 não iniciada.

## Preparação da SPRINT 11

SPRINT 10 aprovada e mesclada; plano de qualidade no [ADR-011](../decisions/adr-011-pilot-readiness.md). A proposta mantém a arquitetura existente e recomenda piloto técnico local com dados sintéticos. Revisões de autorização/UX/operação, ensaio isolado de recuperação e ativação de CI serão delimitados após aprovação. Google real, Garmin oficial, políticas produtivas e IA DT-IA-01 permanecem pendentes; preparação técnica não equivale a autorização para dados reais/deploy ou entrega integral do MVP 1.

## SPRINT 11 — qualidade em revisão

ADR-011 aprovado para piloto técnico local sintético. Ensaio isolado de migrations/backup/restore, verificação de conteúdo cifrado/fila, medições delimitadas, sanitização de erros e melhorias de foco/tabelas estão implementados em revisão no PR #13. Ver [operação e evidências](../operations/pilot.md). Arquitetura/contratos de domínio preservados, sem fornecedor/dependência/migration nova. CI autorizado tem publicação bloqueada pelo escopo da credencial; template preparado não é CI executado. Nenhum deploy ou uso real autorizado; IA DT-IA-01 e políticas/integrações reais continuam pendentes.

## Entrada do treinador por e-mail/senha — 2026-12-26

Responsável autorizou substituir os acessos fictícios no piloto local por sua própria conta. Primeiro cadastro local com nome/e-mail/senha e entrada/saída implementados para revisão. Aluno continua exclusivamente na jornada de convite; não recebe credencial de treinador. Cadastro público e recuperação por e-mail não foram entregues. Autenticação local não indica conexão Garmin/TrainingPeaks ou envio de e-mail ativo. Ver ADR-012.

## Piloto individual Garmin Personal — 2026-12-26

Autorizado validar a própria conta do responsável enquanto aguarda Business. O perfil do aluno permite confirmação de uso pessoal, conexão, sincronização manual de até 20 atividades recentes e desconexão; Configurações contém um atalho. Dados são reais, identificados como Garmin Personal; primeiro incremento importa resumos, sem curvas/splits reconstruídos ou histórico completo. Acesso não é oferecido a outros alunos e não substitui a futura jornada de convite/autorização Business. Chave privada reutilizada do Diazen por instrução explícita, sem copiar contas ou configurações daquele produto.

### Fluxo local corrigido — treinador Arthur, aluno titular Garmin

Treinador e titular Garmin são pessoas/perfis distintos no teste: entrar como Arthur, cadastrar o responsável como aluno, abrir seu perfil e usar Convite e conexão Garmin. A chave privada já autorizada é usada nesse cadastro, sem envio de e-mail nesta etapa. Primeiro vínculo da chave fica fixo ao aluno selecionado; não se cria atleta a partir do treinador e não se permite usar a chave em outros alunos. O fluxo comercial de convite/autorização Business continua pendente.
