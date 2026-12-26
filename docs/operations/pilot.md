# Piloto técnico local — operação e evidências da SPRINT 11

Status: SPRINT 11 aprovada e mesclada no PR #13. Revisão do piloto e correções mescladas nos PRs #14 e #15 em 21/12/2026; CI ainda bloqueado pela credencial. Pendências atuais consolidadas no [roadmap](../roadmap.md#pendências-atuais--21122026). Nenhuma autorização para publicação ou dados reais. IA continua DT-IA-01.

## Alcance e bloqueios

O treinador fictício percorre cadastro → convite/aceites de teste → conexão mock ou FIT sintético → worker → atividade/análise determinística → feedback/monitoramento → dashboard. O aluno não recebe dashboard. Google assinado nos testes é uma fixture OIDC, não acesso a conta Google real.

O piloto é local e usa somente dados sintéticos. Antes de uso externo ou real, resolver autenticação/verificação reais, termos e tratamento de dados, retenção/exclusão, aprovação Garmin, hospedagem/TLS, segredos/rotação, backup externo e responsáveis operacionais. IA está adiada, não entregue. Não alterar guardas de configuração para contornar esses bloqueios. Não há certificação de acessibilidade ou declaração de conformidade jurídica.

## Inicialização e parada

1. Usar Node/pnpm fixados em .nvmrc/packageManager. Copiar .env.example para .env ignorado; manter bind/origem locais e AUTH_MODE=demo. Não exibir o conteúdo do .env em relatórios.
2. Com Docker/WSL disponível: pnpm db:up. Banco de teste deve ser diferente do operacional. Instalar com pnpm install --frozen-lockfile --strict-peer-dependencies, aplicar pnpm db:deploy e pnpm db:test:deploy.
3. Para mock, pnpm garmin:setup gera segredos locais sem imprimi-los. Sem mock, manter GARMIN_PROVIDER=disabled; FIT sintético continua independente de autorização Garmin.
4. pnpm dev inicia web, API e worker do mesmo monólito. Para verificar a build executável, pnpm build e iniciar separadamente os scripts start de cada app e worker da API, todos em loopback. Não usar demo para exposição pública.
5. Encerrar processos com SIGINT/SIGTERM e aguardar o fechamento da fila/banco. pnpm db:down para o Compose preserva o volume; não usar exclusão de volume como rotina de parada.

## Diagnóstico e recuperação de falhas

| Sinal                                                        | O que comprova                                     | Ação                                                                                                                      |
| ------------------------------------------------------------ | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| GET /api/health 200                                          | Processo da API responde.                          | Não prova banco, fila ou worker saudáveis.                                                                                |
| GET /api/health/ready 200                                    | API consulta PostgreSQL por Prisma.                | Não prova processamento completo nem integração oficial.                                                                  |
| Readiness 503 com liveness 200                               | API viva, banco indisponível para a consulta.      | Verificar serviço/bind, configuração e migrations sem copiar URL/credenciais para logs.                                   |
| api_started / API_START_FAILED                               | Resultado do startup da API.                       | Conferir configuração e banco; erros públicos não incluem exceções internas.                                              |
| worker_started / ACTIVITY_WORKER_FAILED / GARMIN_QUEUE_ERROR | Startup/falha do processo de processamento/fila.   | Verificar logs desse processo, banco, migrations e namespace; readiness da API não substitui essa verificação.            |
| Job pendente com API saudável                                | Processamento eventual ainda não concluído.        | Confirmar processo worker e namespace correspondente; não marcar atividade publicada por existir ACK.                     |
| Falha terminal no perfil/central                             | Tentativas limitadas esgotadas ou erro permanente. | Corrigir causa e usar somente reprocessamento autorizado disponível. Não editar estados/credenciais diretamente no banco. |

X-Request-Id permite localizar o log HTTP por correlationId; logs contêm método, status e duração, sem URL/query, corpo, cookie ou Authorization. Não publicar traces Playwright: podem conter cookies/capabilities, mesmo em teste. Testes forçam banco indisponível e JSON malformado e conferem sanitização/correlação. Erro de provider/worker usa códigos sanitizados.

Reiniciar o worker com a mesma configuração estável permite recuperação por leases/intenção durável já existentes. Revalidam-se vínculo, consentimentos, revisão e fencing antes de publicar. Não executar conciliação global: a CLI de monitoramento exige coach/tipo/limite, conforme README. Desconectar Garmin e retirar acompanhamento têm efeitos distintos; não reativar coleta via retry.

## Ensaio reproduzível de backup/restauração

Pré-requisitos: servidor PostgreSQL local, usuário com permissão para criar/remover seus bancos de ensaio e ferramentas pg_dump/pg_restore compatíveis no PATH. O cliente deve ler a major do servidor; execução local desta sprint usou servidor 17.7 e cliente 17.12. Não instalar nova dependência de aplicação para isso.

Configurar RECOVERY_ADMIN_URL no ambiente apontando explicitamente para o banco administrativo postgres em loopback; não apontar para o banco da aplicação. Executar:

```sh
pnpm db:recovery:drill
```

O comando recusa produção, host externo, banco administrativo diferente, query/fragmento e usa nomes aleatórios balducore_drill_<uuid>_source/restore. Não recebe destino de restore do usuário. Só remove bancos registrados após CREATE bem-sucedido nessa execução; não reutiliza ou sobrescreve banco existente. URLs/erros de ferramentas são sanitizados; dump temporário fica fora do repositório, em diretório privado, e é removido no finally. Encerramento abrupto do SO pode interromper finally: um operador deve identificar bancos temporários órfãos antes de removê-los, sem tocar em bancos alheios.

Etapas: migrations no source vazio → dados sintéticos → medições delimitadas → fila com tarefa de prova → parar conexões/fila → pg_dump custom → pg_restore em restore vazio → comparar hashes de todas as linhas/tabelas public/pgboss → ping Prisma e contagens → decifrar canário com chave externa → reabrir fila e consumir a tarefa de prova → remover os dois bancos/dump. Erro em ferramenta, comparação ou limpeza retorna status de falha. Uma execução bem-sucedida não comprova política produtiva de backup.

Não é backup do banco operacional nem exportação de dados de alunos. A tarefa de prova verifica retomada da fila; idempotência, leases e fencing de publicações do domínio são cobertos pelos testes de integração, não por esse único job. O canário usa o mesmo utilitário criptográfico, mas não representa autorização Garmin real.

Para operação futura, dump não substitui backup de chaves: preservar AUTH_SECRET/GARMIN_TOKEN_KEY e configuração de namespace separadamente em mecanismo aprovado, sem Git/log. Perda da chave impede decifrar tokens; o ensaio confere falha com chave diferente. Dump não inclui roles globais do cluster, configuração externa ou garantia de recuperação pontual. Após restore real, sessões, jobs e eventos externos podem exigir invalidação/conciliação; definir esse procedimento antes de qualquer piloto com dados reais. Não há RPO/RTO aprovado nesta entrega.

## Evidência de recuperação e desempenho — 19/11/2026

Ensaio local passou: sete migrations em banco vazio, 38 tabelas/427 linhas idênticas antes/depois por fingerprint, 200 atividades, 200 análises, samples/splits relacionais, canário cifrado e uma tarefa de prova retomada. Bancos/dump do ensaio foram removidos. Sem migration nova.

Ambiente: Linux/WSL Ubuntu 22.04, Node 24.19.0, pnpm 11.22.0, PostgreSQL 17.7 local, 12 CPUs lógicas e cerca de 15,5 GiB de RAM disponíveis ao ambiente. Medições invocam os serviços no processo, sem HTTP/browser, um treinador/aluno sintéticos autorizados, 200 atividades/análises atuais, duas amostras e dois splits em uma atividade. Uma chamada de aquecimento e cinco amostras por operação, sequenciais. A máquina também executava regressão E2E em bancos separados; não houve isolamento de CPU/I/O:

| Serviço                | Mediana | Máximo observado |
| ---------------------- | ------- | ---------------- |
| Dashboard consolidado  | 105 ms  | 113 ms           |
| Listagem de atividades | 26 ms   | 32 ms            |
| Consulta de análise    | 17 ms   | 19 ms            |

Esses números não representam rede, cold start, concorrência, séries longas, uso real ou SLA. Não justificam índice/cache novo. Dashboard valida todos os snapshots atuais; medir crescimento desse custo antes de escalar. Bibliotecas/banco e dataset estão delimitados no script, sem carga externa.

## Revisão de segurança e qualidade

| Área                | Evidência e limite                                                                                                                                                                                                     |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sessão e isolamento | Controllers derivam coach da sessão; consultas aplicam ownership, vínculo/aceites e FKs compostas. Integração testa A/B, anônimo, expiração/revogação e retirada. Não ativado login real.                              |
| Convites/retirada   | Tokens hash, finalidades separadas, expiração, resgate transacional e verificação demo; testes de replay, concorrência e revogação. Não equivale a identidade real.                                                    |
| Escritas e entradas | Origem/CSRF nos fluxos mutáveis, DTOs estritos e limites de JSON/FIT, parser isolado e testes de limite/rollback. Não executado pentest externo.                                                                       |
| Processamento       | Inbox/job atômicos, retries limitados, leases/fencing, publicação autorizada; testes de crash, versão obsoleta, retirada durante cálculo e idempotência.                                                               |
| Logs/erros          | Readiness e corpo malformado sanitizados, cabeçalhos/cookies/segredos omitidos; teste verifica correlação.                                                                                                             |
| Teclado             | Destinos do skip link recebem tabIndex=-1 nas telas protegidas. Regiões de tabelas largas têm nome e foco para scroll por teclado. E2E verifica skip link, menu/Escape/restauração do foco e rolagem horizontal móvel. |
| Visual              | Referências preservadas; fluxos existentes exercitados em desktop/tablet/mobile e temas claro/escuro. Sem design system novo. Não certifica contraste em todos os componentes.                                         |

## CI e checklist de aceite

Ativação de GitHub Actions aprovada, mas tentativa de push foi recusada pelo GitHub: OAuth App sem escopo workflow não pode criar/atualizar .github/workflows/ci.yml. Configuração atualizada permanece em infra/github-actions-ci.yml. Com credencial que permita workflows, movê-la para .github/workflows/ci.yml por PR. Não foi solicitada ampliação silenciosa de permissões da conta.

Template usa Ubuntu 24.04, PostgreSQL 17.7, ferramentas cliente 17, Node/pnpm fixados, instalação congelada/peers estritos, checks, integração, recuperação e cinco suítes E2E sequenciais. Sem upload de traces/relatórios ou serviços pagos novos. O [inventário oficial dos runners](https://github.com/actions/runner-images/blob/main/images/ubuntu/Ubuntu2404-Readme.md) lista cliente PostgreSQL 16 por padrão; o job instala o cliente 17 para o servidor 17. O template não é evidência de Actions executado. Docker continua indisponível nesta distro WSL.

Antes do aceite local:

- Registrar resultados efetivamente executados de instalação, tipos, builds, lint/formatação, unitários, integração, cinco suítes E2E e recuperação.
- Confirmar diff sem segredos/dumps/dependências ou migrations novas, capturas verificadas e recursos temporários removidos.
- Registrar bloqueio de CI e dependências externas; não marcar IA concluída.
- Responsável técnico revisar PR/limitações e aceitar a sprint; não fazer merge ou deploy automático.

## Relatório final de verificação local

Fluxo verificado: browser autenticado → proxy Next → Nest → PostgreSQL/fila → atividade/análise persistida → feedback/central/dashboard. As suites cobrem tanto sucesso quanto autorização negada, retirada, erro e recuperação; dados de teste são explícitos.

| Fronteira                        | Resultado e evidência                                                                                                                                                                                                                                        |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Instalação/build/tipos           | Instalação frozen-lockfile com peers estritos, build API/web e typecheck passaram.                                                                                                                                                                           |
| Regras/HTTP/SDK                  | 27 testes passaram, incluindo guardas de recuperação e erro/log sanitizados.                                                                                                                                                                                 |
| API/banco/transações             | 47 testes de integração passaram com PostgreSQL real, incluindo A/B, CSRF, retirada, concorrência, idempotência e falhas de publicação.                                                                                                                      |
| Navegador/API/dados/renderização | 39 E2E passaram: 12 base/alunos, 12 demo/convites/Garmin, nove atividades/análise/feedback, três monitoramento e três dashboard; desktop/tablet/mobile.                                                                                                      |
| Teclado/UI                       | Skip link move foco para main em dashboard/alunos; menu retorna foco após Escape; tabela de amostras rola com ArrowRight no celular. Capturas dark/light geradas e amostras inspecionadas de análise tablet escura e atividades mobile clara; sem redesenho. |
| Banco vazio/recuperação          | Ensaio passou com sete migrations, fingerprint coincidente, chave externa e tarefa de fila retomada. Consulta administrativa final encontrou zero bancos balducore_drill; diretórios/dumps temporários removidos.                                            |
| Revisão estática                 | Lint, Prettier, diff e revisão dos componentes passaram; sem dependências/migrations novas ou segredos/dumps versionados.                                                                                                                                    |
| Ambiente externo                 | Docker indisponível no WSL; GitHub recusou workflow por escopo ausente. Não executados Actions, deploy, Garmin/Google reais ou IA.                                                                                                                           |

A primeira execução da central imprimiu três testes aprovados, mas o shell encerrou com SIGTERM (143) no encerramento dos processos. A suíte foi repetida isoladamente: três aprovados e exit 0. Não houve falha de asserção nesse caso.

Parecer: base verificada para revisão e testes técnicos locais sintéticos, com CI externo ainda pendente. Aceite da sprint cabe ao responsável técnico. Nenhuma ampliação automática para dados reais ou MVP 2.

## Roteiro de revisão manual com o responsável técnico

Abrir http://127.0.0.1:3000/login no mesmo computador (ou a porta configurada para o piloto; a instância atual usa http://127.0.0.1:3002/login); usar esse host em toda a jornada para preservar cookies/origem. Escolher **Entrar como Treinador Demo 1**, sem conta Google ou senha. Treinador Demo 2 permite conferir isolamento com uma sessão separada. Esse piloto usa o banco operacional de desenvolvimento local, separado do banco de testes automatizados; cadastros fictícios feitos manualmente persistem entre reinícios.

1. Conferir dashboard, modo claro/escuro, filtros e navegação em desktop e viewport móvel. Sem alunos, os estados vazios são esperados.
2. Em Alunos, cadastrar um aluno explicitamente fictício, com e-mail example.test, buscar e abrir o perfil.
3. Gerar convite e copiar o link para outra aba. Concluir a verificação demonstrativa com o código disponível ao coach e aceitar os documentos de teste. Confirmar vínculo ativo e estado Garmin independente.
4. Autorizar somente o simulador mock, quando habilitado. No perfil, simular uma atividade; atualizar processamento e conferir atividade recebida, análise, feedback, central e dashboard. Não usar uma conta Garmin real.
5. Registrar/editar feedback e consultar o histórico. Conferir atualização das pendências sem fabricar insights de IA.
6. Com Treinador Demo 2 em outro perfil de navegador, confirmar que o aluno não aparece; o servidor também deve negar acesso por URL/ID.
7. Ao final da avaliação daquele aluno fictício, testar desconexão e, separadamente, retirada do acompanhamento pelo mecanismo público. Isso altera o caso de teste: conferir os estados e o bloqueio do acesso esportivo.

Para relatar um problema: informar tela, ação, resultado esperado/obtido, tema/viewport e X-Request-Id quando disponível. Não enviar tokens, cookies, URLs completas de convite/retirada ou dumps. Reunir achados antes de autorizar nova funcionalidade. A passagem desses passos pelo responsável técnico não é presumida pelos testes automatizados.

## Achado na revisão do piloto local — 19/11/2026

Após o merge da 11, a checagem no banco de desenvolvimento encontrou overflow no dashboard em viewport de 390 px sem filtro de modalidade: o seletor Todas as modalidades terminava em 399 px. Corrigida a largura do select dentro do formulário com width:100% e min-width:0, preservando o layout. Os testes foundation/dashboard passaram a comparar scrollWidth com documentElement.clientWidth; innerWidth pode aumentar com overflow no navegador móvel e ocultar esse defeito. A revisão não alterou dados de alunos ou redefiniu o banco local.

Revalidação desta correção: build API/web e sete migrations existentes sem pendências; 12 E2E de fundação/alunos e três de dashboard passaram com comparação por clientWidth, nos três formatos. Lint, formatação e diff passaram. Smoke no ambiente de desenvolvimento (não o banco E2E): readiness 200, login/logout demo, seis páginas em três viewports (18 visitas), sem overflow ou erro JS. Dashboard local leu dois cadastros e uma atividade sintética já existentes; nenhum aluno/atividade foi criado ou removido por esse smoke. Capturas dark/light e mobile após correção foram geradas; mobile inspecionado. API, web, worker e PostgreSQL foram deixados ativos em loopback para revisão manual do responsável técnico. Os 27/47/39 da sprint são evidência histórica; nesta revisão foram executados os 15 E2E pertinentes, sem alegar repetição integral.

## Correções dos achados do Agent Browser — 21/12/2026

Autorizadas pelo responsável técnico e mescladas no PR #15 (branch sprint/11-correcoes-fit-mock). No upload FIT em pnpm dev, mensagens internas watch:import do loader chegavam ao parentPort da thread antes do resultado do SDK. fit-decoder.ts remove WATCH_REPORT_DEPENDENCIES somente da cópia de ambiente da thread; validações de FIT e limites permanecem ativos. A regressão inicia Node com --watch de verdade, aceita fixture válida e rejeita CRC adulterado.

Atividade demonstrativa nova usa início recente (30 minutos antes da primeira simulação). A data fica no JSON mock já cifrado da geração e não muda em duplicatas, novas revisões ou renovação de token. Primeiro uso de conexão com atividade legada reaproveita sua data; registros históricos não são alterados. Para conferir uma simulação nova recente, usar novo aluno/conexão ou nova geração de autorização, sem apagar o histórico existente. Nada representa Garmin oficial.

Revalidação por Agent Browser no ambiente http://127.0.0.1:3002, em pnpm dev: FIT detalhado aceito/publicado, 44 amostras e dois splits visíveis, gráficos de ritmo/FC/cadência/elevação presentes, comparação de trechos 0–1 km e 1–2 km com diferença de 30 s/km. Dashboard padrão mostra mock de 5 km e FIT de 2 km do novo aluno fictício, com datas de 21/12. Sessão de revalidação sem erros JS registrados. O aluno de QA desta correção fica ativo para revisão manual; o caso anterior encerrado não foi reativado.

28 unitários e 50 integração passaram, incluindo regressões de concorrência e legado; tipos/lint/formatação também. Banco de testes separado do piloto. Sem alterações de UI, dependências, migrations ou deploy; CI continua pendente. O relatório e as capturas de QA locais são evidência do teste manual assistido, não publicação externa.

## Limpeza operacional autorizada — 2026-12-26

O responsável pediu retirar os dados mockados do banco local. Aplicação/worker pausados durante backup e limpeza; escopo limitado ao banco balducore em loopback. Selecionados apenas alunos ligados ao issuer demo com endereços de teste (.test); verificações adicionais impediram remoção de atividades, conexões ou consentimentos não sintéticos. Nenhum dado real estava no escopo.

Criada cópia integral PostgreSQL antes da transação, com contagens de todas as tabelas públicas conferidas contra a origem. Banco de backup local: balducore_demo_backup_20261226192944_9bdfe5, com conexões desabilitadas para impedir uso acidental. Não é dump externo nem recurso de produção. Recibo privado em /home/paulo_luccas/.local/share/balducore/backups/balducore_demo_backup_20261226192944_9bdfe5.json; nenhum segredo ou conteúdo desse backup foi adicionado ao Git. Eventual restauração exige parar a aplicação e revisar o destino, sem sobrescrever futuros dados reais.

Removidos em transação: 2 alunos, 2 vínculos, 3 atividades, 44 amostras, 2 splits, 3 análises, 1 feedback/2 revisões, 10 eventos da central, 1 importação FIT, 2 conexões sintéticas, 5 eventos de integração, 2 tentativas de autorização, 6 evidências demonstrativas, 2 sessões de inscrição, 2 convites e 5 acessos de encerramento. Nove jobs associados foram retirados da fila. Configurações, documentos de consentimento, contas de acesso e auditoria foram preservados; registrado evento de manutenção.

Resultado do inventário após limpeza: zero alunos, zero atividades e zero atividades reais. GARMIN_PROVIDER=disabled configurado apenas no .env local, preservando as demais variáveis e credenciais. Reinicialização mantém a origem localhost:3002. A documentação anterior de QA descreve dados que existiam antes desta limpeza; os alunos/casos não permanecem ativos agora.

AUTH_MODE=demo continua necessário enquanto o login real não for implementado. Limpar os registros não habilita autenticação real, conexão Garmin oficial, leitura TrainingPeaks ou envio de convites. Não retirar essa identificação nem marcar atividades futuras reais como sintéticas para contornar as guardas. Testes de produto não foram repetidos para esta operação de dados.

Verificação após reinício com Agent Browser: login local e readiness funcionaram; dashboard retornou 0 alunos, 0 atividades, 0 itens de atenção e 0 pendências; integração Garmin enabled=false. Nenhum erro de página registrado na sessão de conferência.

## Login local e retirada das contas fictícias — 2026-12-26

Solicitação explícita: usuário criará sua própria conta de teste e autorizou implementar e-mail/senha. Duas contas de issuer demo e subjects trainer-1/trainer-2 removidas do banco operacional; 18 sessões removidas. Os 54 eventos de auditoria sintéticos dessas contas foram arquivados no backup antes da remoção, para respeitar a FK sem associar histórico fictício à conta nova. Nenhum aluno/atividade estava vinculado e nenhuma conta real foi selecionada.

Backup integral PostgreSQL `balducore_accounts_backup_1798314912027`, antes da migration e remoção, com contagem de todas as tabelas públicas conferida. Conexões ao backup desabilitadas. Recibo privado em `~/.local/share/balducore/backups/`, sem dump ou segredos no Git. Recuperação exige parar a aplicação e revisar o destino; não sobrescrever futuros dados reais.

Migration LocalCredential aplicada ao banco existente e validada também em banco vazio temporário (oito migrations; banco temporário removido). Ambiente operacional: AUTH_MODE=local, LOCAL_SETUP_ENABLED=true, Garmin/e-mail desabilitados. `/login` permite o primeiro cadastro; não há conta/senha criada pelo agente. Depois da primeira credencial, a criação fica fechada no servidor e no novo carregamento da tela. Colocar LOCAL_SETUP_ENABLED=false após configurar. Login Google/demo não autentica no modo local; versões legadas permanecem para regressão isolada.

Validação da implementação: 35 testes unitários, 51 de integração PostgreSQL e um E2E com primeiro cadastro, login inválido/válido, temas, desktop/tablet/celular e logout passaram. Build API/web, tipos, lint, formatação e diff verificados. O E2E removeu sua própria conta no banco de teste; não criou conta no operacional. Recuperação de senha e convites por e-mail continuam pendentes, assim como as integrações Garmin/TrainingPeaks reais.

Smoke final no ambiente operacional: `/login` HTTP 200 com primeiro cadastro visível; `/auth/status` informou modo local configurado e setup disponível; tentativa de entrada demo retornou 404. Banco confirmou zero coaches, credenciais, alunos e atividades antes do cadastro pelo titular. Navegador local sem erros JavaScript e sem overflow mobile. Aplicação reiniciada em http://localhost:3002 a partir da branch consolidada no checkout principal; nenhuma conta criada durante esse smoke.

## Garmin Personal local — 26/12/2026

Implementação do ADR-014 autorizada e validada. API Key pessoal reutilizada da configuração privada Diazen por instrução do titular; somente a chave, sem alteração naquele projeto ou cópia de SMTP/Supabase/usuários. Chave nunca foi exibida, versionada ou enviada ao frontend. Troca real por token e consulta de perfil aceitas pela API oficial; nenhuma atividade foi importada nessa checagem.

Backup integral anterior à migration: `balducore_personal_backup_1798319051337`, cópia PostgreSQL com contagem das 26 tabelas públicas comparada, conexões desabilitadas e recibo privado em `~/.local/share/balducore/backups/`. Nova migration PersonalDataAccess aplicada incrementalmente, sem reset. Nove migrations verificadas também em banco vazio temporário, removido ao concluir. Nenhuma conta, aluno ou atividade de demonstração foi criada no operacional.

`pnpm garmin:personal:setup` vinculou a configuração à única conta local habilitada existente e preservou a chave de criptografia estável. AUTH_MODE=local, GARMIN_PROVIDER=personal, API/frontend em loopback, e-mail desabilitado. Aplicação/worker reiniciados em http://localhost:3002. Smoke confirmou readiness/login HTTP 200, titular/configuração válidos e worker online. Acesso permanece não conectado até a confirmação do titular em Configurações.

Uso: Configurações → confirmar dados próprios → Conectar minha Garmin → Sincronizar atividades recentes → Ver minhas atividades. Até 20 resumos por consulta, intervalo de um minuto, atualização assíncrona, sem histórico completo, GPS, curvas ou splits. E2E usa transporte controlado e dados exclusivos do banco de teste, nunca a chave real. Desconectar retira acesso local e impede publicação tardia; não exclui a chave na Garmin ou apaga automaticamente o histórico retido. Exclusão definitiva do histórico é operação administrativa ainda não automatizada nesta entrega.

Validação: 40 testes unitários, 53 de integração PostgreSQL e dois E2E passaram (login local em desktop/tablet/mobile; Garmin pessoal em desktop/mobile, incluindo fila, origem e desconexão). Testes específicos cobrem autorização/CSRF, dono, cadastro próprio sem aceites demo, concorrência, idempotência entre consultas/reconexões, atualização de revisão, 429/Retry-After, 401 e retorno de reconexão após retirada. Build API/web, tipos, lint, formatação e diff verificados. Business/convites reais, IA e integração TrainingPeaks permanecem pendentes. Nenhuma sprint foi declarada concluída nem houve merge em main.

## Correção do piloto — Arthur treinador, titular Garmin como aluno — 26/12/2026

Responsável esclareceu que a conta de treinador é Arthur Balduino e que sua própria Garmin será usada como aluno de Arthur. Corrigido o pressuposto de criar perfil esportivo do treinador: agora a conexão exige um aluno existente e selecionado no perfil. Nenhum atleta é criado a partir de Coach. Inspeção anterior: um coach local Arthur, zero alunos, zero vínculos pessoais e zero atividades pessoais; nenhum dado foi removido, transferido ou reassociado.

Fluxo vigente: Alunos → cadastrar o titular Garmin com seu próprio nome/e-mail → abrir perfil → Convite e conexão Garmin → confirmar que o cadastro representa o titular da chave → Conectar Garmin do aluno → Sincronizar atividades recentes → Ver atividades do aluno. Configurações contém somente atalho para o aluno vinculado ou para a lista de alunos. O envio de convite/e-mail não é executado nem simulado nesta etapa.

Modelo/provider/fila preservados, sem migration. Versão da confirmação atualizada para personal-student-local-1, sem aceitar automaticamente o texto anterior. Conexão exige athleteId do treinador configurado, vínculo não encerrado e confirmação explícita. Primeira associação fica fixa, inclusive depois de desconectar; outro aluno do mesmo coach ou aluno de outro coach é recusado. O nome legado GARMIN_PERSONAL_OWNER_COACH_ID identifica a conta de treinador operadora do teste, não o dono físico da Garmin.

Validação repetida: 40 unitários, 53 de integração PostgreSQL e dois E2E passaram. O E2E Garmin cadastra aluno distinto do coach e verifica que há exatamente um Athlete, conecta/sincroniza/consulta origem e desconecta em desktop/mobile; login local também validado em desktop/tablet/mobile. Builds/tipos, lint, formatação e diff verificados. Chave privada e fonte de dados reais preservadas; fixture somente no banco isolado. Sem novo acesso Business, envio de convite, importação operacional automática ou merge em main.
