# Banco de dados

- migrations/: alterações SQL versionadas e ordenadas.
- functions/: funções transacionais/RPC.
- policies/: políticas RLS e testes associados.
- seeds/: dados iniciais não sensíveis para desenvolvimento.

Toda mudança de esquema deve entrar por migração revisável. Não aplicar scripts diretamente em produção sem backup e validação.
