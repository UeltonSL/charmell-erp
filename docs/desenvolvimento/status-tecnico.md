# Status técnico — Charmell ERP

**Data da revisão:** 07/12/2026  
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

## Próxima ação

Concluir a reconciliação das migrações e validar a reconstrução do banco em ambiente isolado; depois executar testes ponta a ponta e revisar segurança.


## Configurações — atualização de 08/12/2026

- **Dados da empresa:** implementação integrada ao Supabase e homologada pelo usuário em 08/12/2026. A gravação exige retorno do registro atualizado; edição é restrita ao administrador.
- **Usuários e permissões:** primeira interface implementada para listar vínculos existentes e alterar função/estado de membros não administradores. A proteção do administrador é aplicada na interface.
- **Convites e remoções:** Edge Functions `invite-company-user` e `remove-company-user` publicadas no Supabase com verificação de JWT e checagem de vínculo Administrador ativo. A interface permite convidar e-mails novos, atribuir função e remover acessos. A remoção cancela convite/exclui a conta Auth quando não há outros vínculos; se houver outros vínculos, preserva a conta e remove somente a associação com a empresa.
- **Pendências da gestão de usuários:** validar recebimento do e-mail e primeiro login, leitura administrativa de nomes/e-mails, vinculação de contas Auth já existentes, matriz de permissões por módulo e proteção transacional do último administrador.
- A implementação da tela não equivale à homologação de todos os níveis de acesso. A aplicação e as políticas RLS ainda precisam ser verificadas por perfil antes de considerar a etapa concluída.
