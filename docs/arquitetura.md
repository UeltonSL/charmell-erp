# Arquitetura inicial

## Diretrizes

- Aplicação desktop-first, com layout responsivo.
- Interface em português brasileiro, moeda BRL e datas DD/MM/AAAA.
- Separação por módulos de negócio, componentes compartilhados e serviços de acesso a dados.
- Supabase Auth para identidade e PostgreSQL para persistência.
- RLS habilitada nas tabelas expostas ao cliente.
- Regras críticas executadas no banco em transações, evitando atualizações parciais.

## Camadas propostas

1. **Interface:** páginas, formulários, tabelas, filtros e componentes.
2. **Aplicação:** casos de uso e validações de fluxo.
3. **Dados:** cliente Supabase, consultas e chamadas de funções RPC.
4. **Banco:** tabelas, constraints, índices, RLS, triggers e funções transacionais.

## Módulos

`dashboard`, `vendas`, `estoque`, `produtos`, `compras`, `fichas-tecnicas`, `producao`, `consignacao`, `financeiro`, `relatorios` e `configuracoes`.

## Segurança e integridade

- Começar com uma empresa, mantendo `company_id` no desenho para permitir expansão.
- Primeiro usuário será administrador; permissões de funcionários serão adicionadas posteriormente.
- Validar pertencimento à empresa em todas as relações entre registros.
- Não confiar apenas em validações do navegador.
- Não expor chave service-role no front-end.
- Registrar autor, data, motivo e referência nas operações relevantes.
- Movimentações de estoque e lançamentos financeiros devem ser auditáveis.

## Decisões ainda pendentes

- Framework e biblioteca visual do front-end.
- Estratégia de hospedagem e publicação.
- Política detalhada de papéis e permissões.
- Rotina de backup e recuperação testada.
