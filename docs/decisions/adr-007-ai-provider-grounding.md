# ADR-007 — Assistente IA, escolha de provedor e evidências autorizadas

Status: adiado por decisão do responsável técnico em 2026-11-19; proposta não aprovada. SPRINT 07 registrada como débito técnico DT-IA-01 no roadmap. Nenhum fornecedor/modelo/SDK, orçamento ou envio externo aprovado. Conteúdo abaixo preservado para revisão na retomada; preços e alternativas precisam de revalidação.

## Problema e base confirmada

A SPRINT 06 oferece métricas determinísticas, segmentos e snapshots versionados de análise/eventos. Falta interpretação contextual em linguagem natural e investigação histórica orientada por perguntas. O LLM não deve calcular métricas básicas, escolher sozinho quais alunos consultar ou transformar hipóteses em fatos. O dashboard continua exclusivo do treinador e o modo atual permanece demonstrativo.

As referências Análise esportiva dark/light já inspecionadas contêm coluna AI Coach com seleção contextual, perguntas sugeridas e respostas; manter essa geometria, sidebar, tokens e responsividade. A entrada Assistente IA abre uma página funcional com escolha explícita de aluno/atividade/período, reutilizando o mesmo backend. Feedback/validação do treinador pertence à 08; não adicionar prescrição, envio Garmin, navegação web ou agentes autônomos.

## Revisão dos provedores — fontes públicas consultadas

São alternativas, não integrações já disponíveis no projeto. Não há benchmark BalduCore, chamada de geração, credencial configurada pela preparação ou evidência para declarar um fornecedor superior em análise esportiva.

| Alternativa            | Encaixe no MVP                                                                                          | Pontos a avaliar                                                                                                                                                                                     |
| ---------------------- | ------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| OpenAI API             | Structured Outputs/JSON Schema e integração backend por SDK oficial; candidato a baseline: GPT-6.2 Sol. | Avaliar fidelidade às evidências, recusas e custo real incluindo tokens de raciocínio. Não presumir retenção zero nem acesso do projeto a todos os modelos.                                          |
| Anthropic API (Claude) | Structured Outputs e SDK TypeScript; candidato de referência de preço: Claude Sonnet 5.5.               | Rodar os mesmos testes; conferir suporte do modelo/versão ao schema utilizado. Nenhuma superioridade de texto ou raciocínio foi demonstrada neste produto.                                           |
| Gemini Developer API   | Structured Outputs/JSON Schema e SDK JavaScript; exemplo econômico: Gemini 3.5 Flash-Lite.              | Distinguir conta/API paga de serviços não pagos e avaliar qualidade nesta tarefa. O preço deste modelo não representa todos os modelos Google nem equivalência de capacidade com os demais exemplos. |
| Mock local             | Contrato determinístico para desenvolvimento, falhas e testes, sem enviar contexto ao fornecedor.       | Identificar resposta simulada; não comprova qualidade de LLM real nem permite declarar homologação da interpretação em produção. Não substituir silenciosamente provedor real com falha.             |

OpenAI e Anthropic documentam não usar entradas/saídas de suas APIs comerciais para treinamento por padrão, com condições/opções específicas. Isso não equivale a ausência de retenção: a documentação OpenAI descreve logs de abuso e controles adicionais sujeitos a aprovação. Google distingue uso de conteúdo entre serviços pagos e não pagos; seus termos orientam não enviar dados sensíveis/confidenciais/pessoais aos serviços não pagos. Qualquer uso real exige revisar produto/conta/contrato/região/retenção aplicáveis, sem presumir conformidade pela escolha da marca. Nesta fase, somente contexto e perguntas sintéticos.

### Ilustração de custo, não benchmark

Referência pública em USD, cobrança Standard de texto, entrada sem cache e contexto curto. Exemplos consultados em 18/11/2026; não são preços contratados nem escolha aprovada.

| Modelo de referência  | Entrada / 1 milhão tokens | Saída / 1 milhão tokens | 1000 consultas de 4000 tokens de entrada + 1000 tokens de saída faturável cada |
| --------------------- | ------------------------: | ----------------------: | -----------------------------------------------------------------------------: |
| GPT-6.2 Sol           |                     US$ 2 |                  US$ 10 |                                                                         US$ 18 |
| Claude Sonnet 5.5     |                     US$ 2 |                  US$ 10 |                                                                         US$ 18 |
| Gemini 3.5 Flash-Lite |                  US$ 0,30 |                US$ 2,50 |                                                                       US$ 3,70 |

Cálculo local: 4 × tarifa de entrada + 1 × tarifa de saída. A hipótese de saída inclui todos os tokens faturáveis; raciocínio adicional, contexto maior, retries, ferramentas, caching, tráfego, tributos e câmbio podem alterar a fatura. Os três modelos não são equivalentes em capacidade e há outros níveis/preços dentro de cada fornecedor; não concluir que um provedor inteiro é mais barato ou melhor por esta tabela. Reconferir catálogo/preços/peers antes de instalar ou habilitar o adapter.

Recomendação de engenharia: um único adapter real inicialmente, mais mock substituível, e seleção por avaliação com fixtures comuns. OpenAI é uma proposta de baseline por seu contrato documentado de saída estruturada; Claude é alternativa a testar no mesmo escopo, e Gemini pago é candidato se o custo desse modelo for prioritário. Isso é uma proposta operacional, não ranking de qualidade. Escolha do responsável técnico permanece aberta. Não implementar três integrações nem fallback entre fornecedores nesta sprint por inferência.

## Arquitetura proposta e alternativas

| Tema         | Recomendação                                                                                                                                                                                                                                                                                                                             | Alternativa / trade-off                                                                                                                                                                                                                                                                               |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Integração   | AIProvider interno, um SDK oficial do fornecedor escolhido e MockAIProvider explicitamente identificado. Schema/contrato do domínio independentes do payload externo.                                                                                                                                                                    | AI SDK unifica provedores e validação estruturada; adiciona dependência/camada sem necessidade de múltiplos adapters inicial. AI Gateway adiciona serviço/credencial e intermediação; não necessário no monólito local. Decidir biblioteca após escolher fornecedor, sem instalação nesta preparação. |
| Execução     | pg-boss no mesmo PostgreSQL/worker, com fila AI separada da ingestão/análise para que uma chamada de LLM não bloqueie FIT/Garmin. Sem microsserviço ou Redis.                                                                                                                                                                            | Mesma fila/concorrência única é mais simples, mas uma geração lenta retarda o processamento esportivo. Requisição HTTP síncrona simplifica estados, mas dificulta retry/recovery/cancelamento e isolamento de custo.                                                                                  |
| Persistência | AIRun com estado, requestKey/hash de payload, prompt/provider/model version, referências de contexto, uso/custo e resposta validada; AIRunActivity com FKs compostas de coach/aluno/atividade para rastrear cada entrada/revisão. Claims tipados no snapshot JSONB, sem AIInsight independente até existir necessidade de revisão na 08. | Somente JSONB de IDs simplifica escrita, mas perde integridade relacional das referências; tabela de insight por frase antecipa estados/joins ainda sem consumidor.                                                                                                                                   |
| Resposta     | Publicar só saída validada completa, com referências verificadas e fato/evento/hipótese/recomendação separados; valores numéricos apresentados a partir do catálogo determinístico.                                                                                                                                                      | Streaming de texto livre reduz percepção de espera, mas pode expor métricas/afirmações antes da validação. Adiar streaming de conteúdo não validado.                                                                                                                                                  |
| Memória      | Histórico de execuções do coach no escopo de um aluno; no máximo três interações anteriores, somente se referências continuam atuais/autorizadas. Thread identificada e consultada no escopo coach/aluno; sem memória longa implícita.                                                                                                   | Histórico irrestrito aumenta custo e pode carregar dados revogados/obsoletos. Embeddings/RAG externo e banco vetorial são desnecessários para os dados estruturados atuais.                                                                                                                           |

## Construção do contexto e contrato de saída

1. Coach seleciona aluno/atividade ou período e envia pergunta; na análise, a seleção de trecho inclui revisão/hash atuais. Backend autentica, valida CSRF/Origin, limites e autorização por recurso. Modelo não recebe credenciais, conexão Garmin, nome/e-mail, GPS, notas livres do treinador ou acesso direto a banco/HTTP/ferramentas.
2. ContextBuilder consulta somente recursos autorizados. Atividade, análise e trechos devem pertencer à mesma revisão/hash; snapshots obsoletos não entram como atuais. Resumos históricos/volume/diferenças são calculados deterministicamente, com períodos, unidades, modalidade, base temporal, disponibilidade e contagem de entradas explícitas.
3. Limitar contexto a um aluno e até dez atividades por execução, período máximo de 90 dias, e no máximo dois trechos. Se o período exceder o limite, solicitar recorte; não truncar e apresentar soma parcial como histórico completo. Agregações não misturam bases temporais nem modalidades sem discriminar a diferença. Comparação histórica é descritiva, sem atribuir evolução causal.
4. Criar catálogo de fatos/eventos/métricas com IDs efêmeros de evidência e mapa servidor → revisão/hash/ordinais/método. Provedor recebe DTO mínimo e pseudônimo; sem dump de séries/raw FIT ou JSON interno completo. Valores ausentes são declarados, não estimados por LLM.
5. Nome/e-mail/identificadores conhecidos e padrões detectáveis na pergunta são minimizados antes do envio. Texto livre não pode ser garantido anônimo por uma simples regex; manter somente perguntas/contexto sintéticos nesta etapa. Não reutilizar os aceites demonstrativos como autorização para operação com dados reais.
6. Saída estruturada separa fato observado, evento detectado, hipótese e recomendação para avaliação do treinador, com IDs do catálogo e indicação de dados insuficientes. Fatos/eventos e valores numéricos são compostos/verificados pelo backend a partir das evidências; o modelo não cria métricas nem altera dados. Hipóteses são explicitamente condicionais e não diagnósticas, sem sensações atribuídas ao aluno.
7. Validar schema, referências/escopo, disponibilidade, unidades e afirmações numéricas antes de publicar. Referência inexistente, métrica ausente apresentada como conhecida, tentativa de diagnóstico ou saída inválida deve resultar em rejeição/insuficiência, sem renderizar payload bruto. Schema válido não comprova veracidade semântica; avaliar texto livre adversarialmente e não prometer eliminar alucinações por JSON Schema ou prompt sozinho.
8. Revalidar vínculo/aceites e todas as referências/revisões antes de enviar ao provedor e antes de persistir/retornar. Retirada cancela publicação e jobs pendentes; abort de chamada em andamento é melhor esforço e não apaga bytes já enviados ao serviço externo. Rota de leitura também bloqueia contexto revogado e marca obsolescência de execuções antigas.

Estados propostos: queued, processing, retry, completed, failed, cancelled. Idempotência por coach/requestKey com hash do payload; reutilização de chave para outro corpo retorna conflito. Relação de um AIRun com um coach/aluno e várias atividades é explícita. Respostas anteriores do modelo são conteúdo não confiável, não nova autorização nem fonte independente de métricas. Prompts e instruções livres são tratados como dados; não permitir SQL, código, busca web, alteração de treino ou expansão automática de escopo.

## Limites, custo e operação para revisão

Proposta inicial: pergunta até 2000 caracteres, contexto serializado até 32 KiB, saída até 1500 tokens faturáveis conforme capacidade do modelo, timeout externo de 20 s, duas tentativas no máximo (somente erro transitório) e uma geração concorrente por coach; fila AI com concorrência local inicial de uma. Rate limit de 20 solicitações/dia por coach, além de proteção por minuto. Retry de rede não garante que o fornecedor não tenha cobrado a tentativa anterior.

Antes de habilitar chamadas reais, escolher modelo, teto financeiro e tarifas para reserva conservadora do pior caso, incluindo retry; registrar uso efetivo e manter reserva em caso de consumo desconhecido. Sugestão para aprovação: US$ 10/mês no ambiente demonstrativo, não por aluno. Bloquear novas chamadas ao atingir limite calculado. Esse controle não é promessa de valor exato da fatura ou garantia de que alertas do fornecedor sejam hard caps. Mock não consome orçamento externo. Sem cobrança/assinatura de clientes (fora do MVP 1).

Provedor/configuração somente no backend; chaves no ambiente ignorado e nunca no frontend/logs. Dados de contexto/pergunta e resposta podem ser sensíveis mesmo sem nomes; logs só com IDs operacionais/códigos/uso. Histórico local precisa de política de exclusão/retenção produtiva aprovada; controles locais não equivalem a exclusão de logs no fornecedor. Revisar licenças/peers/versões estáveis antes da instalação. Nenhuma chamada externa é necessária para testes unitários/integração/E2E com mock controlado; avaliação real exige aprovação de fornecedor/orçamento e credenciais locais.

## Plano incremental após decisões

1. Aprovar provedor/modelo, biblioteca, limites/orçamento e tratamento de dados; não solicitar chaves em chat.
2. Implementar AIProvider/mock, ContextBuilder, schemas/evidências e cálculo histórico determinístico autorizado; testes de ausência, unidades, mistura de bases e prompt injection.
3. Persistir AIRun/referências e fila AI, idempotência, reserva/limites, retries, estado e cancelamento com fencing. Nenhuma chamada externa dentro de transação longa.
4. Implementar AI Coach contextual e Assistente IA com seleção de aluno/atividade/período, perguntas sugeridas, histórico limitado, resposta categorizada e navegação para evidências; preservar referências dark/light e responsividade.
5. Integrar somente o fornecedor escolhido conforme documentação da versão instalada. Validar recusas/truncamento/JSON/timeout/429/falhas, uso e habilitação explícita. Sem fallback silencioso para outro fornecedor ou mock.
6. Rodar checks, integração/E2E com mock, avaliação real limitada quando autorizada; atualizar docs/PR. Sem iniciar feedback/SPRINT 08.

Critérios de aceitação: respostas vinculadas a métricas reais persistidas e autorizadas (inclusive fixtures sintéticas identificadas), inexistência de acesso A/B em cada recurso/turno, recusa de métricas ausentes, hipóteses distinguíveis, comparação histórica determinística com cobertura conhecida, invalidação por revisão/retirada, idempotência sem duplicar chamadas, orçamento/timeout/concurrency/retry testados e UI utilizável nos três formatos. Avaliação real com casos idênticos de atividade completa/incompleta, dados esparsos, bases diferentes, pergunta fora de escopo, referência inválida, diagnóstico/sensação não informada e tentativa de injeção. Medir aderência, referências válidas, custo e latência; nenhum benchmark de fornecedor foi executado na preparação.

## Fontes oficiais

- [OpenAI: modelo/preço de referência](https://developers.openai.com/api/docs/models/gpt-6.2-sol), [Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs), [tratamento/retencão de dados](https://developers.openai.com/api/docs/guides/your-data).
- [Anthropic: preços](https://platform.claude.com/docs/en/about-claude/pricing), [Structured Outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs), [uso de dados comerciais](https://privacy.claude.com/en/articles/7996868-is-my-data-used-for-model-training).
- [Google: preços](https://aistudio.google.com/docs/pricing), [Structured Outputs](https://aistudio.google.com/docs/structured-output), [termos e uso de dados](https://aistudio.google.com/docs/terms).
- [AI SDK: providers](https://ai-sdk.dev/docs/foundations/providers-and-models) e [saída estruturada](https://ai-sdk.dev/docs/ai-sdk-core/generating-structured-data), consultados para avaliar a alternativa de biblioteca; não instalada por depender de decisão arquitetural do responsável técnico.

Preparação documental apenas: nenhuma dependência, migration, endpoint de IA, chave ou chamada de geração criada/executada. Escolha de provedor e demais propostas permanecem pendentes de revisão.

## Retomada em 29/12/2026

Recorte aprovado: assistente contextual em desenvolvimento, com duas corridas fictícias (voltas/amostras ou resumo), perguntas predefinidas, simulação padrão e OpenAI Responses API opcional. O servidor monta a evidência exclusivamente das fixtures. Nenhuma pergunta livre, identificação, métrica real ou credencial Garmin integra o pedido externo. A rota exige sessão do treinador, CSRF e acesso à atividade aberta. O limite deste piloto é de três consultas por minuto por treinador e até 512 tokens de saída por chamada, com timeout de 20 segundos, sem repetição automática. Isso limita o ritmo de uso, sem representar um teto financeiro mensal.

Configuração local do backend: AI_PROVIDER=mock por padrão. Para teste pago autorizado, definir AI_PROVIDER=openai, OPENAI_MODEL com um modelo Responses disponível no projeto e OPENAI_API_KEY com a chave do projeto. Reiniciar o backend após a troca. Uso do fetch nativo do Node, sem instalar SDK. Em produção a rota fica indisponível. A avaliação paga, termos/consentimentos para dados reais, histórico e assistente independente seguem pendentes.

A investigação no Assistente da sidebar pode solicitar uma interpretação via OpenAI Responses, com pergunta predefinida, resumo e até dez voltas da atividade sintética selecionada. O servidor verifica acesso e origem antes da chamada e acesso antes da resposta. Dados de identificação, dados de saúde diários, texto livre e arquivos brutos ficam fora da requisição. A leitura local de atividades reais e a revisão da agenda continuam independentes do provedor. Consentimento específico, cobertura de saúde ampliada e liberação do provedor em produção seguem pendentes.

## Histórico por atividade · 01/01/2027

O PostgreSQL guarda as consultas respondidas do treinador com pergunta, resposta,
tema, origem, data, versão e evidências da sessão. A chave composta vincula cada
registro ao treinador, aluno e atividade. A leitura e a gravação verificam o
vínculo sob bloqueio. A auditoria registra o identificador da consulta sem o texto.
A mesma solicitação gera um único registro por treino. A exclusão da atividade
remove suas consultas. O encerramento do vínculo impede a leitura.

O perfil reúne uma conversa por atividade, com cinco treinos por página em ordem de consulta mais recente. As contagens por tema consideram todas as perguntas respondidas.
O chat recupera dez por vez e sinaliza respostas de versões anteriores.
A retomada não chama o provedor e não inclui conversas anteriores no contexto
externo. Continuam fora da chamada externa o texto livre e as métricas reais.
Erros, perguntas sem tema reconhecido e a demonstração fictícia independente
ficam fora do histórico.

## Assistente global e conversa geral por aluno · Sprint 07

O layout autenticado do treinador mantém uma única janela de conversa. O treinador pode selecionar o aluno, abrir um treino ou voltar à visão geral. O painel minimizado mantém o contexto e o rascunho na memória durante a navegação interna. Trocar de contexto descarta o rascunho atual. Fechar ou recarregar a página preserva as consultas respondidas no banco.

A conversa geral usa `AthleteTurn` com chave estrangeira composta do vínculo e identificador de solicitação único por treinador e aluno. Assim a conversa geral funciona mesmo quando não há atividade. `AssistantTurn` continua armazenando as perguntas específicas de cada treino. A leitura exige vínculo elegível, a gravação valida CSRF e a auditoria guarda o ID da consulta. Ao excluir o vínculo no banco, a conversa geral é removida em cascata. A consulta com sono exige autorização de saúde da mesma geração também na releitura.

O volume compara os sete dias de calendário até hoje com os sete anteriores em São Paulo, discriminando modalidade e base de duração. A visão geral privilegia registros reais quando disponíveis. A comparação recente abrange até cinco sessões. A consulta de ritmo em 30 dias usa a soma dos tempos ativos dividida pela distância das corridas com os dois valores disponíveis, em duas janelas de 15 dias. A leitura local de recuperação consulta a duração do sono autorizada na semana. Não há ingestão de estresse neste fluxo.

No piloto em desenvolvimento, a chamada geral à OpenAI só é elegível com sessões sintéticas de origens permitidas e sem atividade real no recorte. A classificação de temas é local. Apenas a pergunta predefinida e os indicadores sintéticos necessários seguem ao provedor. Texto livre, histórico anterior, datas de sessão, identificação e sono ficam fora da chamada. As respostas gerais não alteram o calendário. Consentimento para uso externo de registros reais e homologação do provedor em produção continuam pendentes.

### Seleções nos gráficos

O cliente informa o canal, os limites em segundos ou metros e a versão da atividade. A API verifica o vínculo, a revisão, o hash e a existência dos limites nas amostras originais. Limites iguais consultam uma coordenada, que pode incluir vários registros. O histórico usa a conversa do treino e guarda a seleção e as evidências agregadas. A chave de repetição da consulta considera a seleção. A leitura local usa valores válidos, sem interpolação. A média, quando solicitada, é aritmética por amostra. O piloto OpenAI em desenvolvimento recebe somente a pergunta padronizada e agregados de atividades sintéticas elegíveis.

### 02/01/2027 — Conversas autorizadas com dados reais

O responsável técnico aprovou o uso opcional da OpenAI com chave própria e autorização individual revogável. Esta decisão substitui a restrição anterior a perguntas padronizadas para conversas reais elegíveis. O piloto sintético permanece separado. A configuração padrão de novos ambientes mantém o recurso desligado.

O aluno usa o link pessoal do convite de acompanhamento por e-mail já aceito. Autorizar ou revogar a análise externa independe do aceite do acompanhamento e da conexão Garmin. O identificador da autorização contém o hash do texto apresentado e um identificador aleatório renovado a cada novo aceite. O registro de auditoria referencia o convite, a versão e a decisão. A revogação impede novos envios e descarta respostas ainda em processamento. Não cancela uma requisição já enviada nem exclui o histórico. O treinador pode optar pela leitura local em cada conversa.

A API verifica vínculo, escopo e autorização antes de preparar o contexto e novamente antes de gravar. A pergunta e até três interações recentes da mesma autorização são enviadas, separando o aluno do treino e respeitando a revisão da atividade. As respostas anteriores são limitadas a 700 caracteres cada. A filtragem de nomes cadastrados, contatos e identificadores comuns é parcial. O treinador deve evitar dados pessoais em texto livre. O provedor recebe indicadores calculados, sem arquivos, GPS ou tokens Garmin. O pedido usa `store: false`. A política de retenção externa requer revisão antes de publicação.

A consulta usa até 20 voltas, volume de sete dias contra a semana anterior, até cinco sessões recentes e tendência de ritmo quando pertinente. As publicações do dia são referências locais, sem confirmação de execução ou da situação atual na Garmin. Sono e passos dependem de permissão de saúde e geração da conexão. Não há série de estresse. O servidor limita consultas por treinador e não substitui falhas do provedor por respostas locais. O mesmo requestId reutiliza o resultado armazenado. Requisições simultâneas podem gerar mais de uma cobrança antes da gravação.
