# Charmell ERP

Sistema web de gestão e ponto de venda da **Charmell Gastronomia**, desenvolvido para apoiar uma operação de alimentação com produção própria e vendas por consignação.

> **Status:** aplicação em desenvolvimento e validação. A presença de um módulo no código não significa que todos os fluxos estejam homologados para produção.

## Objetivo

Centralizar cadastros, compras, custos, produção, estoque, vendas, consignação e financeiro em uma única aplicação, com dados persistidos e operações auditáveis.

A interface prioriza uso em computador, em português do Brasil, com estrutura responsiva.

## Módulos

- Visão geral
- Comercial: compras, vendas, consignação e financeiro
- Cadastros: produtos, fornecedores e fichas técnicas
- Produção: estoque e produção
- Sistema: relatórios e configurações

A lista representa a organização funcional da aplicação. A conclusão de cada fluxo depende de testes ponta a ponta, validação das regras de negócio e conferência dos dados no Supabase.

## Regras de negócio

- Preços de venda são configuráveis para produtos acabados; não fixar preço de varejo como regra global.
- A operação comercial pode utilizar consignação.
- A remuneração do parceiro é um valor fixo por unidade vendida, conforme cadastro.
- O acerto com parceiros é semanal, conforme política comercial vigente.
- Produtos não vendidos devem ser recolhidos antes do vencimento.
- A entrega em consignação é transferência de estoque, não venda.
- Devoluções só retornam ao estoque disponível após conferência.
- Controlar lotes e validade, priorizando FEFO (vence primeiro, sai primeiro), quando aplicável.
- Operações confirmadas preservam histórico. Correções devem ocorrer por cancelamento, devolução ou estorno rastreável.
- Compras e fichas técnicas respeitam conversões de unidades e embalagens, mantendo precisão nos custos.

## Tecnologias

- Front-end: React 19, TypeScript 5.7 e Vite 6.
- Estilização: Tailwind CSS 4.
- Ícones: Lucide React.
- Acesso a dados: Supabase JavaScript Client.
- Banco e backend: Supabase com PostgreSQL.
- Versionamento e CI: GitHub e GitHub Actions.
- Hospedagem: Vercel.

## Estrutura relevante

- src/modules/: módulos da aplicação.
- src/lib/supabase.ts: cliente Supabase.
- docs/: documentação organizada por assunto.
- supabase/migrations/: pasta de migrações Supabase de referência, sujeita à reconciliação documentada.
- database/migrations/: pasta legada preservada até concluir a reconciliação.
- tests/: documentação e testes do projeto.
- .github/workflows/: automações de validação.

## Desenvolvimento local

```bash
npm install
npm run dev
npm run typecheck
npm run build
npm run preview
```

Copie .env.example para .env.local e configure VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY (a chave publishable/anon do projeto) com as credenciais do ambiente de desenvolvimento. Nunca exponha a chave service-role no navegador ou no repositório.

## Segurança

- Nunca versionar credenciais, tokens ou arquivos .env.
- Utilizar variáveis de ambiente locais e configurações seguras na hospedagem.
- A chave anon do Supabase só pode ser usada no cliente com RLS corretamente configurado.
- Revisar RLS, autenticação, autorização e isolamento entre empresas.
- Definir e testar backup e restauração.
- Garantir que operações críticas sejam atômicas e auditáveis.

## Documentação

Comece pelo [índice da documentação](docs/README.md). Ele reúne arquitetura, modelo de dados, reconciliação de migrações, planos técnicos, status e fluxos operacionais.

## Aviso de produção

**Não considerar o sistema pronto para produção** até concluir auditoria de banco e RLS, testes ponta a ponta, validação de estoque e financeiro, revisão de permissões, backup/restauração e testes de recuperação.
