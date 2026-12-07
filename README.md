# Charmell ERP

Sistema de gestão e PDV da **Charmell Gastronomia**, pensado inicialmente para a operação de brownies em modelo de consignação.

> Projeto em fase inicial de estruturação. Este repositório ainda não representa um sistema pronto para uso em produção.

## Objetivos

Construir uma aplicação desktop-first, em português do Brasil, com operações reais e persistência no Supabase.

### Módulos previstos

1. Dashboard
2. Vendas e caixa
3. Estoque de ingredientes e produtos acabados
4. Cadastro de produtos
5. Compras e fornecedores
6. Fichas técnicas e custos
7. Produção e lotes
8. Consignação e acertos com parceiros
9. Financeiro
10. Relatórios
11. Configurações e usuários

## Regras centrais do negócio

- Preços de venda são configuráveis no cadastro de produtos acabados e nas condições comerciais; o sistema não fixa um preço padrão de varejo.
- Operação inicial por consignação.
- Parceiro recebe valor fixo por unidade vendida.
- Acerto semanal.
- Produtos não vendidos devem ser recolhidos antes do vencimento.
- Entrega em consignação é transferência de estoque, não venda.
- Devoluções só retornam ao estoque próprio após conferência.
- Estoque controlado por lote e validade, priorizando FEFO (vence primeiro, sai primeiro).
- Operações confirmadas devem manter histórico; correções devem usar cancelamentos e estornos auditáveis.

## Arquitetura planejada

- Front-end web responsivo, priorizando uso em computador.
- Supabase Auth para autenticação.
- PostgreSQL do Supabase para persistência.
- Row Level Security (RLS) para isolamento e proteção dos dados.
- Operações críticas implementadas em transações no banco de dados.

As tecnologias específicas do front-end serão fixadas antes da implementação da aplicação.

## Estrutura

- `docs/`: arquitetura, fluxos e decisões de dados.
- `database/migrations/`: migrações SQL versionadas.
- `database/functions/`: funções transacionais do banco.
- `database/policies/`: políticas e segurança.
- `database/seeds/`: dados iniciais de desenvolvimento.
- `src/`: aplicação.
- `tests/`: testes automatizados.

## Como está o projeto

Consulte [docs/PLANO-DE-DESENVOLVIMENTO.md](docs/PLANO-DE-DESENVOLVIMENTO.md) para a sequência de implementação.

## Segurança

Nunca envie credenciais, chaves privadas ou arquivos `.env` para o Git. Use `.env.example` como referência e configure os segredos no ambiente de execução.

**Não utilizar em produção** até concluir validações de segurança, RLS, integridade entre empresas, testes de estoque/financeiro, backups e rotinas de estorno.
