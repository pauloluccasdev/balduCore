# ADR-017 — Biblioteca de treinos do treinador

Aprovada em 02/01/2027.

## Decisão

O módulo Planejamento mantém modelos privados no PostgreSQL. Cada modelo pertence ao treinador autenticado e contém nome, modalidade e estrutura validada. A identidade do aluno, a data, o identificador da publicação e o arquivo de origem ficam fora do modelo. A validação esportiva é compartilhada com a publicação individual.

A API exige sessão de treinador, proteção CSRF para mutações, nomes únicos por treinador sem distinção de caixa e versão para editar ou excluir. As mutações e a auditoria são atômicas. A auditoria guarda ação e identificador, sem o conteúdo do modelo.

## Alternativas e consequências

Reutilizar apenas o histórico de publicações limitaria a biblioteca a alunos com conexão Garmin. O armazenamento próprio exige migração e permite preparar modelos antes de selecionar o aluno. O uso cria uma cópia no editor. A edição ou exclusão de um modelo preserva os agendamentos já realizados. Cada envio segue as permissões, a revisão e a idempotência existentes.
