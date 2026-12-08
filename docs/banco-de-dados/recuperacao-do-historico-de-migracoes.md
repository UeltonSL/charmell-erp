# Recuperação do histórico de migrações

**Data da análise:** 08/12/2026  
**Repositório:** UeltonSL/charmell-erp  
**Branch:** main

## Objetivo

Recuperar a origem das migrações aplicadas ao Supabase usando o histórico do GitHub como fonte verificável, sem alterar o banco nem declarar como recuperado SQL que não esteja preservado em fonte confiável.

## Commits de origem localizados

| Recurso | Commit |
|---|---|
| Tabelas de ordens e itens de produção | d74c8d90641d2bf28c6342ce4329daf51d2f3b9a |
| Atualização do custo médio após produção | 605ae90c7fd9aa9e63896a8889ee50be50e59572 |
| RPCs do fluxo de produção | f8e344d17aed11625ba061646c5df35b22dc814a |
| Índices de chaves estrangeiras da produção | d8bccd8cab739bfabc46e8ede3612e48c57f2a4a |
| Serialização das atualizações de custo médio | 1190a0ccb82da29b1a198aae85b76238f042d26c |
| Etapas opcionais nas fichas técnicas | df6408ee2e29bc9b51f9063ced961937e4b2786b |

## O que ainda não foi recuperado

Não foi localizada fonte SQL confiável para estes oito identificadores:
- 20261204045242 — allow_same_source_and_output_location
- 20261204051512 — consignment_management_core
- 20261204051549 — consignment_integrity_and_reset
- 20261204051906 — fix_partner_locations_in_company_reset
- 20261204115553 — create_sales_and_cash_register_module
- 20261204115807 — grant_authenticated_sales_rpc_execution
- 20261204115839 — grant_sales_tables_read_access
- 20261204115901 — use_supported_return_movement_for_sale_cancellation

A existência de objetos correspondentes no banco não comprova qual era o SQL histórico original.

## Decisão técnica

1. Não recriar SQL por inferência.
2. Não marcar arquivos como aplicados apenas porque objetos semelhantes existem.
3. Não reaplicar arquivos de Produção que possam duplicar objetos.
4. Não editar a tabela de histórico de migrações nesta fase.
5. Preparar uma baseline documentada se não for possível recuperar o histórico original.
6. Validar a baseline em ambiente isolado antes de utilizá-la.

## Próximas ações

- Verificar backups/exportações SQL e registros de execução.
- Comparar SQL recuperado com funções, gatilhos, permissões e políticas atuais.
- Preparar uma baseline reproduzível para ambientes novos.
- Testar a instalação limpa antes de qualquer limpeza do ambiente principal.

## Estado

Os commits de origem acima foram identificados no GitHub. Os oito identificadores continuam sem fonte SQL histórica recuperada. Nenhum SQL foi reaplicado ou renomeado e nenhuma alteração foi feita no banco nesta análise.
