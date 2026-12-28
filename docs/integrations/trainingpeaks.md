# TrainingPeaks — seleção de alunos, leitura e planejamento em lote

Status: discovery autorizado e proposta para revisão, 26/12/2026. Nenhuma integração de produto implementada. [ADR-013](../decisions/adr-013-trainingpeaks-planning.md) contém alternativas e limites de responsabilidade.

## Direção do piloto — 27/12/2026

Cada aluno pode ser acompanhado exclusivamente pela Garmin ou exclusivamente pelo TrainingPeaks. A ausência da outra conexão é esperada. Para o TrainingPeaks, o treinador seleciona quais atletas autorizados da própria carteira serão vinculados ao BalduCore. O aluno pode participar sem possuir Garmin.

A prioridade de leitura inclui treinos planejados, atividades realizadas, resultados e comentários associados a cada treino. Preservar autoria, data e origem quando disponíveis. Comentários importados ficam distintos das notas internas do BalduCore. Validar a disponibilidade de cada campo antes de incluí-lo. Uma segunda importação deve atualizar o registro da mesma origem sem duplicá-lo.

O acesso via sessão da conta do professor configurada no ambiente é uma proposta temporária, condicionada à permissão para esse método. Até lá, usar exportações autorizadas para validar a importação. A futura migração para a API oficial deve preservar as associações entre alunos, treinos e comentários.

## Evidência e limites atuais

Uma sessão isolada do Agent Browser autenticou a conta de teste de treinador. A interface disponibilizou calendário, gerenciamento de atletas, biblioteca e um atleta chamado Example Client. Confirmar o acesso não prova que conseguimos importar todos os resultados ou publicar treinos. Nenhuma criação, publicação, importação ou edição de atleta foi realizada nesta descoberta.

O TrainingPeaks disponibiliza [API para desenvolvedores aprovados](https://help.trainingpeaks.com/hc/en-us/articles/234441128-TrainingPeaks-API); o responsável informou pedido sem resposta há meses. Seus [termos publicados](https://www.trainingpeaks.com/static-files/trainingpeaks-terms-of-use/2026-07/trainingpeaks-terms-of-use.pdf) restringem automação/extração. A conta de teste não elimina essa condição. Não contornar CAPTCHA, MFA, limites, controles de acesso ou restrições do produto. A possibilidade de [exportar dados](https://help.trainingpeaks.com/hc/en-us/articles/204985370-Data-Export) não garante que o navegador exponha séries completas ou todas as métricas.

## Fluxo do treinador: quais alunos acompanhar

Em Alunos, ação **Associar ao TrainingPeaks**:

1. Conectar a conta do treinador. Mostrar qual conta está ativa e quando foi verificada; não apresentar senha/cookie ao frontend.
2. Consultar somente o catálogo mínimo autorizado: identificador externo estável e nome, além de contato quando disponível/necessário. Não coletar históricos esportivos de todos os atletas nesta descoberta.
3. Exibir busca e seleção múltipla, com nome externo, aluno local associado e situação da leitura. Evitar opção global selecionada por padrão; seleção entre páginas precisa mostrar o conjunto efetivo antes de confirmar.
4. Para cada selecionado, escolher **Associar a aluno existente** ou **Criar no BalduCore**. Prévia permite corrigir associação antes de salvar. E-mail igual pode sugerir candidato, mas nunca comprova identidade.
5. Novo cadastro usa o nome confirmado e exige e-mail conforme o contrato atual; ausência é pendência de preenchimento, sem inventar endereço. Criar Athlete e vínculo pendente atomicamente, conservando convite e aceites.
6. Atleta já associado na mesma conexão é identificado e não cria outro cadastro. Associação ambígua, conta externa diferente ou ID ausente impede confirmação; nome não substitui ID estável.
7. Seleção indica intenção de leitura, não autorização. Exibir **Aguardando aceite**, **Pronto para leitura**, **Sessão expirada** ou falha pertinente. Conexão Garmin mantém estado independente.
8. Apenas após associação e autorizações vigentes, **Atualizar dados** permite escolher período limitado. Na prova inicial, a execução é manual. Para o piloto em operação, o fluxo solicitado é automático: o worker consulta periodicamente apenas as associações selecionadas com autorização vigente, mesmo quando o treinador está desconectado do BalduCore. O treinador não precisa exportar arquivos nem iniciar cada atualização. A assinatura Basic do aluno deve ser contemplada. A ativação depende da confirmação de permissão para a leitura automatizada pela sessão do treinador e da validação dos campos disponíveis.

Desmarcar interrompe novas coletas e cancela/rejeita trabalhos ainda não iniciados. Não apagar histórico silenciosamente nem tratar isso como revogação Garmin. Reassociação exige revisão explícita, auditoria e invalidação de jobs antigos; não transferir atividades ou avaliações de um aluno para outro automaticamente.

## Um aluno, duas fontes

```mermaid
flowchart LR
  G[Garmin oficial ou mock identificado] --> O[Registros de origem]
  T[TrainingPeaks: atletas selecionados] --> O
  O --> N[Normalização e evidências]
  N --> A[Atividade esportiva do aluno]
  A --> D[Análise determinística]
  D --> C[Avaliação do treinador]
  C --> W[Rascunho de treino]
  W --> V[Versão aprovada]
  V --> I[Atribuições individuais]
  I --> P[Publicação TrainingPeaks e conferência]
```

A fonte de cada dado fica visível. Distinguir treino planejado, atividade executada e relação entre ambos. Ausência de resultados no TrainingPeaks não transforma o prescrito em execução. Séries não disponíveis continuam indisponíveis; não copiar a meta como frequência cardíaca/ritmo medido.

Idempotência dentro da mesma fonte utiliza identidade externa e revisão confirmadas. Uma atividade replicada de Garmin para TrainingPeaks pode ser a mesma execução: não somar duas vezes nem fundir só por proximidade de horário/distância. Evidência forte de identidade permite associação; sem ela, apresentar possível duplicata e exigir confirmação. Totais por fonte continuam identificados; um total consolidado deve explicitar cobertura e ficar indisponível quando a resolução de duplicidade não for confiável.

Após associação confirmada, conservar registros das duas fontes e referências por métrica. Conflitos de unidade, tempo decorrido/cronômetro ou valores não são resolvidos por média nem sobrescrita silenciosa. Definir origem selecionada e motivo; revisão dos dados invalida análises antigas pelo mecanismo de versão/hash, preservando o histórico de feedback.

## Um treino para vários alunos

No Planejamento, um fluxo mínimo, sem calendário ou biblioteca avançada novos:

1. Criar rascunho com modalidade, nome e blocos: aquecimento, esforço, repetição, recuperação e desaquecimento. Duração/distância e metas opcionais explícitas; validar combinações suportadas pelo editor externo.
2. Selecionar os alunos locais desejados, com busca. Mostrar associação TrainingPeaks, elegibilidade, zonas disponíveis e impedimentos por destinatário.
3. Escolher data e referência de fuso; individualizar quando necessário. Um mesmo treino significa estrutura compartilhada, não necessariamente a mesma velocidade para todos.
4. Metas relativas usam zonas confirmadas do próprio aluno e sua versão. Sem zonas necessárias, bloquear esse destinatário ou permitir ao treinador definir metas absolutas conscientemente. Não inferir FTP, FC máxima, ritmo-limite ou experiência ausentes.
5. Exibir prévia por aluno: identidade local/externa, data/fuso, estrutura e metas finais. Congelar versão e atribuições na confirmação. Editar posteriormente exige nova versão e nova revisão; nada muda retroativamente no calendário.
6. Primeiro salvar no BalduCore; publicação externa é ação explícita. Enfileirar intenções individuais autorizadas, com limite de lote configurado e validado na implementação.
7. Worker opera um destinatário por vez na sessão do treinador, confirma conta/atleta/data antes de gravar e verifica o conteúdo após salvar.
8. Mostrar resultado por aluno e resumo do lote: confirmado, pendente, falhou ou precisa de revisão. Reprocessar somente os itens elegíveis; não duplicar os já confirmados.

Exemplo conceitual: estrutura "10 min leve + 6 × (2 min esforço / 1 min recuperação) + 5 min leve" para três alunos fictícios. A prévia deve deixar claro como cada meta é expressa; exemplo não é treino autorizado a publicar, recomendação individual ou evidência de compatibilidade do editor.

## Persistência candidata e operação

| Conceito                    | Responsabilidade / invariante                                                                                                                                                |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TrainingPeaksConnection     | Identidade da conta do coach, estado da sessão e referência protegida ao runtime; uma conta ativa por treinador no primeiro incremento.                                      |
| ExternalAthleteLink         | Identificador externo no escopo da conexão, Athlete local, seleção de leitura e versão da associação. Estados de consentimento vêm do domínio, não do nome no TrainingPeaks. |
| ActivitySourceRecord        | Identidade/revisão/origem e evidências do registro recebido; relação com atividade normalizada sem perder conflitos ou revisões.                                             |
| PlannedWorkoutVersion       | Estrutura imutável confirmada; rascunhos editáveis não alteram essa versão.                                                                                                  |
| WorkoutAssignment           | Aluno, versão, data/fuso, metas finais e referência das zonas usadas; planejado permanece diferente de executado.                                                            |
| PublicationIntent / Attempt | Uma intenção por atribuição/versão/destino, tentativas, estado, evidência mínima de conferência e resultado externo quando disponível.                                       |

São conceitos propostos, não migrations aprovadas. Validar tabela versus documento/snapshot com os casos concretos antes de criar schema. Activity hoje ainda carrega FK de GarminConnection, e ActivitiesService só aceita garmin_mock/manual_fit: implementar TrainingPeaks exige migração e revisão dos consumidores, filtros, dashboard, testes e elegibilidade; não basta adicionar um valor na UI. Preservar dados existentes, FKs de tenant e histórico de análises/feedback.

Reutilizar a fila PostgreSQL e o backend modular. O navegador é runtime externo ao domínio, executado por processo dedicado, sem novo microsserviço. API autentica e cria intenção; não recebe comandos arbitrários de navegador/seletores do cliente. Runtime local na prova; distribuição de sessões para treinadores remotos é decisão operacional posterior, sem promessa de operação SaaS pronta.

Uma operação por conexão com lease/fencing no banco, mesmo com vários processos. Antes de cada efeito, revalidar coach, identidade externa, associação, seleção, vínculo, finalidade e versão da intenção. Sessão expirada requer intervenção; erro de seletor, aluno incerto ou contexto inesperado interrompe a operação em vez de tentar adivinhar.

Timeout após possível salvamento gera needs_review e consulta de reconciliação. Não habilitar retries cegos da fila para esse estado. Mesmo com chave idempotente local, UI sem confirmação externa não garante exatamente uma publicação. Reconciliação deve confirmar identidade, data e estrutura; se não houver evidência suficiente, o treinador confere manualmente. Não usar presença de título semelhante como prova única.

## Credenciais e consentimentos

TRAININGPEAKS_TEST_USERNAME/PASSWORD no .env ignorado são apenas da conta de teste. Não imprimir valores, passá-los como argumentos de terminal, salvar em scripts ou expor cookies/state no frontend. Não copiar o .env para esta branch/worktree. Cada coach terá sessão isolada; política de persistência/criptografia/expiração deve ser revisada antes de operação com múltiplos usuários. Evitar screenshots/HTML bruto com dados pessoais em logs.

A seleção do coach não substitui a finalidade e os aceites aplicáveis ao tratamento dos dados dos alunos. Verificar se os documentos vigentes cobrem a nova fonte; versionar quando necessário, sem assumir que o aceite Garmin cobre o TrainingPeaks. Dados reais e termos produtivos continuam dependências externas. Testes de integração usam apenas material sintético e não enviam mensagens/treinos a terceiros.

## Aceite e testes obrigatórios

- Coach A não lista, associa, coleta ou publica para recursos de B, inclusive jobs e tentativas antigas.
- Seleção parcial lê só os atletas confirmados/elegíveis. Desmarcar ou revogar durante espera/execução impede efeitos posteriores; revalidar após operações assíncronas.
- Criar/associar é atômico e idempotente por identidade externa. Sem e-mail ou associação confiável, exigir correção; conta externa trocada invalida a sessão para jobs antigos.
- Repetição da leitura não duplica dados; revisões atualizam origem e análise corretamente. Cópias entre plataformas não inflam volume; ambiguidade e conflitos são explícitos.
- Um modelo para três alunos preserva estrutura e individualiza metas/data. Zonas ausentes e aluno inelegível bloqueiam apenas os destinatários correspondentes, com prévia clara.
- Reenvio do mesmo lote não cria novas intenções para itens já confirmados. Falha após possível salvamento passa por reconciliação; não publicar duas vezes em timeout ou retomada.
- Alterar rascunho, associação ou zonas não muda um treino já confirmado silenciosamente. Nova versão requer revisão; publicação externa existente não é atualizada/apagada automaticamente.
- Sessão expirada, MFA, mudança de DOM, falha parcial e worker concorrente têm saída controlada. Logs não contêm credenciais/cookies/links secretos.
- Regressão Garmin/FIT, consentimentos, cálculos, feedback e dashboard; migration em banco vazio/existente e atualização de tipos/lint/build/E2E antes de entregar implementação.

Próximo gate: revisar ADR-013 e preparar um cenário concreto de leitura/publicação no atleta de exemplo. Ainda não existe treino revisado e autorizado para gravar na conta externa.

### Conferência de uma exportação autorizada

Em Settings do atleta selecionado, use Export Data → Workout Summary para obter o CSV de um período curto. Com o arquivo fora do Git, execute `python3 scripts/inspect-trainingpeaks-export.py caminho/arquivo.csv`. A ferramenta informa os cabeçalhos e quantos registros têm valor em cada coluna, sem importar registros ou imprimir valores dos treinos. Compare o resultado com uma atividade conhecida antes de mapear unidades, datas, identidade ou comentários. A disponibilidade de um campo textual não comprova autoria nem preservação das respostas de uma conversa.

### Alternativa automática de alcance parcial — calendário por atleta

O [Calendar Sync](https://help.trainingpeaks.com/hc/en-us/articles/204072184-Sync-your-calendar) permite assinar o calendário pessoal Premium por uma URL privada. A janela documentada contém cinco dias anteriores e quatorze futuros, com atualização que pode levar até 24 horas. O conteúdo documentado inclui treinos e eventos. Comentários, resultados detalhados e publicação de prescrições continuam dependentes de outra capacidade confirmada. Este caminho altera a configuração inicial para uma associação por atleta e exige decisão do responsável antes de implementar. Tratar a URL de assinatura como segredo.
