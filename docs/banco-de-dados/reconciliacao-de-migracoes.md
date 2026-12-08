# Reconciliação de migrações — Charmell ERP

**Data da auditoria:** 07/12/2026  
**Repositório:** UeltonSL/charmell-erp  
**Branch:** main  
**Projeto Supabase:** dawilmyxteegtwvbqsti

## Escopo

Auditoria somente de leitura. Foram consultados o histórico de migrações do Supabase, arquivos SQL versionados e objetos relevantes do schema. Nenhuma migração foi aplicada, removida ou reparada; nenhuma tabela ou dado foi alterado.

## Inventário

| Origem | Quantidade |
|---|---:|
| database/migrations | 16 arquivos |
| supabase/migrations | 15 arquivos |
| Total de arquivos SQL | 31 |
| Migrações registradas como aplicadas | 37 |
| Versões com correspondência exata | 25 |
| Versões aplicadas sem arquivo com o mesmo identificador | 12 |
| Arquivos sem registro de aplicação com a mesma versão | 6 |

Não foi encontrado supabase/config.toml na raiz durante a auditoria.

## Migrações aplicadas sem arquivo com a mesma versão

| Versão | Nome registrado |
|---|---|
| 20261204045141 | production_orders_and_fefo_consumption |
| 20261204045222 | update_finished_cost_after_production |
| 20261204045242 | allow_same_source_and_output_location |
| 20261204045411 | production_foreign_key_indexes |
| 20261204045432 | serialize_finished_cost_average_updates |
| 20261204051512 | consignment_management_core |
| 20261204051549 | consignment_integrity_and_reset |
| 20261204051906 | fix_partner_locations_in_company_reset |
| 20261204115553 | create_sales_and_cash_register_module |
| 20261204115807 | grant_authenticated_sales_rpc_execution |
| 20261204115839 | grant_sales_tables_read_access |
| 20261204115901 | use_supported_return_movement_for_sale_cancellation |

Quatro versões têm arquivos do mesmo recurso, mas timestamp diferente:
- 20261204045141 ↔ 20261204053000_production_orders_and_fefo_consumption.sql
- 20261204045222 ↔ 20261204053100_update_finished_cost_after_production.sql
- 20261204045411 ↔ 20261204053400_production_foreign_key_indexes.sql
- 20261204045432 ↔ 20261204053500_serialize_finished_cost_average_updates.sql

As outras oito versões não têm arquivo equivalente identificado. Não inventar o SQL histórico.

## Arquivos versionados sem aplicação registrada

- 20261204053000_production_orders_and_fefo_consumption.sql
- 20261204053100_update_finished_cost_after_production.sql
- 20261204053200_production_workflow_rpcs.sql
- 20261204053400_production_foreign_key_indexes.sql
- 20261204053500_serialize_finished_cost_average_updates.sql
- 20261204164500_optional_recipe_components.sql

Os cinco arquivos de Produção aparentam descrever estruturas/funções já existentes sob versões aplicadas diferentes; não reaplicar cegamente. O arquivo de componentes opcionais não está aplicado e o suporte a etapas das fichas técnicas não está completo de ponta a ponta.

## Riscos

1. Um ambiente novo não consegue reproduzir com confiança o histórico usando somente os arquivos atuais.
2. Aplicar os seis arquivos sem classificação pode duplicar objetos ou substituir funções por versões antigas.
3. Ajustar apenas o histórico sem recuperar SQL pode mascarar diferenças de schema ou alterações de dados.
4. A configuração Supabase CLI precisa ser restaurada/validada.

## Plano de correção

1. Recuperar as oito migrações sem arquivo correspondente a partir de fonte confiável.
2. Classificar os seis arquivos sem aplicação como equivalentes já presentes, obsoletos ou correções necessárias.
3. Definir supabase/migrations/ como fonte canônica após a classificação.
4. Preservar database/migrations/ até concluir a reconciliação.
5. Restaurar/validar a configuração Supabase CLI.
6. Validar a reconstrução em banco isolado, comparando tabelas, colunas, constraints, índices, funções, gatilhos, views e políticas RLS.
7. Só então planejar a limpeza dos dados de desenvolvimento.

## Decisão

Não executar db reset, migration repair, exclusão de schemas ou reaplicação de arquivos antes da sequência canônica estar pronta e validada.
