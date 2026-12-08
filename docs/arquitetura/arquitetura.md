# Arquitetura do Charmell ERP

**Estado:** arquitetura em evolução; este documento deve refletir o código e a configuração efetivamente adotados.

## Tecnologias identificadas

- Interface: React 19 e TypeScript 5.7.
- Desenvolvimento e build: Vite 6.
- Estilização: Tailwind CSS 4.
- Ícones: Lucide React.
- Autenticação, banco e funções: Supabase Auth e PostgreSQL.
- Hospedagem: Vercel.
- Versionamento e integração contínua: GitHub e GitHub Actions.

## Diretrizes

- Aplicação desktop-first e responsiva.
- Interface em português brasileiro, moeda BRL e datas DD/MM/AAAA.
- Separação por módulos, componentes compartilhados e acesso a dados.
- RLS nas tabelas expostas ao cliente.
- Regras críticas executadas no banco em transações.
- Nunca expor a chave service-role no front-end.
- Validar empresa, usuário e papel nas operações protegidas.
- Preservar histórico; corrigir por cancelamento, devolução ou estorno rastreável.

## Camadas de referência

1. Interface: páginas, formulários, tabelas, filtros e componentes.
2. Aplicação: casos de uso e validações de fluxo.
3. Acesso a dados: cliente Supabase, consultas e chamadas RPC.
4. Banco: tabelas, constraints, índices, RLS, triggers e funções transacionais.

A camada de serviços por domínio é uma evolução planejada; não presumir que esteja integralmente implementada.

## Módulos

Visão geral, produtos, fornecedores, fichas técnicas, compras, estoque, produção, vendas, caixa, consignação, financeiro, relatórios e configurações.

## Segurança e integridade

- O desenho considera uma empresa inicialmente, mantendo isolamento por company_id.
- Validar pertencimento à empresa em todas as relações.
- Não confiar apenas nas validações do navegador.
- Operações de estoque, vendas, consignação e financeiro devem ser atômicas ou possuir compensação auditável.
- Registrar autor, data, motivo e referência nas operações relevantes.

## Pendências

- Consolidar camada de acesso a dados por domínio.
- Formalizar papéis e permissões.
- Concluir testes de isolamento entre empresas.
- Documentar e testar backup, restauração e recuperação.
