# Plano de desenvolvimento — Charmell ERP

**Última atualização:** 07/12/2026  
**Branch de referência:** `main`

Este plano separa o que já foi identificado no código do que ainda precisa ser validado. Um arquivo de módulo ou uma compilação bem-sucedida não comprovam, isoladamente, que o fluxo está pronto para uso operacional.

## Legenda

- [x] Evidência identificada no repositório ou verificação técnica consultada.
- [ ] Pendente de implementação, inspeção ou validação.
- **Validar:** há implementação identificada, mas falta teste funcional/documentação suficiente para declarar homologado.

## Etapa 1 — Fundação e engenharia

- [x] Repositório GitHub criado e branch principal `main` identificada.
- [x] Aplicação React + TypeScript + Vite identificada no `package.json`.
- [x] Cliente Supabase identificado em `src/lib/supabase.ts`.
- [x] Workflow GitHub Actions para instalação e build identificado.
- [x] Verificação de build do GitHub Actions e status Vercel concluídos com sucesso no commit revisado em 07/12/2026.
- [ ] Documentar variáveis de ambiente e procedimento de instalação local.
- [ ] Confirmar configuração dos ambientes de desenvolvimento, homologação e produção.
- [ ] Auditar autenticação, perfis e permissões.
- [ ] Confirmar política de backup e testar restauração.

## Etapa 2 — Cadastros, produtos e custos

- [x] Código do módulo de produtos e fornecedores identificado em `src/modules/CatalogModule.tsx`.
- [x] Código de fichas técnicas/receitas identificado em `src/modules/RecipesModule.tsx`.
- [ ] Validar cadastro, edição, inativação e integridade dos relacionamentos.
- [ ] Validar ingredientes, embalagens, unidades de medida e conversões.
- [ ] Validar versionamento de fichas técnicas e custo médio.
- [ ] Testar alterações de custo sem modificar indevidamente vendas e produções históricas.

## Etapa 3 — Compras, estoque e produção

- [x] Código do módulo de compras identificado.
- [x] Código do módulo de estoque identificado em `src/modules/StockModule.tsx`.
- [x] Código do módulo de produção identificado em `src/modules/ProductionModule.tsx`.
- [x] Foram identificadas alterações recentes relacionadas a conversão de embalagens e precisão dos custos.
- [ ] Validar recebimento de compra e geração correta das movimentações de estoque.
- [ ] Validar lotes, validade e priorização FEFO.
- [ ] Validar consumo de insumos, rendimento e entrada de produtos acabados na produção.
- [ ] Validar perdas, ajustes, inventário e trilha de auditoria.
- [ ] Conferir se todos os itens e locais de estoque previstos nas regras do negócio estão disponíveis.

## Etapa 4 — Vendas, caixa e consignação

- [x] Código de vendas e caixa identificado em `src/modules/SalesModule.tsx`.
- [x] Código de consignação identificado em `src/modules/ConsignmentModule.tsx`.
- [ ] Testar venda ponta a ponta, incluindo descontos, pagamentos parciais e múltiplas formas de pagamento, quando habilitadas.
- [ ] Validar abertura, movimentações, fechamento e divergências de caixa.
- [ ] Validar cancelamentos, devoluções e estornos sem perda do histórico.
- [ ] Validar entrega em consignação como transferência, sem reconhecer faturamento prematuro.
- [ ] Validar apuração de unidades vendidas, devolvidas, recolhidas e remuneração do parceiro.
- [ ] Validar acerto semanal e reflexos no financeiro.

## Etapa 5 — Financeiro e relatórios

- [x] Código do módulo financeiro identificado em `src/modules/FinanceModule.tsx`.
- [x] Código do módulo de relatórios identificado em `src/modules/ReportsModule.tsx`.
- [ ] Conciliar vendas, recebimentos, despesas, pagamentos e caixa.
- [ ] Validar contas a pagar/receber e seus estados.
- [ ] Conferir cálculo de receita, custo, margem e lucro, evitando dupla contagem.
- [ ] Validar filtros por período e exportações.
- [ ] Comparar relatórios com lançamentos de origem e extratos operacionais.

## Etapa 6 — Auditoria, qualidade e publicação

- [x] Build de CI observado com sucesso no commit consultado.
- [ ] Criar ou revisar testes unitários e de integração.
- [ ] Criar cenários automatizados ponta a ponta para os fluxos críticos.
- [ ] Auditar tabelas, relacionamentos, índices, constraints, triggers e funções SQL.
- [ ] Auditar RLS em todas as tabelas expostas ao cliente.
- [ ] Revisar segredos, variáveis de ambiente e permissões.
- [ ] Testar concorrência e operações repetidas para evitar duplicidade.
- [ ] Testar backup, restauração e plano de recuperação.
- [ ] Executar homologação com dados controlados.
- [ ] Autorizar produção somente após aprovação dos critérios abaixo.

## Critérios mínimos para considerar um fluxo homologado

1. Dados persistem corretamente no banco.
2. Regras e validações funcionam nos casos normais e nos casos de erro.
3. Operações relacionadas são atômicas ou possuem compensação auditável.
4. Permissões impedem acesso e alteração não autorizados.
5. Histórico permite rastrear autor, data, motivo e origem da operação, quando aplicável.
6. Testes demonstram o resultado esperado, inclusive após recarregar a aplicação.

## Ordem recomendada da próxima auditoria

1. Banco de dados: tabelas, relacionamentos, funções, triggers e RLS.
2. Fluxo de estoque: compra → recebimento → produção → venda/consignação → devolução.
3. Fluxo financeiro: venda/consignação → recebimento → comissão → conciliação.
4. Testes de permissões, auditoria e recuperação.
5. Atualizar este documento com resultados comprovados e links para evidências.

## Estado geral

O repositório contém código para os principais módulos operacionais e possui uma verificação automatizada de build. A homologação funcional, a auditoria completa de segurança e a preparação para produção permanecem pendentes.
