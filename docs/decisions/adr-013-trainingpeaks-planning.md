# ADR-013 — TrainingPeaks, cadastro único e treino para vários alunos

Status: proposta técnica para revisão. Direção funcional autorizada pelo responsável técnico; modelos, migrations, contrato de provider e publicação ainda não implementados. Data: 2026-12-26.

## Problema e alcance autorizado

O treinador quer selecionar os alunos acompanhados no TrainingPeaks, reunir resultados com a Garmin e criar um treino para vários alunos com menos repetição. Consulta e criação devem pertencer à mesma entrega. Isso antecipa uma parte delimitada de planejamento antes prevista no MVP 2; não autoriza todo o MVP 2 nem retoma a IA adiada.

A inspeção autenticada confirmou acesso à conta de treinador, ao calendário, à biblioteca e a um atleta de exemplo. Não validou coleta completa, normalização de resultados, persistência no BalduCore ou publicação. Nenhum treino foi criado. A ausência de resposta ao pedido de API não equivale a autorização para automação; operação real permanece condicionada às permissões aplicáveis.

## Alternativas e recomendações para aprovação

| Decisão           | Alternativas / trade-off                                                                                                                                        | Recomendação                                                                                                                                              |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cadastro          | Um aluno por fonte simplifica ingestão, mas fragmenta acompanhamento. Cadastro único exige associação explícita.                                                | Reutilizar Athlete por treinador. Selecionar atletas externos e escolher criar cadastro ou associar a um existente. Sem união automática por nome/e-mail. |
| Seleção           | Ler todos é mais simples, mas coleta dados desnecessários. Seleção explícita exige preferências e checagem no worker.                                           | Lista com busca, seleção múltipla e leitura desligada por padrão; guardar vínculo e autorização por aluno.                                                |
| Fontes esportivas | Guardar resultados somente em Activity é simples, mas perde origem ao reconciliar duplicatas. Separar registros de fonte exige persistência adicional.          | Atividade esportiva interna e registros de origem separados, com evidência por métrica e resolução explícita de duplicidade.                              |
| Treino em lote    | Copiar tudo por aluno facilita alterações independentes, mas duplica estrutura. Referência mutável compartilhada pode alterar prescrições já publicadas.        | Versão imutável do treino comum e atribuições individuais com data, metas e snapshot de zonas quando necessário.                                          |
| Execução          | Automação na requisição HTTP prende a UI e mistura credenciais com negócio. Worker existente permite rastrear falhas, mas demanda serialização e reconciliação. | Reutilizar fila PostgreSQL e casos de uso do monólito, com processo de navegador dedicado e uma operação por conexão de treinador.                        |
| Interface         | Uma central separada amplia caminhos; contexto de Alunos/Planejamento aproveita a navegação existente.                                                          | Seleção no contexto de alunos/integração e editor mínimo em Planejamento, sem redesenhar o produto ou reintroduzir a simplificação desfeita.              |

## Responsabilidades

- Athletes: cadastro local, ownership, vínculo e associação confirmada. Fonte externa não decide o consentimento nem cria acesso ao dashboard do aluno.
- TrainingPeaksConnections: conexão do treinador, sessão isolada, catálogo mínimo de atletas e suas associações selecionadas. Expiração interrompe jobs; conta reconectada precisa corresponder à identidade esperada.
- Activities/ActivityProcessing: registros de fonte, normalização, revisões, correlação e processamento esportivo existentes. Não fabricar GarminConnection para um resultado TrainingPeaks.
- Workouts: rascunho, blocos estruturados, versão congelada e atribuições por aluno. Não gera prescrição por IA.
- WorkoutPublication: prévia aprovada, fila, tentativas e verificação por destinatário; sucesso parcial não exige repetir o lote inteiro.
- Monitoring/Audit: status legível e ações rastreáveis, sem senha, cookies, links secretos ou payload bruto em logs.

Contrato conceitual do provider: consultar estado da sessão, listar atletas autorizados, ler treinos planejados/resultados de uma associação selecionada, publicar atribuição aprovada e conferir resultado. Esses nomes não representam endpoints TrainingPeaks. Adapter de navegador encapsula DOM/seletores; contratos esportivos não importam modelos do navegador. Sem nova fila, serviço SaaS ou microsserviço.

## Invariantes

1. Conta, conexão, aluno, atribuição e operação pertencem ao mesmo coach; validar também ao executar jobs. FKs compostas quando aplicável.
2. Importar cadastro não ativa vínculo, consentimento ou Garmin. E-mail ausente precisa ser informado para criar Athlete com o contrato atual; não gerar endereço fictício. Coincidência de e-mail produz conflito/sugestão para revisão, nunca fusão.
3. Leitura de dados esportivos exige associação selecionada e autorização/aceites vigentes para a finalidade correspondente. O acesso do coach no TrainingPeaks não comprova consentimento no BalduCore. Seleção e autorização são estados diferentes.
4. Registros de origem são idempotentes no escopo de conexão, atleta externo, atividade externa e revisão. Data/modalidade/distância similares apenas sugerem duplicata. Metas planejadas não preenchem métricas executadas ausentes.
5. Atribuições apontam para versão imutável; modificar o modelo depois não altera treinos aprovados/publicados. Metas relativas exigem zonas próprias do aluno, nunca as de outro destinatário.
6. Há uma intenção de publicação por atribuição, versão e destino. Isso evita enfileiramento duplicado local, mas não garante envio único no site externo.
7. Timeout após possível salvamento gera resultado incerto e reconciliação de leitura; não reenviar cegamente. Publicado significa conteúdo conferido no destino, não apenas clique executado.
8. Uma operação por sessão externa; revalidar conta e atleta antes de ler ou gravar. Reassociação, revogação ou mudança de versão invalida intenções antigas.

## Sequência da mesma entrega

A — Prova com dados sintéticos: escolher o atleta de exemplo, comprovar leitura e preparar um treino concreto com prévia. Publicar somente depois de o responsável revisar destino, data e conteúdo. Resultado e limites registrados; não criar fixtures sintéticas apresentadas como dados reais.

B — Após aprovação deste ADR: cadastro/associação/seletor, contrato e provider isolado, persistência e migration compatível com Garmin/FIT existentes, treino versionado, seleção em lote e publicação rastreável. Leitura e criação fazem parte da entrega; os checkpoints não são sprints independentes automaticamente autorizadas.

C — Aceite integrado: aluno selecionado → dados autorizados das fontes → análise → treino para vários alunos → prévia individual → publicação verificada, com falha parcial e retomada segura demonstradas.

## Pendências e gate de implementação

Revisar as recomendações deste ADR antes de código de domínio/migration, conforme AGENTS.md. Confirmar contrato efetivamente disponível para leitura e editor no TrainingPeaks, permissões para automação, ciclo de consentimento por fonte e operação futura das sessões fora do piloto local. Política jurídica não é definida por este ADR. Credenciais TEST no .env são somente da conta de prova; não usar uma credencial global para todos os treinadores.

Detalhamento dos fluxos e critérios em [TrainingPeaks](../integrations/trainingpeaks.md). Fornecedor de IA, Garmin oficial e publicação no ecossistema Garmin não são desbloqueados por esta decisão.
