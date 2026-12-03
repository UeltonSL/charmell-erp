# Plano de desenvolvimento

## Etapa 1 — Fundação
- [x] Criar repositório e documentação inicial.
- [ ] Definir stack do front-end.
- [ ] Criar projeto Supabase de desenvolvimento.
- [ ] Preparar migrações iniciais e ambiente local.
- [ ] Implementar autenticação e perfil administrador.

## Etapa 2 — Cadastros e custos
- [ ] Unidades, categorias, produtos, fornecedores e parceiros.
- [ ] Ingredientes e produtos acabados.
- [ ] Fichas técnicas versionadas e custo médio ponderado.

## Etapa 3 — Estoque e produção
- [ ] Lotes, validade, movimentações e inventário.
- [ ] Produção com consumo FEFO e rendimento real.
- [ ] Alertas de estoque mínimo e vencimento.

## Etapa 4 — Comercial
- [ ] Vendas, pagamentos e caixa.
- [ ] Consignação, devoluções e acertos semanais.

## Etapa 5 — Financeiro e relatórios
- [ ] Contas a pagar e receber.
- [ ] Fluxo de caixa e conciliação.
- [ ] Indicadores, relatórios e exportações.

## Etapa 6 — Qualidade e publicação
- [ ] Testes automatizados e testes de permissões RLS.
- [ ] Backup e restauração testados.
- [ ] Revisão de segurança e desempenho.
- [ ] Publicação em ambiente controlado.

## Critério de conclusão

Cada fluxo deve ser testado ponta a ponta, com dados persistidos, validações, trilha de auditoria e tratamento de falhas. Telas demonstrativas sem integração real não contam como funcionalidade concluída.
