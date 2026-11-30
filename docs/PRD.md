# PRD — Paty Eventos

## Revisão de UX — 07/10/2026

Requisitos adicionais solicitados e autorizados para implementação e publicação:

- Evitar zoom automático ao focar campos em celular, com fonte mínima de 16 px, preservando zoom de acessibilidade.
- Interface mais objetiva, bordas de campos contrastantes e botões de ação largos no mobile.
- Selecionar todo o conteúdo ao focar ou clicar em campos numéricos.
- CPF/CNPJ e moeda com máscaras durante a digitação; moeda com entrada de dígitos em centavos (`1234` → `12,34`). Valores persistidos permanecem numéricos.
- Resumo da locação no final da tela; edição com minibotões Lucide acessíveis.
- Nomes de itens salvos e exibidos em maiúsculas; documentos históricos mantêm seus snapshots, com apresentação dos itens em maiúsculas.
- Gestão de emissão, visualização, recebimentos, reembolsos, correção, transferência e cancelamento em uma tela própria de Faturas na sidebar.
- Dashboard com indicadores reais e gráficos simples ECharts.
- Ícone WhatsApp junto dos telefones, com URL normalizada incluindo DDI e DDD.
- Foto principal do produto no cadastro/edição, com prévia, tipos JPG/PNG/WebP e limite de 5 MB. Fotos em bucket privado com autorização explícita da gestora.
- Exportação do backup inclui os binários das fotos referenciadas; restauração por ferramenta administrativa complementar.
- OG image, favicons, ícones Apple/Android e manifest gerados a partir da logo fornecida.


Status: aprovado pelo usuário em 07/10/2026; implementação multitask autorizada. A entrega está sendo validada conforme os critérios abaixo.

## Objetivo

Permitir à gestora cadastrar e editar itens e clientes e emitir faturas de locação com numeração sequencial, dados da empresa e cálculos automáticos.

## Escopo confirmado

- Catálogo de itens, cadastro de clientes e emissão de faturas.
- A quantidade física poderá ser cadastrada; a conferência de disponibilidade será manual no MVP.
- Sem bloqueio por disponibilidade ou reservas por data no lançamento.
- Reservas, retirada, devolução e avarias ficam para uma fase posterior.

## Requisitos já solicitados

- Organizar os dados do catálogo PDF para uso no sistema.
- Selecionar clientes previamente cadastrados.
- Criar cliente em modal simples por uma opção fixada no topo do seletor e selecioná-lo após salvar.
- Interface mobile-first, amigável e intuitiva.
- Preencher os dados da empresa e calcular quantidade × preço e totais automaticamente.
- Incluir infraestrutura, modelagem de dados, backend, frontend e critérios de entrega no PRD final.

## Locação e faturamento — confirmado

- A locação reúne cliente, evento, itens e valor total contratado.
- Uma locação pode gerar uma ou mais faturas, sem recadastrar seus itens.
- Cada fatura possui numeração própria e representa uma cobrança integral ou parcial da locação.
- O total contratado e o valor cobrado na fatura são conceitos distintos e devem ser apresentados sem ambiguidade.
- Exemplo aceito: uma locação de R$ 3.000,00 pode gerar uma fatura integral ou três faturas de R$ 1.000,00.
- Faturas parciais apresentam todos os itens e seus valores originais, sem distribuir itens entre parcelas.
- Apresentar um resumo claro com total da locação, identificação da parcela (ex.: 1 de 3), valor desta fatura e vencimento.
- Exemplo aceito: itens totalizando R$ 3.000,00, parcela 1 de 3 e valor desta fatura de R$ 1.000,00.

## Plano de parcelas — confirmado

- A locação pode ter um plano de parcelas com valores e vencimentos.
- Permitir ajustar valores e vencimentos das parcelas ainda não emitidas.
- A soma das parcelas deve ser igual ao valor total contratado.
- Parcelas com faturas já emitidas ficam protegidas contra alteração direta.
- A identificação das parcelas nas faturas emitidas permanece preservada mesmo após ajustes no plano.

## Numeração das faturas — confirmado

- Sequência contínua, sem reinício anual, apresentada com no mínimo cinco dígitos (ex.: `00007`).
- Configurar o próximo número na implantação após conferir a última fatura realmente emitida.
- Rascunhos não consomem números.
- Cancelamentos não permitem reutilizar números.
- Gerar o número no banco ao emitir, com proteção contra concorrência, duplo clique e repetição da mesma solicitação.

## Preservação e correção de faturas — confirmado

- Rascunhos podem ser editados livremente.
- Após a emissão, preservar o documento e seus dados; não permitir edição direta.
- Corrigir uma fatura emitida por cancelamento com motivo e emissão de uma nova fatura.
- Nunca reutilizar o número da fatura cancelada.
- Quando houver recebimentos vinculados, exigir sua correção ou transferência antes do cancelamento, preservando o histórico.
- Disponibilizar ações guiadas “Corrigir lançamento” e “Transferir recebimento”, com motivo obrigatório e histórico preservado.
- Correção de lançamento não representa devolução efetiva de dinheiro; reembolsos são registros distintos.
- Transferir recebimentos somente entre faturas da mesma locação, sem ultrapassar o saldo da fatura de destino.
- O fluxo de substituição de fatura deve permitir resolver os recebimentos e concluir o cancelamento sem deixar a gestora presa entre etapas dependentes.

## Alterações da locação após faturamento — confirmado

- Permitir alterar itens e total contratado após a emissão da primeira fatura, registrando as mudanças no histórico.
- Faturas emitidas preservam os dados originais, inclusive itens e valores.
- Exigir ajuste das parcelas ainda não emitidas para fechar o novo total contratado.
- Se todas as parcelas já tiverem sido emitidas, um acréscimo gera uma cobrança complementar.
- Bloquear reduções quando cobranças válidas ou recebimentos líquidos excederem o novo total contratado.
- Para prosseguir, corrigir as faturas afetadas e registrar eventual devolução efetiva de dinheiro.

## Reembolsos — confirmado

- Registrar manualmente reembolsos com valor, data e motivo, preservando o histórico.
- Considerar reembolsos na apuração dos recebimentos líquidos da locação.
- Exemplo aceito: se uma locação paga de R$ 3.000,00 for reduzida para R$ 2.500,00, exigir a regularização das cobranças e o registro da devolução de R$ 500,00 antes de concluir a redução.

## Cancelamento de locação — confirmado

- Permitir cancelar a locação com motivo obrigatório, preservando o histórico.
- Antes de concluir o cancelamento, exigir regularização das faturas e dos recebimentos.
- Se houver multa acordada, registrá-la manualmente como serviço cobrado; não calcular multas automaticamente.
- Registrar como reembolso apenas dinheiro efetivamente devolvido.

## Recebimentos — confirmado

- Registrar manualmente recebimentos vinculados à fatura, informando valor, data e forma de pagamento.
- Permitir pagamentos parciais e calcular o saldo da fatura.
- Mostrar a situação da fatura: em aberto, parcialmente paga ou paga.
- Não incluir integração bancária no MVP.
- Exemplo: uma fatura de R$ 1.000,00 com recebimento de R$ 600,00 fica parcialmente paga, com saldo de R$ 400,00.
- Bloquear recebimentos acima do saldo da fatura.
- Quando um pagamento cobrir várias parcelas, distribuir o valor em registros nas respectivas faturas.
- Não incluir adiantamentos sem fatura correspondente nem créditos avulsos no MVP.

## Usuários — confirmado

- Apenas a gestora acessará o sistema no lançamento.
- Não há necessidade de múltiplos usuários ou níveis distintos de permissão no MVP.
- Login por e-mail e senha, com conta da gestora criada previamente.
- Recuperação de senha por e-mail e cadastro público desativado.
- Apenas a conta explicitamente autorizada da gestora pode acessar clientes, locações e informações financeiras.

## Infraestrutura — confirmado

- Frontend em React + Vite.
- Banco de dados e autenticação no Supabase Free.
- Hospedagem da interface no Cloudflare Pages Free.
- Endereço gratuito `pages.dev`, sem domínio próprio no lançamento.
- Aceitar no piloto a possibilidade de pausa do Supabase Free por baixa atividade durante sete dias; reavaliar um plano pago se isso prejudicar a operação.
- Contas de hospedagem e banco ficarão sob administração do responsável técnico (usuário solicitante).
- A gestora terá sua própria conta de acesso ao aplicativo, distinta das contas administrativas dos provedores.
- Provisionar os serviços nas contas do administrador técnico; conferir os meios de recuperação de acesso na preparação do ambiente.

## Backup — confirmado

- Backup manual no piloto, sob responsabilidade do administrador técnico.
- Realizar semanalmente e antes de mudanças importantes.
- Disponibilizar exportação completa dos dados, incluindo clientes, catálogo, locações, parcelas e histórico financeiro.
- A exportação deve permitir restaurar os dados; validar a restauração antes do lançamento.
- Backup automático não é requisito do MVP.

## Dados de entrada e histórico — confirmado

- Não migrar locações, faturas ou pagamentos históricos no lançamento.
- Importar o catálogo e iniciar com os novos atendimentos.
- Cadastrar clientes anteriores conforme forem utilizados.
- Preservar documentos antigos nos arquivos existentes e continuar a numeração após a última fatura realmente emitida.

## Preparação e importação do catálogo — confirmado

- Lançar com o catálogo do PDF pré-carregado.
- Antes de importar, normalizar os nomes e categorizar os itens quando possível.
- Preservar a descrição original para conferência da normalização.
- Separar bens para locação de serviços.
- Sinalizar duplicidades, preços divergentes e unidades ambíguas para revisão pela gestora dentro do sistema.
- Não presumir quantidade física a partir de informações ambíguas; usar quantidade não informada quando necessário.
- Excluir registros de pagamentos e saldos do catálogo e preservá-los em uma lista de revisão da extração.
- Não exigir revisão integral do catálogo antes do lançamento.

## Serviços, descontos e total — confirmado

- Frete e montagem são serviços selecionáveis na locação, com descrição e preço ajustáveis.
- Permitir desconto em reais ou percentual sobre o subtotal completo de bens e serviços.
- Exibir subtotal, desconto e total contratado separadamente.
- Descontos da locação não alteram os preços padrão do catálogo.

## Cadastro de clientes e requisitos de emissão — confirmado

- Cadastro rápido exige apenas nome; telefone, CPF/CNPJ e endereço são opcionais nesse momento.
- Antes da emissão da primeira fatura, exigir CPF/CNPJ e endereço do cliente, além do nome.
- Permitir completar os dados do cliente na própria tela de locação, sem perder o trabalho em andamento.
- O fluxo de criação pelo seletor abre uma modal simples e seleciona automaticamente o cliente após salvar.

## Dados do evento — confirmado

- Permitir salvar a locação como rascunho com dados incompletos.
- Exigir nome e data do evento antes de emitir uma fatura.
- Local/endereço do evento, horários de montagem e retirada e observações são opcionais no MVP.

## Identidade e documento impresso — confirmado

- Redesenhar a fatura mantendo identificação da empresa, informações comerciais e caráter formal.
- Usar layout A4 limpo, com itens legíveis, resumo da parcela e continuação automática em várias páginas.
- Permitir visualizar, imprimir e salvar como PDF pelo navegador.
- Logo original fornecida pelo usuário: `assets/brand/paty-eventos-logo-original.png`.
- Usar a logo como asset ou referência para personalização, preservando o caráter formal do documento.
- Referência visual da marca: preto e dourado; garantir legibilidade na impressão.

## Ordem de serviço — confirmado

- Incluir no MVP uma impressão operacional gerada a partir dos dados da locação.
- Exibir cliente, contato, evento, local, itens, quantidades, horários e observações, quando preenchidos.
- Não exibir preços, totais, parcelas ou recebimentos na OS.
- Não exigir recadastro de dados para gerar a OS.

## Orçamento — confirmado

- Incluir impressão “Orçamento” a partir do rascunho, com itens, valores e total.
- Gerar orçamento não consome número de fatura.
- Após aprovação do cliente, a gestora aproveita os mesmos dados para confirmar a locação e emitir cobranças.
- Disponibilizar botão “Confirmar locação”, acionado manualmente pela gestora após aprovação do cliente por um meio externo.
- Registrar a data da confirmação e liberar a emissão de faturas e da OS após essa ação.
- Não exigir assinatura digital nem gerar reserva de estoque ao confirmar no MVP.

## Cadastro de itens durante a locação — confirmado

- Fixar a opção “Cadastrar novo item” no topo do seletor de itens.
- Abrir uma modal com nome, tipo (bem ou serviço), categoria, unidade e preço.
- Ao salvar, incluir o item no catálogo e selecioná-lo automaticamente na locação.
- Permitir preencher quantidade física e observações posteriormente.
- Preservar os dados da locação em andamento ao abrir, salvar ou fechar a modal.

## Condições comerciais — confirmado

- Oferecer uma sugestão inicial de condições comerciais para orçamento e fatura.
- Permitir à gestora editar o padrão nas configurações e ajustar o texto de cada documento antes da emissão.
- Preservar o texto utilizado em cada fatura emitida; mudanças no padrão não alteram documentos antigos.
- Não reproduzir automaticamente a referência legal presente no Word nem presumir multas, responsabilidades ou cláusulas não acordadas.
- Sugestão inicial, sujeita à revisão da gestora: “Este documento descreve os itens, serviços e valores propostos ou contratados para o evento identificado. O pagamento seguirá os valores e vencimentos apresentados. Local e horários de entrega, montagem e retirada serão combinados com a Paty Eventos. Alterações nos itens, serviços ou datas deverão ser confirmadas com a empresa e poderão atualizar os valores e o plano de pagamento.”

## Proposta técnica: arquitetura

- Aplicação web responsiva em React, TypeScript e Vite, em português brasileiro.
- Hospedagem estática no Cloudflare Pages; persistência e autenticação no Supabase.
- Sem servidor Node permanente, integração bancária, aplicativo nativo ou geração de PDF por serviço externo no MVP.
- Operações comuns de cadastro pelo cliente Supabase, protegidas por autorização no banco.
- Operações financeiras e emissão por funções transacionais do Postgres, acessadas pela API do Supabase.
- Contratos dessas operações compartilhados pelo frontend e pelos testes; o banco é a fonte de verdade dos valores persistidos.
- Credenciais públicas de conexão no frontend; nenhuma chave administrativa ou `service_role` no navegador ou no repositório.
- Migrations versionadas, dependências com versões fixadas e lockfile; README com desenvolvimento, publicação, backup e recuperação.
- Revisar documentação atual do Supabase e limites dos provedores antes de implementar e publicar.

## Proposta técnica: modelagem de dados

Os nomes abaixo são referências de implementação. O glossário de negócio está em `CONTEXT.md`.

| Entidade               | Conteúdo e relações                                                                                                                                                                                      |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `company_settings`     | Identificação da empresa, endereço, contato, dados bancários/PIX, logo e condições comerciais padrão.                                                                                                    |
| `authorized_operators` | Conta da gestora autorizada a operar; provisionamento pelo administrador técnico, sem permissão para a gestora autorizar novas contas.                                                                   |
| `categories`           | Categorias editáveis do catálogo.                                                                                                                                                                        |
| `catalog_items`        | Código, nome normalizado, nome original, tipo bem/serviço, categoria, unidade, preço padrão, quantidade física opcional, dimensões, observações, ativo/inativo e sinalização de revisão.                 |
| `customers`            | Nome, CPF/CNPJ, telefone, endereço e observações; identificação fiscal normalizada para pesquisa e prevenção de duplicidade.                                                                             |
| `rentals`              | Cliente, nome/data/local do evento, horários opcionais, observações, condições comerciais, estado, confirmação, desconto, totais e versão para controlar alterações concorrentes.                        |
| `rental_lines`         | Itens ordenados da locação; referência ao catálogo e cópia de descrição, tipo, unidade e preço ajustados para a contratação, quantidade e total da linha.                                                |
| `installments`         | Parcelas da locação com ordem, valor, vencimento e vínculo com a cobrança; plano vigente deve fechar o total contratado.                                                                                 |
| `invoices`             | Fatura numerada, parcela, valor cobrado, vencimento, identificador de emissão idempotente, cópia imutável da empresa/cliente/evento/itens/totais/condições e dados de emissão/cancelamento/substituição. |
| `payment_entries`      | Lançamentos de recebimento, correção e transferência com origem, destino, valor, data, forma, motivo e vínculos de compensação; registros históricos preservados.                                        |
| `refunds`              | Reembolsos efetivos, vinculados à locação e aos recebimentos de origem, com valor, data e motivo.                                                                                                        |
| `audit_events`         | Histórico de alterações relevantes, autor, horário, entidade, operação e dados necessários para reconstruir o ocorrido.                                                                                  |
| `invoice_counter`      | Próximo número de fatura, protegido contra alteração pela interface após configuração inicial.                                                                                                           |

### Tipos e integridade

- Chaves primárias UUID, chaves estrangeiras e índices nas relações e nas buscas efetivamente utilizadas.
- Valores monetários e quantidades em `numeric`, sem ponto flutuante para cálculos financeiros; moeda BRL.
- Quantidade física desconhecida é nula, não zero. Bens cobrados por unidade aceitam inteiros; medidas aceitam frações compatíveis com a unidade.
- Data de evento, vencimento e pagamento em `date`; registros de auditoria em `timestamptz`, apresentados em `America/Sao_Paulo`.
- Arredondar total de cada linha a centavos; somar linhas e aplicar desconto. Em divisão de parcelas, alocar a diferença de centavos de forma explícita na última parcela.
- Validar quantidade positiva, preço não negativo, desconto entre zero e subtotal e cobranças/recebimentos positivos.
- Saldo e situação de pagamento são derivados dos lançamentos efetivos, evitando campos independentes que possam divergir.
- Estado documental (emitida/cancelada) é separado da situação financeira (em aberto/parcialmente paga/paga).
- Itens e clientes já utilizados são inativados em vez de excluídos; a integridade do histórico deve ser preservada.
- Orçamento e OS referenciam a locação; não participam da sequência de numeração das faturas. Usar o identificador da locação na OS.

### Operações transacionais

- Emitir: conferir autorização, confirmação da locação, dados obrigatórios, plano vigente, versão e valores; bloquear contador, atribuir número e persistir a cópia documental em uma transação.
- Repetir a mesma solicitação de emissão retorna a mesma fatura, sem gerar outro número; números são únicos no banco.
- Uma parcela admite no máximo uma fatura válida por vez; substitutas preservam vínculo com a cancelada.
- Registrar recebimento: bloquear a cobrança, recalcular saldo e rejeitar excesso mesmo com solicitações simultâneas.
- Alterar locação/plano: validar o conjunto completo em uma operação; não persistir um plano intermediário incompatível com o total.
- Substituir fatura: fluxo guiado e transação coordenam nova cobrança, transferência/correção dos recebimentos e cancelamento da anterior. Não exigir que a gestora encontre uma sequência impossível entre essas etapas.
- Correção de recebimento preserva o lançamento original e registra a compensação e o valor correto; não disfarçar reembolso como correção.
- Reembolso não pode exceder os recebimentos ainda não devolvidos; sua relação com a fatura deve manter o cálculo dos saldos consistente.
- Cancelar locação: apresentar valores a manter, cancelar ou devolver; permitir manter cobrança válida de multa acordada, se aplicável. O cancelamento não apaga recebimentos reais.
- Restringir operações sensíveis a funções validadas; regras financeiras não dependem apenas de botões desabilitados na interface.

### Autorização

- RLS em todas as tabelas expostas; negar acesso anônimo e de qualquer conta que não seja a gestora autorizada.
- Autenticação sozinha não concede acesso; conferir o usuário explicitamente autorizado.
- A gestora não pode editar a lista de operadores autorizados, o contador diretamente ou o histórico de auditoria.
- Funções verificam o usuário, permissões, integridade e motivos obrigatórios. Quando exigirem privilégios elevados, limitar grants, definir `search_path` seguro e impedir execução anônima.
- Recuperação de senha deve funcionar no endereço publicado; validar remetente, entrega, redirecionamento e eventual necessidade de SMTP próprio antes do lançamento.

## Proposta técnica: experiência e telas

### Navegação e trabalho diário

- Mobile-first, com teste a partir de 360 px; navegação clara para Locações, Clientes, Catálogo e Configurações.
- Tela inicial prioriza “Nova locação”, locações recentes e cobranças em aberto; evitar dashboards extensos.
- Busca por cliente, evento ou número de fatura, com filtros simples de estado e período.
- Editor da locação organizado em cliente, evento, itens, valores, parcelas e documentos; em celular, itens em cartões, sem exigir rolagem horizontal de tabelas.
- Resumo de subtotal/desconto/total sempre fácil de consultar; distinguir total contratado, faturado, recebido líquido e saldo.
- Valores e datas formatados em pt-BR, máscaras úteis e teclado adequado ao campo.
- Informar pendências de emissão perto dos campos, com ação para completar os dados sem sair do fluxo.
- Preço/descrição ajustados na locação não alteram o catálogo; mudança global só no cadastro de item.
- Ao configurar parcelas iguais, sugerir divisão automática e permitir ajustes de valores e vencimentos antes da emissão.
- Priorizar ações “Salvar rascunho”, “Visualizar orçamento”, “Confirmar locação”, “Emitir fatura” e “Gerar OS” conforme o estado.
- Salvar rascunho explicitamente, indicar alterações não salvas e impedir perda silenciosa ao navegar. Modais preservam todos os dados do editor.

### Seletores e cadastros rápidos

- Pesquisa de clientes e itens por texto, com opção de criação sempre fixada no topo.
- Modal com foco inicial apropriado, labels, erros junto dos campos, fechamento por teclado e retorno de foco ao seletor.
- Cliente/item criado é selecionado automaticamente, sem recarregar nem reiniciar o editor.
- CPF/CNPJ existente direciona ao cadastro encontrado, evitando duplicação silenciosa; oferecer confirmação para nomes semelhantes.
- Busca do catálogo deve ignorar diferenças de caixa e acentos; filtros por categoria e sinalização de itens a revisar.

### Documentos

- Prévia e impressão de orçamento, OS e fatura com estilos próprios para A4 e quebra de página.
- Fundo predominantemente branco, texto escuro, logo original em tamanho discreto e dourado como detalhe; legibilidade em impressão monocromática.
- Repetir cabeçalho da tabela onde suportado, evitar cortar linhas e impedir sobreposição de totais/rodapé em documentos longos.
- Fatura de parcela lista todos os itens e apresenta subtotal/desconto/total contratado, parcela, valor cobrado, vencimento e dados de pagamento.
- Reimpressão da fatura usa a cópia histórica, não os cadastros atuais. Fatura cancelada deve ser identificada como cancelada sem alterar seus valores históricos.
- OS nunca renderiza valores financeiros, incluindo na impressão e no conteúdo oculto do documento operacional.
- “Salvar PDF” usa a impressão do navegador; validar esse fluxo em desktop e acesso à impressão em celular, explicando as opções nativas disponíveis.
- Sem envio automático por WhatsApp/e-mail e sem link público com dados de clientes no MVP.
- Configurações da empresa editáveis; dados extraídos do Word servem como preenchimento inicial a conferir. Dados bancários/PIX incompletos permanecem em branco.

### Acessibilidade e retorno das ações

- Contraste adequado, navegação por teclado, campos rotulados e áreas de toque confortáveis.
- Estados de carregamento, vazio, sucesso e erro em todos os fluxos; mensagem de erro compreensível e possibilidade de tentar novamente.
- Bloquear cliques repetidos enquanto envia; após falha de conexão, recuperar o resultado real antes de repetir emissão ou lançamento financeiro.
- Ações de cancelamento, correção, transferência e reembolso apresentam consequências e exigem motivo quando previsto.

## Proposta técnica: preparação do catálogo

1. Extrair registros com referência à página/posição do PDF e preservar a origem em arquivo de preparação.
2. Normalizar espaços, capitalização e erros evidentes sem eliminar diferenças de cor, material, tamanho ou composição.
3. Classificar em categorias sugeridas: assentos, mesas/aparadores, estruturas/painéis, iluminação, tecidos/tapetes, utensílios, vasos/arranjos, decoração e serviços. Categorias podem ser ajustadas.
4. Separar dimensão, quantidade física e unidade de cobrança; marcar incertezas em vez de inventar informações.
5. Detectar nomes semelhantes e divergências de preço; não fundir automaticamente registros cujo significado seja incerto.
6. Produzir arquivos estruturados de importação e lista de revisão/exclusões. Preservar negativos financeiros fora do catálogo.
7. Importar de forma idempotente por identificador de origem e verificar contagens, preços e amostras contra o PDF.

## Proposta técnica: backup e operação

- Exportação versionada, incluindo relações, cópias documentais, histórico, configurações, contador e referência/asset da marca; não exportar senhas ou segredos.
- Backup autenticado, sem URL pública; manter a cópia baixada fora da hospedagem e do mesmo banco.
- Restauração por procedimento administrativo documentado, em ambiente isolado antes de qualquer sobrescrita de produção.
- Conta de autenticação e credenciais dos provedores são provisionadas separadamente; o backup dos dados do negócio não promete restaurar senhas do Supabase Auth.
- Validar integridade, contagens, saldo, sequência e reimpressão após restauração.
- Orientar administrador sobre pausa do plano gratuito, recuperação de acesso, variáveis de ambiente e exportação semanal.
- Dados de demonstração devem ficar separados dos dados reais; testes não consomem numeração de produção.

## Fora do MVP

- Disponibilidade por data, reservas de estoque, movimentação, retirada/devolução e avarias.
- Múltiplos operadores, permissões por função e múltiplas empresas.
- Histórico legado, integração bancária, conciliação automática, crédito avulso e adiantamento sem fatura.
- Assinatura digital, cálculo automático de multas, emissão fiscal e validação jurídica das condições comerciais.
- Aplicativo nativo, modo offline com sincronização e envio automático de documentos.
- Backup automático e relatórios gerenciais extensos.

## Critérios de aceite e validação

| Cenário                                 | Resultado esperado                                                                                         |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Cliente/item ausente no seletor         | Criar pela opção fixada, selecionar automaticamente e preservar a locação em andamento.                    |
| Dados incompletos                       | Salvar rascunho; impedir emissão e indicar exatamente o que falta.                                         |
| Cálculo da fatura de referência         | 650 + 10 × 60 + 170 + 26 × 40 = R$ 2.460,00.                                                               |
| Desconto e medidas fracionadas          | Arredondamento consistente e valores iguais na interface, banco e documento.                               |
| Parcelamento de R$ 3.000                | Três parcelas de R$ 1.000 fecham o total; fatura distingue itens totais de valor cobrado.                  |
| Divisão com centavos                    | Diferença alocada sem perder ou criar centavos.                                                            |
| Emissão repetida/concorrente            | Um documento por solicitação; sequência única, sem reutilização de cancelados.                             |
| Pagamento parcial                       | Receber R$ 600 em fatura de R$ 1.000 resulta em saldo de R$ 400 e situação parcialmente paga.              |
| Excesso ou concorrência em recebimentos | Rejeitar valor acima do saldo no banco; não permitir excesso por requisições simultâneas.                  |
| Correção, transferência e reembolso     | Preservar original, motivo e histórico; manter saldos consistentes e impedir transferência entre locações. |
| Fatura substituta com recebimento       | Resolver a substituição sem bloqueio circular, número novo e sem duplicar dinheiro recebido.               |
| Alterar cadastro ou locação             | Reimprimir fatura antiga com dados originais.                                                              |
| Acrescentar itens após faturamento      | Ajustar parcelas pendentes ou gerar cobrança complementar, mantendo histórico.                             |
| Redução/cancelamento com pagamento      | Exigir regularização; tratar devolução efetiva e multa manual sem apagar recebimentos.                     |
| OS                                      | Exibir dados operacionais, sem valores financeiros.                                                        |
| Documentos longos                       | Impressão A4 legível em várias páginas; testar ao menos uma locação com 50 linhas.                         |
| Acesso indevido                         | Usuário anônimo ou autenticado não autorizado não acessa dados nem funções, mesmo pela API.                |
| Recuperação de senha                    | Link recebido e utilizável no endereço publicado.                                                          |
| Importação repetida                     | Não duplicar catálogo; itens ambíguos permanecem sinalizados.                                              |
| Backup/restauração                      | Recuperar registros e relações e reproduzir documento e saldos em ambiente isolado.                        |
| Fluxo mobile                            | Completar cadastro → locação → confirmação → fatura → recebimento em viewport de 360 px.                   |

Executar testes de integração das regras financeiras e autorização e testes dos fluxos principais. Build e checagem de tipos devem passar. Fazer QA visual de documentos e telas em celular e desktop. Não considerar a entrega concluída apenas porque o deploy respondeu.

## Plano para a run multitask após aprovação

1. Preparação central: estrutura do projeto, contratos de dados/operações, ambientes e responsabilidades dos agentes.
2. Frentes paralelas com arquivos/responsabilidades delimitados:
   - Dados/backend: migrations, RLS, operações transacionais, auditoria, backup e testes financeiros.
   - Frontend: login, cadastros, seletores/modais, editor de locação, parcelas e recebimentos.
   - Catálogo/documentos: extração e normalização do PDF, importação, layouts de orçamento, OS e fatura.
3. Integração central: conectar as frentes e testar casos de negócio, permissões, impressão, recuperação de senha e restauração.
4. Implantação: configurar Supabase/Cloudflare nas contas do administrador, publicar e verificar o fluxo completo no endereço real.
5. Entrega: link, credenciais fornecidas por meio seguro, instruções curtas para a gestora e rotina operacional para o administrador.

A aprovação deste PRD autoriza a execução multitask, mas não substitui autenticação dos provedores ou aprovações exigidas pelas ferramentas. Não solicitar contratação de plano pago sem autorização específica.

## Informações necessárias na implantação

Não são decisões de produto pendentes; podem ser coletadas durante a preparação do ambiente:

- Acesso autorizado às contas/projetos de Supabase e Cloudflare do administrador.
- E-mail real da gestora para criar a conta e testar recuperação de senha; não registrar senha no repositório.
- Último número de fatura efetivamente utilizado, para configurar a sequência inicial.
- Conferência dos dados da empresa do Word e preenchimento dos dados bancários/PIX que estiverem faltando.
- Revisão da sugestão de condições comerciais pela gestora.

## Confirmação final

O usuário aprovou o PRD consolidado e autorizou a execução multitask, a inicialização do Git, a configuração da origin `git@github.com:matteusmanoel/patyeventos.git` e a publicação no Cloudflare Pages. O último número utilizado foi confirmado como `00006`; a próxima fatura real será `00007`.
