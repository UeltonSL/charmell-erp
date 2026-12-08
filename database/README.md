# Diretório legado de banco de dados

Esta pasta contém arquivos históricos de migração mantidos temporariamente durante a reconciliação do schema Supabase.

## Fonte de migrações

A pasta definida como destino canônico é supabase/migrations/. Entretanto, a consolidação ainda está pendente. Até a conclusão da reconciliação:

- Não adicionar novas migrações em database/migrations/.
- Não apagar, mover ou reaplicar os arquivos existentes desta pasta.
- Não presumir que o conteúdo desta pasta, isoladamente, reproduz o banco atual.
- Consultar docs/banco-de-dados/reconciliacao-de-migracoes.md antes de qualquer operação de schema.

A pasta database/migrations/ só deverá ser removida ou arquivada depois que a sequência canônica for validada em um banco novo/isolado.
