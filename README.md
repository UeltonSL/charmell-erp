# Charmell ERP

Sistema web de gestão e PDV da **Charmell Gastronomia**, desenvolvido para apoiar a operação de alimentação, incluindo produção própria e vendas por consignação.

> **Status:** aplicação em desenvolvimento e validação. A presença de um módulo no código não significa que todos os seus fluxos estejam homologados para produção.

## Objetivo

Centralizar cadastros, compras, custos, produção, estoque, vendas, consignação e financeiro em uma única aplicação, com dados persistidos e operações auditáveis.

A interface prioriza uso em computador, em português do Brasil, com estrutura preparada para acesso responsivo.

## Módulos do sistema

Os seguintes módulos possuem arquivos de implementação identificados no front-end:

1. Dashboard
2. Vendas e caixa
3. Produtos e fornecedores
4. Fichas técnicas / receitas
5. Produção
6. Estoque
7. Compras
8. Consignação e parceiros
9. Financeiro
10. Relatórios
11. Configurações

**Importante:** a lista indica implementação identificada no código. A conclusão funcional de cada módulo depende de testes ponta a ponta, validação das regras de negócio e conferência dos dados no Supabase.

## Regras de negócio já documentadas

- Preços de venda devem ser configuráveis para produtos acabados; não fixar preço de varejo como regra global do sistema.
- A operação comercial pode utilizar consignação.
- A remuneração do parceiro é um valor fixo por unidade vendida, conforme condição cadastrada.
- O acerto com parceiros é semanal, conforme política comercial vigente.
- Produtos não vendidos devem ser recolhidos antes do vencimento.
- A entrega em consignação é movimentação de estoque, não venda.
- Devoluções só retornam ao estoque disponível após conferência.
- Controlar lotes e validade, priorizando FEFO (vence primeiro, sai primeiro), quando aplicável ao fluxo.
- Operações confirmadas devem preservar histórico. Correções devem ocorrer por cancelamento, devolução ou estorno rastreável, sem apagar silenciosamente o histórico.
- Compras e fichas técnicas devem respeitar conversões de unidades e embalagens, mantendo precisão nos custos.

## Tecnologias identificadas

- **Front-end:** React 19, TypeScript 5.7 e Vite 6.
- **Estilização:** Tailwind CSS 4.
- **Ícones:** Lucide React.
- **Acesso a dados:** Supabase JavaScript Client.
- **Banco de dados / backend:** Supabase com PostgreSQL.
- **Controle de versão:** GitHub.
- **Integração contínua:** GitHub Actions executa instalação de dependências e `npm run build` em pushes e pull requests direcionados à branch `main`.
- **Hospedagem:** Vercel (status de verificação observado no commit revisado em 07/12/2026).

## Estrutura relevante do repositório

- `src/modules/`: módulos da aplicação.
- `src/lib/supabase.ts`: cliente Supabase.
- `docs/`: documentação, arquitetura e plano de desenvolvimento.
- `.github/workflows/`: automações de validação.
- `package.json`: dependências e comandos do projeto.

A organização exata de migrações, funções SQL, políticas e testes deve ser confirmada durante a auditoria do banco de dados; não considerar esses itens concluídos apenas por estarem planejados.

## Comandos de desenvolvimento

```bash
npm install
npm run dev
npm run typecheck
npm run build
npm run preview
```

## Configuração e segurança

- Nunca versionar credenciais, tokens, chaves privadas ou arquivos `.env`.
- Utilizar variáveis de ambiente locais e configurações seguras no ambiente de hospedagem.
- A chave pública/anon do Supabase pode ser utilizada no cliente somente com RLS corretamente configurado; nunca expor a service role key no front-end.
- Revisar políticas RLS, autenticação, autorização e isolamento de dados antes da produção.
- Definir e testar backup e restauração.
- Garantir que operações críticas de estoque, vendas, consignação e financeiro sejam atômicas e auditáveis.

## Estado e próximos passos

Consulte:

- [Plano de desenvolvimento](docs/PLANO-DE-DESENVOLVIMENTO.md)
- [Status técnico e auditoria inicial](docs/STATUS-ATUAL.md)

## Aviso de produção

**Não considerar o sistema pronto para produção** até concluir a auditoria de banco de dados e RLS, testes ponta a ponta, validação de integridade de estoque e financeiro, revisão de permissões, backup/restauração e testes de recuperação de falhas.
