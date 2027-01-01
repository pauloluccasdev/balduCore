# ADR 015 — Entregas e publicação na Garmin Business

A Activity API oferece resumos de atividades e acesso temporário ao arquivo original. O BalduCore reaproveita a fila transacional e o decodificador FIT da aplicação. A chave do evento identifica entregas repetidas dentro da geração da conexão. O vínculo ativo controla a publicação e a visualização pelo treinador.

Os registros da Health API usam modelos próprios. A chave inclui aluno, treinador, geração, dia local da Garmin e tipo de resumo. Uma revisão de passos substitui a contagem anterior. Sono e passos podem chegar separadamente e nenhum deles depende da existência de uma atividade no mesmo dia.

A Training API separa a criação do treino do agendamento. A publicação individual guarda o estado durável das duas operações e o identificador remoto do treino. A aplicação interrompe a repetição automática quando o resultado da chamada externa é incerto. A versão inicial aceita etapas por tempo em corrida e ciclismo, com envio explícito na ficha do aluno.
