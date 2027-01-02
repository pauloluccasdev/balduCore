# ADR 020 — Ciclos individuais de treinamento

Persistência aprovada em 02/01/2027 para o Planejamento da sprint 07.

## Decisão

O treinador guarda ciclos por aluno e modalidade no PostgreSQL. A chave estrangeira composta aponta para o vínculo. Cada ciclo tem um objetivo, a segunda-feira inicial e uma lista ordenada de metas em minutos. Um ciclo cobre de 2 a 52 semanas consecutivas. Zero significa descanso. Ao menos uma semana deve ter meta positiva.

A lista de metas permite substituir o plano inteiro com uma operação versionada. Uma tabela por semana permitiria edição independente, mas o editor salva o conjunto. A transação bloqueia o vínculo e verifica acesso, sobreposição na mesma modalidade e versão nas alterações. As mutações exigem sessão e CSRF, com auditoria por ciclo. Não há histórico das metas anteriores.

## Acompanhamento

Na consulta, as atividades reais da modalidade são agrupadas pela data local de início em America/Sao_Paulo. A natação inclui águas abertas porque a normalização não distingue o ambiente. Dados ausentes e parciais ficam identificados. Bases de duração distintas impedem apresentar a soma como comparável. O volume observado inclui atividades fora do plano e não identifica cumprimento de uma sessão.

## Assistente

O atalho copia semana, modalidade, objetivo e meta para o formulário da IA. O treinador solicita a geração explicitamente. A API valida o teto da sugestão semanal e o de cada treino. A meta é uma referência copiada e não é atualizada em rascunhos existentes. O total não desconta atividades anteriores ou agendadas. Cabe ao treinador revisar o calendário, ajustar as sessões e confirmar cada envio. Excluir o ciclo preserva os treinos da Garmin e as atividades.
