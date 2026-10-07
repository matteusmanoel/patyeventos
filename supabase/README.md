# Banco Paty Eventos

Migration inicial em `migrations/`, criada pelo CLI. Aplicar somente ao projeto confirmado `cnxtlbkcbzpsshggyfbt`. Autenticação não basta: usuário precisa constar em `authorized_operators`; sem cadastro público.

- Tabelas do catálogo/clientes/configurações: SELECT/INSERT/UPDATE com RLS explícita; sem DELETE.
- Locação e finanças: SELECT com RLS; gravação apenas pelas RPC públicas invoker, com implementação definer no schema não exposto `private`, autorização em cada operação e search_path vazio.
- `get_rental(p_id)` / `save_rental(p_payload)`: retorno com `rental_lines` e `installments` vigentes. O frontend precisa preservar IDs de parcelas existentes e enviar versão corrente ao salvar.
- `installments.active=false` representa parcela histórica retirada do plano, ainda referenciada por fatura cancelada. Não entra em somas nem novas emissões.
- Pagamentos formam ledger assinado: soma de `payment_entries.amount` menos `refunds.amount` é recebido líquido. Não atualizar/excluir os registros.
- `record_payment` e `record_refund` aceitam `p_request_id` UUID opcional; a interface deve sempre enviá-lo e preservar o identificador no retry.
- Emissão usa contador bloqueado, uma fatura válida por parcela e UUID de solicitação; retorno repetido não gera número novo.
- Contador começa NULL: configurar número real confirmado. `configure_invoice_counter` só permite configuração inicial; depois somente manutenção administrativa documentada.
- Substituição preserva fatura original e move o recebido líquido, em uma transação. Diferença de valor ajusta última parcela não emitida, ou cria complemento quando valor diminui e todas haviam sido emitidas. Aumento sem margem no plano é recusado.
- Cancelamento de locação exige que cobrança mantida esteja quitada e coincida com recebimentos líquidos. Para multa manual, ajustar a locação para representar a multa, regularizar demais cobranças e depois cancelar.

## Verificação

`node --env-file=.env.local tests/backend/run.mjs` executa testes de invariantes com rollback (requer `pg`). Nunca imprime URL de conexão. Inclui RLS, idempotência, numeração, snapshots, excesso de recebimento, correção, reembolso, substituição e backup.

## Backup e recuperação

A RPC `export_backup()` produz JSON completo do conteúdo comercial, incluindo contador e histórico, sob bloqueios SHARE para consistência. Guardar arquivo privado semanalmente e antes de mudanças. Não versionar backups reais nem credenciais.

`node --env-file=.env.local scripts/restore-backup.mjs caminho/backup.json` restaura apenas em banco vazio com a mesma migration aplicada. O script recusa dados existentes, ignora colunas geradas, preserva relações e confere contagens. Somente defaults de configuração/contador são substituídos. Identificadores de autoria são mantidos mesmo se a autenticação for recriada. Contas Auth, operadores autorizados, configuração de e-mail e hospedagem devem ser reprovisionados separadamente; não estão no backup comercial.

Para endpoints com CA própria, definir `DATABASE_CA_CERT` como caminho de arquivo PEM oficial baixado no painel Supabase. Os scripts mantêm verificação TLS habilitada; não usar `NODE_TLS_REJECT_UNAUTHORIZED=0`.

Validação local: `node tests/backend/local.mjs` usa PGlite com roles/Auth mínimos e aplica todas as migrations. Verifica invariantes, exportação/restauração exata, recusa banco não vazio e replanejamento repetido com histórico. Não simula concorrência entre sessões; serialização real é implementada por locks de locação/contador e unicidade parcial de fatura vigente.
