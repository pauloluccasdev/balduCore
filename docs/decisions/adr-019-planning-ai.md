# ADR 019 — Planejamento semanal assistido

Decisão aprovada em 02/01/2027 para a sprint 07.

## Contexto

O treinador quer preparar uma semana por aluno, conferir os indicadores utilizados e ajustar cada sessão antes de agendar. A biblioteca já permite guardar modelos reutilizáveis.

## Decisão

A rota POST `/athletes/:id/planning/draft` reutiliza a autenticação, a proteção CSRF, o limite de consultas, o vínculo ativo e o consentimento revogável para OpenAI. Exige atividade real. A API verifica novamente o vínculo, a autorização e os indicadores após a geração. Registra o evento de geração em auditoria sem o conteúdo do rascunho.

O provedor recebe modalidade, objetivo, índices dos dias e teto por sessão, com indicadores de duas janelas de sete dias, até cinco atividades reais recentes e, para corrida, ritmo ponderado em duas janelas de 15 dias. A média de sono considera apenas dias registrados na última semana com permissão Garmin Health vigente. O pedido usa store=false e omite nomes de pessoas, identificadores, notas, conversas, GPS e datas de calendário.

A resposta estruturada contém justificativa e até uma sessão por dia disponível. Cada sessão tem até dez etapas por tempo. A API valida toda a proposta, inclusive soma de minutos e limites da piscina, antes de devolvê-la. O servidor atribui as datas e a modalidade. A IA pode devolver apenas uma justificativa quando faltarem dados.

## Consequências

O estado local evita uma nova tabela e reduz a retenção de dados. Trocar de aluno, sair ou recarregar descarta a semana. O treinador pode editar as sugestões livremente e guardar cada treino como modelo. O envio reutiliza a confirmação individual e as permissões Garmin. A geração não consulta a agenda e cabe ao treinador conferir conflitos. Persistência de semanas e periodização ficam para decisões futuras.
