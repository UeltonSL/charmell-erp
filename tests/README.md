# Testes do Charmell ERP

A cobertura automatizada ainda precisa ser estruturada. Priorizar testes de regras de negócio, integridade de estoque, custos, consignação, financeiro, permissões e RLS.

## Fluxos prioritários

1. Compra: recebimento, entrada de estoque e atualização de custo médio.
2. Produção: consumo de insumos por FEFO, rendimento e lote acabado.
3. Vendas: baixa de estoque, descontos, pagamentos e caixa.
4. Cancelamento: justificativa, devolução de estoque e estorno financeiro.
5. Consignação: remessa, acerto, devolução, perdas e comissão do parceiro.
6. Financeiro: sincronização de lançamentos e pagamentos sem duplicidade.
7. Segurança: isolamento entre empresas e autorização por perfil.

## Critério

Testar cenários normais, dados inválidos, falhas transacionais, operações repetidas e concorrência. Um fluxo só deve ser considerado homologado quando houver evidência reproduzível dos resultados.
