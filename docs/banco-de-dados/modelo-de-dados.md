# Banco de dados — modelo e diretrizes

O backend utiliza PostgreSQL no Supabase. Este documento descreve domínios e regras conceituais; não substitui o schema real.

## Domínios principais

- Organização e acesso: empresas, perfis e membros.
- Cadastros: produtos, categorias, unidades, fornecedores e parceiros.
- Estoque: locais, lotes, movimentações, saldos e inventários.
- Compras: pedidos e itens.
- Fichas técnicas: receitas, componentes, versões e rendimentos.
- Produção: ordens, itens consumidos, perdas e lotes produzidos.
- Vendas e caixa: vendas, itens, pagamentos, sessões e movimentações.
- Consignação: remessas, itens, acertos e devoluções.
- Financeiro: lançamentos, categorias e pagamentos.
- Auditoria: autoria, alterações e operações relevantes.

## Regras de modelagem

- Valores monetários usam tipos decimais, nunca ponto flutuante.
- Quantidades e unidades permitem precisão adequada para ingredientes.
- Registros operacionais carregam empresa, datas, status e autoria quando aplicável.
- Relacionamentos impedem referências cruzadas entre empresas.
- Lotes guardam fabricação e validade.
- Custos usados em produção e venda são preservados como referências históricas.
- Saldo de estoque deve ser conciliável com o histórico de movimentações.
- Índices são avaliados conforme chaves estrangeiras e consultas reais.

## Operações transacionais

1. Confirmar compra: entrada de lote, movimentação e obrigação financeira.
2. Confirmar produção: consumo FEFO e entrada de lote acabado.
3. Confirmar venda: baixa de estoque, pagamentos e reflexos no caixa/financeiro.
4. Enviar consignação: transferência entre locais, sem reconhecer venda no envio.
5. Fechar acerto: atualizar saldo do parceiro, comissão e recebimentos.
6. Cancelar/estornar: movimentos compensatórios, sem apagar histórico.

## Segurança

RLS deve validar empresa e papel. Funções privilegiadas verificam autenticação e autorização no servidor. Políticas precisam ser testadas com usuários de empresas diferentes.

Nenhuma migração deve ser considerada pronta sem revisão de constraints, integridade entre empresas, RLS e testes de concorrência.
