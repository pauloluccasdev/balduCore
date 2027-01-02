# ADR-018 — Grupos privados com revisão individual

Aprovada em 02/01/2027.

## Decisão

Grupos e participantes são persistidos no PostgreSQL. Chaves compostas vinculam grupo, treinador e vínculo do aluno. A inclusão exige vínculo ativo. As listagens omitem vínculos encerrados. Mutações exigem sessão e CSRF, registram auditoria e verificam a versão na edição e exclusão.

O treinador escolhe um modelo e uma data comum. Para cada participante, a tela confere a disponibilidade da Garmin e abre uma cópia independente no editor. A publicação usa o fluxo individual existente, que valida novamente vínculo e permissão. Não há publicação coletiva automática.

## Limites

A seleção avulsa exigiria refazer a lista a cada sessão. Os grupos salvos evitam essa repetição. O progresso da revisão fica em memória no navegador. Recarregar ou sair encerra essa revisão. As publicações continuam disponíveis na agenda individual. Antes de recomeçar, confira a agenda para evitar duplicar um envio já concluído. O grupo aceita até 200 participantes por edição para manter a requisição dentro do limite de tamanho da API.
