# Banco de dados — modelo inicial

O banco será PostgreSQL no Supabase. O modelo deve ser refinado em migrações pequenas e revisáveis.

## Domínios principais

- **Organização e acesso:** companies, user_profiles, company_members.
- **Cadastros:** products, categories, measure_units, suppliers, partners.
- **Estoque:** stock_locations, stock_lots, stock_movements, stock_balances, inventory_counts.
- **Compras:** purchases, purchase_items.
- **Receitas:** recipe_sheets, recipe_ingredients, recipe_versions/validações.
- **Produção:** production_orders, production_order_items, production_losses.
- **Vendas e caixa:** sales, sale_items, sale_payments, cash_registers, cash_movements, cancellations.
- **Consignação:** shipments, shipment_items, settlements, settlement_items, collections.
- **Financeiro:** financial_accounts, financial_categories, financial_entries, installments, transactions.
- **Auditoria:** audit_logs e registros de backup.

## Regras de modelagem

- Valores monetários usam tipos decimais apropriados, nunca ponto flutuante.
- Quantidades e unidades devem permitir precisão adequada para ingredientes.
- Registros operacionais carregam empresa, datas, status e autoria quando aplicável.
- Relacionamentos devem impedir referências cruzadas entre empresas.
- Lotes guardam datas de fabricação e validade.
- Custos usados em produção e venda devem ser preservados como snapshots históricos.
- Saldo de estoque deve ser derivável das movimentações e conciliável por rotina.
- Índices devem cobrir chaves estrangeiras, empresa, datas, status e consultas frequentes.

## Funções transacionais necessárias

1. Confirmar compra: entrada de lote + movimentação + contas a pagar.
2. Confirmar produção: baixa FEFO de insumos + entrada de lote acabado.
3. Confirmar venda: baixa de estoque + pagamentos + caixa/financeiro.
4. Enviar consignação: transferência entre locais, sem reconhecer venda.
5. Fechar acerto: baixar saldo do parceiro + registrar comissão/repasse e recebimento.
6. Cancelar/estornar: movimentos compensatórios, sem apagar histórico.

## Segurança

RLS deve validar empresa e papel do usuário em leitura e escrita. A função que calcula saldos ou confirma operações deve verificar autorização no servidor. Políticas precisam ser testadas com usuários de empresas diferentes.

## Observação

Nenhuma migração deve ser considerada pronta para produção sem revisão de constraints, integridade entre empresas, políticas RLS e testes de concorrência/transações.
