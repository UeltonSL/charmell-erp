# Fluxo operacional do Charmell

Este documento descreve o fluxo esperado. As regras devem ser conferidas no sistema e homologadas antes do uso real.

## 1. Compras

1. Selecionar fornecedor e insumos.
2. Informar quantidade, custo, data e lote/validade quando aplicável.
3. Conferir e confirmar a compra.
4. Registrar entrada no estoque e obrigação financeira.
5. Atualizar custo médio do insumo.

## 2. Fichas técnicas

- Selecionar produto e ingredientes.
- Informar quantidades e unidades.
- Informar rendimento esperado e perdas previstas.
- Calcular custo total, custo unitário e margem.
- Versionar alterações; produções antigas preservam o custo utilizado na época.

## 3. Produção

1. Selecionar ficha técnica e quantidade planejada.
2. Calcular insumos necessários.
3. Validar disponibilidade.
4. Consumir insumos usando FEFO (vence primeiro, sai primeiro).
5. Registrar rendimento real, perdas e responsável.
6. Criar lote de produto acabado com fabricação e validade.
7. Atualizar estoque e histórico de custos.

A confirmação deve ser atômica: todas as movimentações são gravadas ou nenhuma é gravada.

## 4. Consignação

- Separar produtos por lote e validade.
- Registrar transferência do estoque próprio para o local do parceiro.
- Não gerar venda nem receita no momento da entrega.
- Controlar saldo por parceiro.
- Acompanhar produtos próximos do vencimento.

## 5. Acerto semanal

Por parceiro, informar quantidades vendidas, devolvidas e conferidas, perdas com motivo, remuneração fixa por unidade vendida e valores recebidos ou pendentes.

O acerto deve baixar o saldo consignado e gerar lançamentos financeiros sem duplicidade.

## 6. Vendas diretas e caixa

- Registrar itens, quantidades, descontos e formas de pagamento.
- Permitir pagamentos parciais quando habilitados.
- Controlar abertura, movimentações e fechamento do caixa.
- Cancelamentos exigem motivo e geram estorno auditável.

## 7. Estoque e validade

- Manter lotes e movimentações como histórico.
- Aplicar FEFO nas baixas.
- Ajustes manuais exigem justificativa.
- Devoluções de consignação só retornam ao estoque disponível após conferência.
- Impedir saldo negativo por padrão; exceções exigem autorização e registro.
