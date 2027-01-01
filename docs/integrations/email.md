# E-mail — relay Lucx Tech

Status: transporte integrado ao convite individual de acompanhamento. Recuperação de conta pendente. Validação com relay simulado, sem envio externo nesta entrega. Direção aprovada no [ADR-012](../decisions/adr-012-local-auth-email.md).

## Caminho

Backend BalduCore → HTTPS `/api/email/balducore` na Lucx Tech → SMTP Hostinger configurado na Lucx Tech. A rota dedicada foi preparada no [PR #1 da Lucx Tech](https://github.com/pauloluccasdev/lucxtech/pull/1), mantendo a rota Liora inalterada. A presença do código não comprova deploy ou entrega de mensagem.

BalduCore usa EMAIL_PROVIDER (disabled por padrão), EMAIL_RELAY_URL e EMAIL_RELAY_SECRET. A URL habilitada precisa ser HTTPS, sem credenciais/query/fragmento e com o caminho dedicado. Segredo de 32–512 caracteres imprimíveis, exclusivamente backend. O .env.example contém placeholders; o .env local está ignorado e não foi copiado ao worktree.

Na Lucx Tech, BALDUCORE_EMAIL_RELAY_SECRET deve corresponder a EMAIL_RELAY_SECRET. Reutilizar SMTP_HOST/PORT/USER/PASSWORD do serviço existente; nenhum segredo SMTP deve ser copiado para o BalduCore. BALDUCORE_EMAIL_REPLY_TO é opcional e controlado no servidor. Uma chave dedicada foi preparada localmente sem exibir valores, com o provider mantido disabled. Isso não configura a variável na hospedagem.

## Contrato e falhas

POST com Bearer e JSON `{ "to": ["aluno@example.test"], "subject": "Assunto", "text": "Texto", "html": "<p>Texto</p>" }`. Um único destinatário e pelo menos um corpo não vazio; sem campos de remetente ou Reply-To vindos do cliente. Assunto até 180, texto até 20.000 e HTML até 60.000 caracteres. Relay também limita 90.000 bytes efetivos. Identidade de envio fixa no servidor: BalduCore via Lucx Tech, endereço SMTP_USER.

`LucxEmailRelay` valida mensagem e usa uma requisição com prazo de 10 segundos, cache desabilitado e redirects recusados. Resposta 200 com ok=true ou 204 significa accepted, sem afirmar entrega na caixa postal. Recusa HTTP 4xx explícita (exceto 408) gera EMAIL_REJECTED; timeout/rede/5xx/redirect/ack inválido geram EMAIL_RESULT_UNKNOWN. Nenhum retry automático. Resposta de confirmação é limitada a 4 KiB e erros não ecoam corpo, destinatário, segredo ou detalhes do provedor.

O cliente não está ligado a controllers de convite: antes de habilitar, implementar intenção de envio e estados consistentes com convite/revogação/expiração, sem persistir token em claro na fila. Não enviar mensagens reais a partir dos exemplos sintéticos existentes nem tratar essa infraestrutura como autorização Garmin concluída. Login local/aceites reais continuam pendentes.

## Ativação

1. Revisar o PR da Lucx Tech e configurar BALDUCORE_EMAIL_RELAY_SECRET na hospedagem com o valor dedicado, sem reaproveitar o segredo Liora.
2. Publicar a rota e verificar os metadados/configuração do ambiente. Consulta via conexão Vercel foi bloqueada por reautenticação; os segredos SMTP não estavam no clone local, e a configuração remota não foi confirmada nem alterada.
3. Revisar o backend e implementar a integração do convite/recuperação com persistência/guardas adequadas.
4. Validar envio e recebimento com destinatário explicitamente autorizado; só então habilitar EMAIL_PROVIDER=lucx-relay no ambiente apropriado.
5. Manter provedor disabled quando configuração estiver ausente ou destino não publicado. Não usar a rota Liora como fallback.

## Validação

BalduCore: 33 testes unitários/HTTP/SDK passaram, incluindo cinco de configuração/cliente. Lucx Tech: oito testes sem SMTP externo cobrem autenticação, bytes efetivos, destinatário único, identidade controlada, configuração e sanitização de erros. Build e tipos da Lucx Tech passaram. Testes completos de banco/E2E não repetidos nesta infraestrutura, que não altera schema ou UI.

Os testes usam transporte controlado explicitamente de teste; não representam e-mails reais enviados. O contrato cliente BalduCore → handler Lucx Tech foi validado em memória, incluindo aceitação e resultado não confirmado, sem conexão SMTP. Ainda é necessário validar a operação com SMTP no ambiente autorizado. Nenhum acesso Garmin real é habilitado por esta configuração.

### Convite individual de acompanhamento

Com o relay habilitado em autenticação local ou Google, a aba Conexão Garmin de um aluno pendente oferece **Enviar convite por e-mail**. O servidor identifica o destinatário pelo cadastro do treinador. Um novo envio substitui o convite anterior. A confirmação do relay indica aceite para envio. Não há reenvio automático após resultado incerto.

O aluno abre a página pública, confere o nome do treinador e confirma o vínculo. O token é enviado no fragmento da URL e apenas seu hash é persistido. O convite expira em 48 horas para aceite. Após aceitar, o aluno pode reabrir o link original para encerrar o acompanhamento, com confirmação explícita. Tratar o e-mail como acesso pessoal. O aceite do vínculo não concede autorização para coletar dados Garmin.
