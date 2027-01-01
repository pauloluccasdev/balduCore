# Design system — revisão local Baldu Insights v3

Estado: trabalho local para revisão visual, solicitado pelo responsável. **Não realizar commit, push ou publicação desta reformulação enquanto não houver nova instrução.** Não representa aceite estético ou sprint concluída.

## Direção autorizada

O responsável pediu uma revisão completa da apresentação, com referência no projeto local Lucx Tech: fontes, pesos, espaçamentos, botões, bordas, sombras e controles próprios. Também solicitou retirar o cadastro fixo na lateral da lista de alunos e remover setas decorativas dos links/botões. Vermelho #EF3338, dark/light e navegação funcional do BalduCore permanecem como identidade do produto.

As oito referências originais e a imagem de reformulação anterior continuam preservadas em references. A nova instrução prevalece para os componentes e tokens desta revisão. Elementos editoriais da homepage Lucx são adaptados à densidade de uma ferramenta de gestão; não incorporar seções, números, clientes ou conteúdo da Lucx ao produto.

## Referência HTML atual

Em 26/12/2026, o responsável forneceu `Lucx Tech - Baldu Insights v3.html` e autorizou sua aplicação visual preservando os ajustes feitos nesta sessão. Uma cópia integral, incluindo licenças dos assets, está em [references/lucx-baldu-insights-v3.html](references/lucx-baldu-insights-v3.html).

A adaptação usa o fundo bege #EFE7D4, branco nos painéis/sidebar, bordas #ECE3CF e texto marrom escuro no tema claro. Mantém a marca vermelha #EF3338 previamente aprovada e o tema escuro. Sidebar contínua de 224 px, painéis de raio 12 px, ritmo mais compacto e login com formulário e painel editorial em duas colunas. Mobile mantém drawer e formulário de login em uma coluna. O HTML contém dados e fluxos demonstrativos; não foram incorporados ao domínio, à autenticação ou às integrações.

Preservar: modalidade automática sem botão de aplicar; tema apenas no header autenticado; logout em dropdown; ações dos cards em três pontos; rolagem discreta só na navegação; rodapé sem nome; cadastro em diálogo; controles próprios; horários apresentados em America/Sao_Paulo sem sufixo UTC. Datas internas e cálculo dos filtros continuam com a semântica vigente, sem migration nesta revisão.

## Tipografia e hierarquia

Geist no corpo, títulos e controles, extraída sem modificação do pacote HTML fornecido e hospedada localmente via next/font/local. Licença SIL Open Font License preservada em apps/web/src/app/fonts/geist-OFL.txt e no HTML de referência. Não há download no build ou chamada ao Google Fonts pelo navegador.

- Título de página: 24–28 px/600; login 30 px.
- Título de card: 16 px/600; seções em 13–14 px/500.
- Corpo: 14 px/400; controles em 13 px/400–500.
- Legendas: 11–12 px, pesos moderados; números em 32 px/600 com tabular numerals.
- Espaçamento de cards: 20–22 px; intervalos de 12–14 px. Superfícies sem glow ou sombra pesada.

## Componentes e interação

- Botões retangulares suaves, principal vermelho e secundário neutro; links de navegação discretos, sem setas de texto decorativas. Ícones funcionais continuam nos controles que precisam deles.
- Select compartilhado: combobox próprio com popup/listbox, seleção, estado desabilitado, foco, ArrowUp/Down, Home/End, Enter, Escape, Tab e busca por texto. Hidden input mantém envio dos formulários GET; não há select/dropdown visual do sistema operacional.
- Datas: campo textual dd/mm/aaaa com calendário próprio, navegação por mês e teclado, limpar/hoje; hidden input preserva ISO yyyy-mm-dd para a API. Sem alterar a semântica UTC dos filtros.
- Checkboxes/radios e campos numéricos com aparência da aplicação, sem spinners decorativos.
- Lista de alunos em largura total. Novo aluno abre diálogo com foco, Escape, backdrop e retorno ao gatilho; cadastro continua usando a API/validação/autorização existentes. Edição permanece no perfil.
- Sidebar sem chevron decorativo em cada item; estados ativos, foco, ícones e drawer mobile preservados.

Os novos controles são componentes de apresentação; não alteram entidades, credenciais, consentimentos, regras de cálculo ou isolamento. Não foi instalada biblioteca, criada migration ou adicionada chamada externa de negócio.

## Validação e revisão

Build de produção, typecheck e lint dos componentes alterados passaram. Os dois cenários E2E de revisão passaram: controles/interações e matriz de telas em 1440/1024/390 px nos dois temas (42 capturas). Também foram verificados filtro automático, menu de ações dos cards, botão único de tema, rodapé sem nome e ausência de UTC no horário de consulta. A revisão estética final continua com o responsável. Revisão E2E isolada usa a fixture pessoal de testes e nunca a chave real: E2E_UI_REVIEW=true node --env-file=.env node_modules/@playwright/test/cli.js test --config playwright.local-auth.config.ts. Capturas de revisão ficam em /tmp/balducore-design-review, fora do repositório.

A matriz cobre dashboard, alunos, atividades, análise, monitoramento, configurações e perfil em light/dark e 1440/1024/390 px, além de calendário, select e diálogo. A regressão funcional ampliada de atividades/análise/feedback, iniciada antes desta referência HTML, ainda tem falhas pendentes e não está declarada aprovada. Não executar fixtures ou alterar dados de teste no banco operacional para avaliar a aparência.

## Materiais e navegação do acompanhamento

A galeria autenticada em `/design-system` usa os componentes da aplicação. Em
`apps/web/src/design-system`, foundations.css define cores, raios e movimento,
materials.css controla os níveis clear, thin, regular, thick e solid e
platform.css adapta as superfícies e a navegação. Aplique o atributo
`data-glass` e uma classe `glass-regular` ou equivalente para uma nova
superfície flutuante. Prefira os cards sólidos existentes para relatórios e
textos longos. A iluminação vem das bordas, do fundo filtrado e da sombra
interna. A preferência por transparência reduzida aplica fundo opaco.

No celular, o dock dá acesso a Início, Alunos, Assistente e Menu. A fila de
revisão no início abre o aluno, a semana e a atividade no assistente. A revisão
e as notas usam os mesmos recursos autorizados da central de monitoramento.

A distribuição por modalidade aceita séries com rótulo e valor, em barras ou
rosca, acompanhadas dos valores em texto. O controle de quantidade preserva
limites em cada extremidade. O interruptor usa semântica nativa de checkbox
com papel de switch. A galeria usa dados de exemplo.
