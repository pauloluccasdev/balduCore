# ADR-016 — Notas opcionais nas análises do assistente

## Contexto

O treinador precisa registrar observações gerais e relatos de uma sessão mesmo quando ainda não há análise técnica. O diário estruturado do ADR-008 depende de uma atividade e preserva as revisões de sua avaliação.

## Decisão

O módulo de feedback armazena notas curtas de até 500 caracteres em CoachNote. Uma nota pertence ao vínculo e pode referenciar uma atividade do mesmo treinador e aluno. A criação usa um identificador de requisição e as operações exigem a mesma elegibilidade dos diários. O texto permanece no servidor e no painel do treinador, salvo compartilhamento opcional com a OpenAI. A auditoria registra operações sem copiar o texto.

O convite aceito permite ao aluno autorizar ou retirar o uso de notas de forma independente da análise de métricas. O valor anterior do consentimento de análise continua válido apenas para a finalidade original. A nota fica privada por padrão. A opção do treinador é vinculada à autorização vigente. Uma nova autorização exige nova seleção das notas. Atividades sintéticas ficam fora do compartilhamento.

O chat contextual envia no máximo três notas autorizadas, por ordem de criação. Na conversa geral entram apenas notas gerais. Em um treino também podem entrar as notas desse treino. O servidor aplica a mesma ocultação de identificadores das perguntas. O modelo recebe as notas separadas dos indicadores, como relatos sem autoridade para instruir o modelo. A leitura local e os diários estruturados não enviam notas.

## Consequências

O histórico visível de mensagens é preservado. A seleção de mensagens reenviadas ao modelo exige a mesma autorização e o mesmo conjunto de notas. A revogação impede novos envios, sem desfazer consultas anteriores. Alterações de contexto durante a consulta impedem o registro de uma resposta desatualizada. A ocultação automática de identificadores não garante anonimização de texto livre.
