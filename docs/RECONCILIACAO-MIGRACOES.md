# Reconciliação de migrações — Charmell ERP

**Data da auditoria:** 07/12/2026  
**Repositório:** `UeltonSL/charmell-erp`  
**Branch:** `main`  
**Projeto Supabase:** `dawilmyxteegtwvbqsti`

## Escopo e segurança

Auditoria somente de leitura. Foram consultados o histórico de migrações do Supabase, os arquivos SQL versionados no GitHub e objetos relevantes do schema atual. Nenhuma migração foi aplicada, removida ou reparada; nenhuma tabela ou dado foi alterado.

## Inventário

| Origem | Quantidade |
|---|---:|
| `database/migrations` | 16 arquivos |
| `supabase/migrations` | 15 arquivos |
| Total de arquivos SQL de migração | 31 |
| Migrações registradas como aplicadas no Supabase | 37 |
| Versões com correspondência exata entre arquivo e histórico | 25 |
| Versões aplicadas sem arquivo com o mesmo identificador | 12 |
| Arquivos sem registro de aplicação com a mesma versão | 6 |

Também não foi encontrado `supabase/config.toml` na raiz do repositório. A configuração do projeto Supabase CLI precisa ser restaurada/validada antes de depender de comandos locais de migração.

## Migrações aplicadas sem arquivo com a mesma versão

As 12 versões abaixo constam no histórico do banco, mas não há arquivo com o mesmo identificador nas duas pastas versionadas:

| Versão aplicada | Nome registrado |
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

Quatro dessas versões têm um arquivo com o mesmo nome funcional, mas com outro identificador de data/hora:

- 20261204045141 ↔ arquivo 20261204053000 — production_orders_and_fefo_consumption
- 20261204045222 ↔ arquivo 20261204053100 — update_finished_cost_after_production
- 20261204045411 ↔ arquivo 20261204053400 — production_foreign_key_indexes
- 20261204045432 ↔ arquivo 20261204053500 — serialize_finished_cost_average_updates

Isso é divergência de histórico, não autorização para reaplicar os arquivos.

As outras oito versões aplicadas não têm arquivo equivalente identificado nas pastas atuais. O SQL original precisa ser recuperado de uma fonte confiável ou reconstruído com ressalvas; não se deve inventar o conteúdo de migrações históricas.

## Arquivos versionados sem aplicação registrada

| Arquivo | Evidência/avaliação inicial |
|---|---|
| 20261204053000_production_orders_and_fefo_consumption.sql | Tabelas de produção e fluxo correspondente existem no banco. |
| 20261204053100_update_finished_cost_after_production.sql | Gatilho e função de atualização de custo existem; a função atual contém serialização por bloqueio da linha do produto. |
| 20261204053200_production_workflow_rpcs.sql | RPCs públicas e funções privadas de produção existem no banco. |
| 20261204053400_production_foreign_key_indexes.sql | Índices correspondentes existem no banco. |
| 20261204053500_serialize_finished_cost_average_updates.sql | A função atual já contém `FOR UPDATE`; não reaplicar sem reconciliar o histórico. |
| 20261204164500_optional_recipe_components.sql | A coluna `component_name` existe, mas o suporte a etapas não está completo no fluxo atual. |

### Ponto específico: etapas das fichas técnicas

A função instalada `private.save_recipe_version` grava `component_name` como `Geral`. O formulário atual em `src/modules/RecipesModule.tsx` não envia `component_name` no payload. Portanto, a existência da coluna não comprova que o cadastro de etapas esteja implementado de ponta a ponta.

A correção desse recurso deve ser tratada como uma alteração funcional própria, com atualização coordenada do formulário, RPC e migração.

## Riscos

1. Um ambiente novo não consegue reproduzir com confiança o histórico atual usando somente os 31 arquivos versionados.
2. Executar os seis arquivos sem classificação pode duplicar estruturas ou substituir funções por versões antigas.
3. Reconciliar apenas os nomes no histórico sem recuperar o conteúdo SQL pode mascarar diferenças de schema ou de dados.
4. A ausência de `supabase/config.toml` impede considerar a estrutura local de migrações pronta para uso confiável com a CLI.

## Plano de correção seguro

1. **Congelar alterações de schema em produção** enquanto o inventário estiver aberto.
2. **Definir uma única fonte canônica**, preferencialmente `supabase/migrations`, sem apagar ou mover arquivos até a classificação terminar.
3. **Recuperar as 12 migrações aplicadas sem arquivo correspondente**, priorizando histórico Git, cópias de segurança e registros confiáveis. Não reconstruir às cegas migrações que possam ter feito backfill ou outras alterações de dados.
4. **Classificar os seis arquivos não aplicados** como equivalentes já presentes, obsoletos ou correções ainda necessárias. Não executar nenhum deles em produção neste estágio.
5. **Restaurar a configuração Supabase CLI** e preparar uma validação isolada, com custo e impacto avaliados antes de criar qualquer branch/ambiente adicional.
6. **Validar a reconstrução em ambiente descartável**, comparando tabelas, colunas, constraints, índices, funções, gatilhos, views e políticas RLS.
7. **Somente após aprovação da comparação**, documentar o procedimento de backup, recuperação e futuras migrações.

## Decisão desta etapa

**Não aplicar migrações, não usar repair no histórico e não executar reset em produção.** A prioridade é recuperar a rastreabilidade e provar que o schema pode ser reproduzido sem perda de dados.
