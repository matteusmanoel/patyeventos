# Preparação local do catálogo

`catalog.json` contém 431 itens, separados em 9 categorias. `catalog-source.json` preserva as 437 linhas extraídas. `catalog-review.json` mantém alertas e 6 registros excluídos (financeiros ou negativos). `catalog-manifest.json` registra contagens e SHA-256 do PDF original.

Regenerar na raiz com `python3 scripts/catalog_extract.py` em um ambiente com `pdfplumber`. A extração é totalmente local. No runtime bundled do Codex, o Python encontra-se em `~/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/bin/python3`.

As coordenadas das três colunas do PDF são explícitas no script. Linhas de continuação da coluna Unid são anexadas ao registro anterior. O script não interpreta números da coluna Unid como estoque: toda quantidade física começa nula. A unidade padrão é uma sugestão revisável; casos ambíguos recebem alertas. Dimensões não são convertidas automaticamente (por exemplo, `1.80cm` pode ser erro da fonte).

A normalização corrige espaços, capitalização e um pequeno dicionário de erros evidentes, preservando cores, materiais e tamanhos. Nomes iguais não são fundidos. Categoria e tipo são sugestões por palavras-chave; podem ser ajustados pela gestora. Serviços com preços simbólicos são sinalizados.

Importar por `source_id` de forma idempotente, mapeando `category` para a FK `category_id`. O nome de fonte e o SHA-256 permitem conferir a versão. Não reimportar preços sobre registros já revisados sem decisão administrativa.

`company-initial.json` transcreve apenas os dados empresariais do Word/PDF. Banco/PIX permanecem vazios. Não determina o próximo número de fatura: o administrador deve confirmar a última emissão real antes de configurar o contador.
