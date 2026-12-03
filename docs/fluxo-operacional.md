# Fluxo operacional

## 1. Compras

1. Selecionar fornecedor e ingredientes.
2. Informar quantidade, custo, data e lote/validade quando aplicável.
3. Conferir a compra.
4. Ao confirmar, registrar entrada no estoque e obrigação financeira.
5. Atualizar custo médio ponderado do ingrediente.

## 2. Ficha técnica

- Selecionar produto e ingredientes.
- Informar quantidades utilizadas e unidade de medida.
- Informar rendimento esperado e perdas previstas.
- Calcular custo total, custo unitário e margem.
- Versionar alterações; produções antigas preservam o custo utilizado na época.

## 3. Produção

1. Selecionar ficha técnica e quantidade de receitas.
2. Calcular insumos necessários.
3. Validar disponibilidade dos ingredientes.
4. Separar/consumir insumos usando FEFO.
5. Registrar rendimento real, perdas e responsável.
6. Criar lote de produto acabado com fabricação e validade.
7. Atualizar estoque e histórico de custos.

A confirmação deve ser atômica: ou todas as movimentações são gravadas, ou nenhuma.

## 4. Consignação

- Separar produtos por lote e validade.
- Registrar transferência do estoque próprio para o local do parceiro.
- Não gerar receita nem venda no momento da entrega.
- Controlar saldo disponível em cada parceiro.
- Alertar sobre produtos próximos do vencimento.

## 5. Acerto semanal

Informar por parceiro:
- Quantidade vendida.
- Quantidade devolvida e conferida.
- Quantidade perdida, vencida ou avariada, com motivo.
- Valor fixo devido ao parceiro por unidade vendida.
- Valor recebido pela Charmell e eventual saldo pendente.

O acerto deve baixar o saldo consignado e gerar os lançamentos financeiros correspondentes sem duplicidade.

## 6. Vendas diretas e caixa

- Registrar itens, quantidades, descontos e formas de pagamento.
- Permitir pagamentos parciais quando necessário.
- Controlar abertura, movimentações e fechamento do caixa.
- Cancelamentos exigem motivo e geram estorno auditável.

## 7. Estoque e validade

- Manter lotes e movimentações como fonte de histórico.
- Aplicar FEFO nas baixas.
- Ajustes manuais exigem justificativa.
- Devoluções de consignação só voltam ao estoque disponível após inspeção.
- Impedir saldo negativo por padrão; exceções devem exigir autorização explícita e registro.
