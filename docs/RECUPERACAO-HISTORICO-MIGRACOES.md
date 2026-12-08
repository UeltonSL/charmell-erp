# Recuperação do histórico de migrações

Data da análise: 2026-12-08  
Repositório: `UeltonSL/charmell-erp`  
Branch analisada: `main`

## Objetivo

Recuperar a origem das migrações aplicadas ao Supabase, usando o histórico do GitHub como fonte verificável, sem alterar o banco de produção nem declarar como recuperado SQL que não esteja preservado em fonte confiável.

## Resultado da busca no histórico do Git

A análise do histórico de commits confirmou que parte das migrações de Produção foi criada em commits antigos e depois passou por renomeação ou reorganização. Foram localizados commits de origem para:

| Recurso | Evidência recuperada no Git |
|---|---|
| Tabelas de ordens e itens de produção | Commit `d74c8d90641d2bf28c6342ce4329daf51d2f3b9a` |
| Atualização do custo médio após produção | Commit `605ae90c7fd9aa9e63896a8889ee50be50e59572` |
| RPCs do fluxo de produção | Commit `f8e344d17aed11625ba061646c5df35b22dc814a` |
| Índices de chaves estrangeiras da produção | Commit `d8bccd8cab739bfabc46e8ede3612e48c57f2a4a` |
| Serialização das atualizações de custo médio | Commit `1190a0ccb82da29b1a198aae85b76238f042d26c` |
| Etapas opcionais nas fichas técnicas | Commit `df6408ee2e29bc9b51f9063ced961937e4b2786b` |

Os arquivos atualmente presentes em `database/migrations` incluem versões posteriores de quatro desses recursos. Isso ajuda a explicar parte da diferença entre os identificadores registrados no Supabase e os nomes/timestamps dos arquivos atuais.

## O que ainda não foi recuperado

Não foi localizada no histórico atual do repositório uma fonte SQL confiável para os seguintes oito identificadores que constam no histórico do Supabase:

- `20261204045242` — `allow_same_source_and_output_location`
- `20261204051512` — `consignment_management_core`
- `20261204051549` — `consignment_integrity_and_reset`
- `20261204051906` — `fix_partner_locations_in_company_reset`
- `20261204115553` — `create_sales_and_cash_register_module`
- `20261204115807` — `grant_authenticated_sales_rpc_execution`
- `20261204115839` — `grant_sales_tables_read_access`
- `20261204115901` — `use_supported_return_movement_for_sale_cancellation`

A existência dos objetos correspondentes no banco não é suficiente para reconstruir com segurança o SQL histórico, pois o esquema atual pode ter sido alterado por migrações posteriores ou por ajustes manuais.

## Decisão técnica

1. Não recriar os oito SQLs por inferência.
2. Não marcar arquivos como aplicados apenas porque objetos semelhantes existem no banco.
3. Não executar novamente arquivos de Produção que possam duplicar tabelas, funções, triggers, políticas ou índices.
4. Não editar a tabela de histórico de migrações do Supabase nesta fase.
5. Preservar as duas pastas existentes até que a reconciliação esteja concluída.
6. Usar uma única pasta canônica somente depois de classificar cada arquivo como: aplicado e correspondente; aplicado com nome/timestamp divergente; não aplicado; ou fonte histórica ausente.

## Próximas ações seguras

- Verificar se há backups/exportações SQL ou registros de execução que preservem os oito comandos ausentes.
- Comparar o SQL histórico recuperado com as definições atuais do banco, especialmente funções, triggers, grants e políticas.
- Preparar uma baseline documentada para ambientes novos, caso não seja possível recuperar integralmente o histórico original.
- Validar a baseline em ambiente isolado antes de qualquer uso operacional.
- Somente então consolidar a pasta de migrações e ajustar CI/CD.

## Estado desta etapa

- Histórico do GitHub consultado.
- Commits de origem de recursos de Produção e fichas técnicas identificados.
- Oito identificadores continuam sem fonte SQL histórica recuperada.
- Nenhum arquivo SQL foi reaplicado ou renomeado.
- Nenhuma alteração foi feita no banco de produção.
- Nenhum dado, função, tabela, política, trigger ou permissão foi alterado.
