# Atualização da reconciliação de migrações — 07/12/2026

## Escopo desta rodada

Foi feita uma nova leitura do histórico do Supabase e do histórico Git do repositório `UeltonSL/charmell-erp`. Nenhuma alteração foi feita no banco, nas migrações ou nos dados.

O projeto Supabase `charmell-erp` está ativo e saudável (PostgreSQL 17).

## Estado confirmado

- Supabase registra 37 migrações aplicadas.
- O repositório contém 16 arquivos em `database/migrations` e 15 em `supabase/migrations` (31 arquivos).
- 25 versões aplicadas têm arquivo com o mesmo identificador.
- 12 versões aplicadas não têm arquivo com o mesmo identificador no estado atual do repositório.
- Entre essas 12, quatro têm arquivo de mesmo recurso, mas com timestamp diferente:
  - `20261204045141` → `database/migrations/20261204053000_production_orders_and_fefo_consumption.sql`
  - `20261204045222` → `database/migrations/20261204053100_update_finished_cost_after_production.sql`
  - `20261204045411` → `database/migrations/20261204053400_production_foreign_key_indexes.sql`
  - `20261204045432` → `database/migrations/20261204053500_serialize_finished_cost_average_updates.sql`
- O histórico Git confirma commits de ajuste/renomeação de timestamps para algumas migrações, portanto nem toda divergência significa SQL perdido.
- As outras oito versões sem arquivo correspondente são:
  - `20261204045242_allow_same_source_and_output_location`
  - `20261204051512_consignment_management_core`
  - `20261204051549_consignment_integrity_and_reset`
  - `20261204051906_fix_partner_locations_in_company_reset`
  - `20261204115553_create_sales_and_cash_register_module`
  - `20261204115807_grant_authenticated_sales_rpc_execution`
  - `20261204115839_grant_sales_tables_read_access`
  - `20261204115901_use_supported_return_movement_for_sale_cancellation`

A busca no histórico de commits e na pesquisa de código do GitHub não localizou os oito arquivos originais.

## Arquivos existentes que não constam como aplicados

Seis arquivos do repositório não têm versão correspondente no histórico aplicado:
- `database/migrations/20261204053000_production_orders_and_fefo_consumption.sql`
- `database/migrations/20261204053100_update_finished_cost_after_production.sql`
- `database/migrations/20261204053200_production_workflow_rpcs.sql`
- `database/migrations/20261204053400_production_foreign_key_indexes.sql`
- `database/migrations/20261204053500_serialize_finished_cost_average_updates.sql`
- `database/migrations/20261204164500_optional_recipe_components.sql`

Os cinco arquivos de Produção descrevem objetos que já existem no banco. Portanto, não devem ser aplicados cegamente sobre o banco atual. O arquivo de componentes opcionais da ficha técnica não foi aplicado e a função instalada ainda grava `component_name = 'Geral'`; a funcionalidade de etapas ainda precisa ser implementada de ponta a ponta.

## Diretriz para reconstrução

O usuário confirmou que o projeto está em desenvolvimento/testes e que os dados poderão ser apagados ao final. Isso permite planejar uma reconstrução limpa do ambiente, mas não elimina a necessidade de preservar a definição correta do schema e das regras de negócio.

A estratégia segura passa a ser:
1. Tratar o banco atual como referência temporária do comportamento/schema já implementado.
2. Recuperar a definição SQL de objetos ausentes a partir do catálogo PostgreSQL (tabelas, constraints, índices, políticas, triggers e funções), quando possível.
3. Comparar essa extração com os arquivos versionados e identificar diferenças.
4. Montar uma sequência canônica única em `supabase/migrations`, sem duplicar objetos nem reaplicar SQL antigo sobre o banco atual.
5. Validar a sequência em um banco novo/isolado antes de qualquer reset do banco principal.
6. Somente depois de validar a reconstrução, limpar os dados de teste conforme combinado.

Não executar `db reset`, `migration repair`, exclusão de schemas ou reaplicação de arquivos até que a sequência canônica esteja pronta e validada.

## Estado desta rodada

**Somente leitura.** Nenhuma migração foi aplicada, nenhum dado foi apagado e nenhuma configuração foi alterada.
