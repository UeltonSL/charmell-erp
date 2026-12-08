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


## Diagnóstico inicial de reconciliação do banco — 08/12/2026

- Projeto Supabase `charmell-erp`: estado `ACTIVE_HEALTHY`, PostgreSQL 17.12.
- Banco registra 39 migrations aplicadas; diretório `supabase/migrations` da branch `main` contém 17 arquivos. A diferença de 22 arquivos está em investigação e impede considerar o repositório uma fonte completa para reconstrução do banco neste momento.
- Schema `public`: 33 tabelas, todas com RLS habilitado, e 70 policies.
- Consulta inicial não encontrou funções `SECURITY DEFINER` no schema `public`.
- Advisor de segurança reporta proteção contra senhas vazadas desabilitada.
- Advisor de performance reporta 25 FKs sem índice de cobertura e 5 índices sem uso observado. Nenhuma remoção ou criação de índice foi feita nesta fase.
- Nenhuma alteração de schema, reset ou reparo do histórico de migrations foi executado.
- Próxima ação: identificar as 22 migrations não presentes no diretório versionado, recuperar os arquivos originais quando possível e comparar a estrutura real com as definições antes de qualquer mudança.
