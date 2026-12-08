# Status técnico — Charmell ERP

**Data da revisão:** 08/12/2026  
**Repositório:** UeltonSL/charmell-erp  
**Branch consultada:** main

## Escopo

Revisão documental e estática: leitura do README, plano de desenvolvimento, configuração, workflow de CI e arquivos centrais dos módulos. Não incluiu execução local, testes manuais completos nem inspeção integral do schema.

## Tecnologias identificadas

- React 19
- TypeScript 5.7
- Vite 6
- Tailwind CSS 4
- Supabase JavaScript Client
- Lucide React

## Integração contínua

O workflow consultado executa checkout, configura Node.js 22, instala dependências com npm install e executa npm run build (TypeScript e Vite).

Na consulta de 07/12/2026, a execução de CI nº 139 e o status Vercel do commit consultado estavam concluídos com sucesso. Isso comprova a validação daquele commit, não a homologação de todos os módulos nem o estado atual de deploy.

## Módulos identificados

| Área | Arquivo |
|---|---|
| Visão geral | src/modules/DashboardModule.tsx |
| Produtos e fornecedores | src/modules/CatalogModule.tsx |
| Fichas técnicas | src/modules/RecipesModule.tsx |
| Produção | src/modules/ProductionModule.tsx |
| Compras | src/modules/PurchasesModule.tsx |
| Estoque | src/modules/StockModule.tsx |
| Vendas e caixa | src/modules/SalesModule.tsx |
| Consignação | src/modules/ConsignmentModule.tsx |
| Financeiro | src/modules/FinanceModule.tsx |
| Relatórios | src/modules/ReportsModule.tsx |

Cliente Supabase: src/lib/supabase.ts.

## Pontos a investigar

1. Banco: inventariar tabelas, constraints, índices, triggers, RPCs e migrações.
2. Segurança: confirmar RLS, autenticação e autorização por perfil.
3. Consistência: testar operações que afetam estoque, vendas, consignação e financeiro.
4. Auditoria: confirmar histórico de cancelamentos, devoluções e ajustes.
5. Qualidade: criar testes automatizados além de TypeScript/build.
6. Operação: demonstrar backup e restauração.

## Conclusão

O Charmell ERP possui base de front-end integrada ao cliente Supabase e código identificado para os principais módulos. A compilação do commit consultado passou. Esta revisão não oferece evidência suficiente para declarar o sistema pronto para produção.

## Configurações — atualização de 08/12/2026

- **Dados da empresa:** implementação integrada ao Supabase e homologada pelo usuário em 08/12/2026. A gravação exige retorno do registro atualizado; edição é restrita ao administrador.
- **Usuários e permissões:** interface para listar vínculos, alterar função/estado de membros não administradores e convidar novos usuários por e-mail.
- **Convites e remoções:** Edge Functions `invite-company-user` e `remove-company-user` publicadas no Supabase com verificação de JWT e checagem de vínculo Administrador ativo. A remoção cancela convite/exclui a conta Auth quando não há outros vínculos; se houver outros vínculos, preserva a conta e remove somente a associação com a empresa.
- **Homologação:** o usuário testou e aprovou a etapa de Usuários e permissões em 08/12/2026.
- **Pendências técnicas:** leitura administrativa de nomes/e-mails, vinculação de contas Auth já existentes, matriz de permissões por módulo e proteção transacional do último administrador.
- **Preferências do sistema:** tabela `company_settings` criada pela migração `20261208030930_company_system_preferences`. RLS está habilitado; SELECT restrito a membros ativos da empresa e INSERT/UPDATE a Administradores. SELECT/INSERT/UPDATE foram concedidos explicitamente a `authenticated` para acesso via Data API.
- **Tela de preferências:** `src/modules/SystemPreferencesSettings.tsx`, integrada em Configurações. Inclui fuso horário, formato de data, formato numérico, idioma/moeda fixos em pt-BR/BRL, prazo de alerta de validade, alerta de estoque mínimo e temas claro/escuro.
- **Integrações:** tema carregado no login; cabeçalho respeita fuso/formato de data; indicador do menu Estoque respeita prazo de validade e opção de estoque mínimo.
- **Status da etapa 3:** **testada e aprovada pelo usuário em 08/12/2026.** Permanecem como melhorias futuras a aplicação transversal dos formatos numéricos e de data nos demais módulos e a internacionalização completa.


## Diagnóstico de reconciliação do banco — 08/12/2026

- Projeto Supabase `charmell-erp`: `ACTIVE_HEALTHY`, PostgreSQL 17.12.
- Banco registra 39 migrations aplicadas.
- GitHub contém 33 arquivos SQL em duas pastas: 16 em `database/migrations` e 17 em `supabase/migrations`. A primeira auditoria considerou somente `supabase/migrations`; a conclusão de 22 arquivos ausentes foi corrigida.
- 27 arquivos têm versão que coincide diretamente com o histórico aplicado.
- Cinco arquivos de produção têm nomes semânticos correspondentes, mas timestamps diferentes dos cinco registros aplicados. A associação precisa ser validada antes de qualquer renomeação.
- Sete migrations aplicadas não possuem arquivo correspondente nas duas pastas: `consignment_management_core`, `consignment_integrity_and_reset`, `fix_partner_locations_in_company_reset`, `create_sales_and_cash_register_module`, `grant_authenticated_sales_rpc_execution`, `grant_sales_tables_read_access` e `use_supported_return_movement_for_sale_cancellation`.
- O arquivo `database/migrations/20261204164500_optional_recipe_components.sql` não consta no histórico aplicado. A coluna `recipe_items.component_name` existe, mas a função atual `private.save_recipe_version` grava `Geral` e foi substituída por migration posterior. Não executar o arquivo como migration pendente.
- As migrations estão divididas entre `database/migrations` e `supabase/migrations`; não há `supabase/config.toml` na pasta Supabase. A fonte de verdade e a descoberta pelo CLI precisam ser padronizadas.
- Schema `public`: 33 tabelas, todas com RLS habilitado, e 70 policies.
- A auditoria ampla identificou 31 funções `SECURITY DEFINER` em `private` e nenhuma em `public`; 14 funções internas do tipo trigger mantêm `EXECUTE` de `PUBLIC`, privilégio desnecessário que será revisto.
- Advisor de segurança: proteção contra senhas vazadas desabilitada.
- Advisor de performance: 25 FKs sem índice de cobertura e 5 índices sem uso observado. Nenhum índice foi removido ou criado.
- Nenhum reset, drop, repair ou alteração de schema foi executado.
- Próxima ação: recuperar ou reconstruir controladamente a definição das sete migrations sem arquivo e gerar uma linha de base verificável do schema atual, sem reaplicar migrations antigas no banco ativo.


## Auditoria de segurança preliminar — 08/12/2026

- RLS está habilitado nas 33 tabelas de `public`; há 70 policies.
- A view `stock_balances` usa `security_invoker=true`.
- Há 31 funções `SECURITY DEFINER` no schema `private`. Quatorze funções internas do tipo trigger ainda têm `EXECUTE` de `PUBLIC`; por serem trigger functions, não são invocáveis diretamente como RPC comum, mas o privilégio não é necessário.
- Os RPCs públicos `cancel_sale`, `open_cash_register`, `cash_register_manual_movement`, `close_cash_register` e `finalize_sale` têm `EXECUTE` herdado de `PUBLIC`, permitindo chamada pelo papel `anon`. São wrappers `SECURITY INVOKER` que chamam funções em `private`; `anon` não tem `USAGE` no schema privado, portanto não foi confirmada execução anônima bem-sucedida. Recomenda-se remover o privilégio público.
- Doze tabelas têm policies de INSERT/UPDATE baseadas apenas em `private.is_company_member(company_id)`. A função verifica vínculo ativo, não a função do membro. O papel Consulta (`viewer`) pode, portanto, tentar gravar diretamente pela API nessas tabelas, apesar de a interface poder restringir os controles.
- O Advisor de segurança aponta `auth_leaked_password_protection` desabilitado.
- Nenhuma policy, grant ou configuração de autenticação foi modificada.
- Prioridade de correção: aplicar autorização por papel no RLS, revogar EXECUTE desnecessário e habilitar proteção contra senhas vazadas.


## Auditoria de rastreabilidade preliminar — 08/12/2026

- Foram identificados 27 triggers em `public`; são majoritariamente controles operacionais e sincronizações entre módulos, não um histórico genérico de alterações.
- `company_reset_history` é a tabela de auditoria específica encontrada e possui 1 registro na consulta.
- Operações têm rastreabilidade parcial: vendas registram cancelamento, compras registram recebimento, produção registra criação/conclusão, estoque e caixa registram autor da movimentação, e consignação registra criação de remessas/acertos.
- Cadastros como produtos, fornecedores e parceiros registram criação/atualização temporal, mas não identificam quem realizou a última edição nem guardam valores anteriores.
- Não foi identificada uma trilha genérica de auditoria para mudanças de cadastros, preferências e alterações de permissões.
- A auditoria completa deverá definir uma trilha com usuário, data/hora, ação, entidade, identificador, valores anterior/novo e justificativa, sem registrar dados secretos.
- Backup automático e retenção ainda não foram verificados. A integração disponível não expõe a lista de backups nem o plano do projeto; confirmar no Dashboard em Database > Backups.
