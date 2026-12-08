# Documentação do Charmell ERP

Índice oficial da documentação funcional e técnica.

## Estrutura

docs/
- README.md
- arquitetura/arquitetura.md
- banco-de-dados/modelo-de-dados.md
- banco-de-dados/reconciliacao-de-migracoes.md
- banco-de-dados/recuperacao-do-historico-de-migracoes.md
- desenvolvimento/etapa-fundacao.md
- desenvolvimento/plano-de-correcao.md
- desenvolvimento/plano-de-desenvolvimento.md
- desenvolvimento/status-tecnico.md
- operacao/fluxo-operacional.md
- configuracoes/usuarios-e-permissoes.md

## Documentos

- [Visão geral, instalação e comandos](../README.md)
- [Arquitetura](arquitetura/arquitetura.md)
- [Modelo de dados](banco-de-dados/modelo-de-dados.md)
- [Reconciliação de migrações](banco-de-dados/reconciliacao-de-migracoes.md)
- [Recuperação do histórico de migrações](banco-de-dados/recuperacao-do-historico-de-migracoes.md)
- [Etapa de fundação](desenvolvimento/etapa-fundacao.md)
- [Plano de desenvolvimento](desenvolvimento/plano-de-desenvolvimento.md)
- [Status técnico](desenvolvimento/status-tecnico.md)
- [Plano de correção](desenvolvimento/plano-de-correcao.md)
- [Fluxo operacional](operacao/fluxo-operacional.md)
- [Configurações — usuários e permissões](configuracoes/usuarios-e-permissoes.md)

## Padrão editorial

- Português do Brasil sempre que possível.
- Nomes de pastas e arquivos em minúsculas, sem acentos, sem espaços e com hífen.
- Títulos podem usar acentuação normal.
- Datas no formato DD/MM/AAAA; identificadores técnicos permanecem inalterados.
- Diferenciar implementação identificada, teste executado e fluxo homologado.
- Atualizar este índice ao criar, mover ou remover documentos.

## Convenções

A documentação fica em docs/. As migrações Supabase ficam em supabase/migrations/. A pasta database/migrations/ permanece preservada até a reconciliação; não é uma segunda fonte autorizada para novas migrações.
