# Design system — reformulação visual de 26/12/2026

Estado: implementação para revisão visual, não aprovada como entrega concluída. Escopo autorizado pelo responsável técnico: reformular botões, bordas, sombras e componentes compartilhados seguindo a nova referência; manter o vermelho #EF3338, conforme resposta explícita.

## Referências e alcance

A [referência enviada](references/refresh-2026-12/dashboard-style.webp) orienta a linguagem de superfícies, controles, profundidade e navegação. As oito imagens originais continuam preservadas para consulta dos fluxos esportivos. A nova imagem prevalece na direção estética autorizada; não implica incorporar finanças, cartões de pagamento, calendário de prescrição, métricas fictícias ou outro recurso do produto retratado.

Interpretação implementada: grafite neutro, contraste entre superfícies, vermelho como ação e marca, atmosfera discreta, sidebar destacada, cards arredondados, botões em cápsula, campos suaves, filtros segmentados e bordas de baixa intensidade. O tema claro é uma adaptação, pois não foi fornecida referência clara equivalente. A fonte exata da imagem não foi identificada; manter Arial/Helvetica evita baixar ou atribuir uma fonte sem evidência.

## Tokens e componentes

Fonte dos tokens: `apps/web/src/app/globals.css`, em `:root` e `[data-theme='light']`.

| Grupo        | Tokens / comportamento                                                                                                                                   |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Superfícies  | `--background`, `--sidebar`, `--surface`, `--surface-raised`, `--surface-hover`, `--control-background`; tema escuro grafite e tema claro neutro quente. |
| Marca        | `--accent: #ef3338`, `--accent-hover`, `--accent-soft`, `--on-accent`; texto escuro nos botões vermelhos para contraste.                                 |
| Conteúdo     | `--text`, `--muted`, `--success`, `--warning`, `--danger`; erro não depende só da cor de marca.                                                          |
| Limites      | `--border` discreta e `--border-strong` para controles; foco visível em vermelho, separado dos estados hover.                                            |
| Forma        | `--radius: 20px`, `--radius-control: 12px`, `--radius-pill: 999px`; sidebar 24px e cartão de login 28px.                                                 |
| Profundidade | `--shadow` para superfícies, `--shadow-raised` para login/jornada/menu; sem blur pesado ou novos assets externos.                                        |
| Movimento    | `--ease: 160ms ease`; preferência reduced-motion remove animações e transições.                                                                          |

Reutilizar `.button`, `.primary-button`, `.card`, `.badge`, `.period-switch` e tokens para novas interfaces. Campos dos módulos existentes recebem o mesmo tratamento centralizado, sem alterar seus contratos ou estados. Não criar paletas ou sombras específicas por feature. Novos componentes devem preservar estados disabled, foco, erro e carregamento, além dos nomes acessíveis.

## Responsividade e limites

Sidebar desktop flutuante mantém os pontos de quebra existentes. Abaixo de 768px continua o drawer modal com abertura/fechamento e navegação por teclado. Tabelas mantêm scroll interno acessível; nenhum overflow horizontal de página é desejado. Padding e alvos de interação se adaptam ao celular.

Não há nova biblioteca, dependência de fonte, endpoint, migration, regra de autorização ou mudança de dados. Fluxos demo, avisos de dados sintéticos e estados de funcionalidades adiadas continuam explícitos. A aparência pode ser avaliada localmente antes do aceite; não é uma reprodução pixel a pixel da aplicação financeira.

## Validação da primeira revisão visual

Build de produção do frontend, typecheck web, lint do monorepo, Prettier dos arquivos alterados e git diff --check passaram. Agent Browser: login demo; 36 visitas (seis telas × dois temas × três larguras: 1440, 1024 e 390px) e 12 visitas a perfil, análise e feedback (dois temas × desktop/mobile), sem overflow horizontal ou redirecionamento inesperado. Quatro gráficos Recharts confirmados após carregamento. Verificados menu móvel com navegação/fechamento, filtro de sete dias, troca de tema e foco visível por teclado. Nenhum erro de página registrado nessa sessão.

Capturas inspecionadas localmente em /tmp/baldu-redesign-*.png; não contêm credenciais e não são adicionadas como fixtures. Não houve repetição das suites de domínio/API, pois a implementação altera somente CSS. Esta revisão não certifica acessibilidade completa nem equivalência pixel a pixel; aceite estético permanece com o responsável técnico.

## Simplificação da experiência — incremento autorizado

Após a primeira versão visual, o responsável técnico aprovou reduzir navegação e densidade. Cards de indicadores do início foram substituídos por listas de trabalho. Componentes `Card` suportam expansão nativa por `details/summary`, sem biblioteca nova. Navegação contém Início e Alunos; Configurações permanece no rodapé.

Uma atividade tem um único título e região principal. Análise e avaliação são compostas como seções internas; comparação, dados técnicos e campos avançados ficam sob demanda. Observações ficam visíveis, e salvar conserva as regras de versão/contexto já existentes. O perfil prioriza atividades, recolhendo manutenção cadastral e integração. Regras completas e compatibilidade de URLs em [produto](../product/mvp-01.md).

### Validação da simplificação

Build web de produção, typecheck, lint, formatação e diff passaram. E2E: 12 cenários de fundação/alunos e 27 de demo/convites/Garmin/FIT/análise/feedback/monitoramento/início, totalizando 39 em desktop/tablet/mobile. Nove cenários de início, avaliação e convite foram reexecutados após o ajuste final da ordem dos campos, também aprovados. Incluem isolamento, retirada do vínculo, falha de atualização, conflito de edição, preservação do rascunho, histórico e expansões por teclado.

Porta 3000 ocupada por listener externo sem resposta nesta distro: usado harness temporário em /tmp/baldu-simple-e2e com os mesmos testes, substituindo apenas origem/porta por 127.0.0.1:3002 e referências de import para o diretório temporário. Fixture de autenticação e worker usaram balducore_test, separado do banco demonstrativo. Não houve bypass de autenticação nem alteração de regras de origem. Harness, logs e capturas ficam fora do Git; configurações versionadas continuam com porta 3000.

Após os testes, restaurar demo operacional em http://localhost:3002 usando a origem exata configurada. Login por senha e e-mail real continuam pendentes; esta entrega modifica a experiência do MVP existente. Aceite visual e funcional final permanece com o responsável técnico.
