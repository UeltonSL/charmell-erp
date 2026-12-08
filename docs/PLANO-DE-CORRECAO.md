# Plano de correção técnica — Charmell ERP

**Revisão:** 07/12/2026  
**Repositório:** `UeltonSL/charmell-erp`  
**Projeto Supabase:** `dawilmyxteegtwvbqsti`

## Princípio de execução

As correções serão feitas em etapas pequenas, com validação após cada etapa. Alterações de schema, permissões ou dados não serão aplicadas diretamente em produção enquanto a reconciliação das migrações não estiver concluída e validada.

## Quadro de prioridades

| Prioridade | Frente | Situação | Próxima ação |
|---|---|---|---|
| 1 | Histórico e arquivos de migração | Diagnóstico concluído; correção pendente | Recuperar fontes ausentes e definir uma sequência canônica reproduzível |
| 2 | Segurança do banco e autenticação | Auditoria inicial concluída; correções pendentes | Revisar privilégios anon das RPCs e habilitar proteção contra senhas vazadas |
| 3 | Testes automatizados | Não há suíte de testes identificada | Definir testes para estoque, compras, produção, vendas, caixa, consignação e financeiro |
| 4 | Camada de dados | Consultas Supabase distribuídas nos módulos | Introduzir serviços por domínio, sem reescrever tudo de uma vez |
| 5 | CI/CD e dependências | Ajustes pendentes | Adicionar lockfile, alinhar Node e fortalecer validações de CI |
| 6 | Desempenho | Alertas identificados | Avaliar índices de chaves estrangeiras e uso real antes de criar/remover índices |
| 7 | Documentação e recuperação | Parcial | Atualizar procedimentos de backup, restauração, implantação e operação |

## 1. Migrações — diagnóstico

A auditoria identificou 31 arquivos SQL no repositório, divididos entre `database/migrations` (16) e `supabase/migrations` (15), enquanto o banco registra 37 migrações aplicadas. Há 12 versões aplicadas sem arquivo com o mesmo identificador e 6 arquivos sem registro de aplicação na versão do próprio arquivo.

Cinco dos seis arquivos não aplicados aparentam descrever estruturas ou funções que já existem no banco, com versões aplicadas sob identificadores diferentes. O arquivo de etapas opcionais das fichas técnicas não está implementado de ponta a ponta: o formulário não envia o nome da etapa e a função atual grava o componente como `Geral`.

Detalhamento: [Reconciliação de migrações](./RECONCILIACAO-MIGRACOES.md).

**Ação bloqueada:** não executar `reset`, `repair` ou reaplicação de migrações em produção até que as fontes sejam recuperadas e a reconstrução seja testada em ambiente isolado.

## 2. Segurança — diagnóstico inicial

### Controles que passaram na verificação

- 32 de 32 tabelas do schema `public` estão com RLS habilitado.
- Foram encontradas 67 políticas RLS no schema `public`.
- A única view pública identificada está configurada com `security_invoker=true`.

### Pontos que exigem correção ou decisão

1. **Proteção contra senhas vazadas:** o advisor do Supabase sinaliza que a proteção está desabilitada. Habilitar e validar o comportamento de cadastro/alteração de senha.
2. **Privilégios anon em RPCs:** cinco funções públicas de vendas/caixa permitem execução pelo papel `anon`. Os wrappers são `SECURITY INVOKER`; as rotinas privadas chamadas são `SECURITY DEFINER` e verificam `auth.uid()` e o perfil do membro antes de operar. Não foi comprovada exploração anônima, mas a permissão `anon` é desnecessária se o uso for somente autenticado. Preparar revogação de `PUBLIC`/`anon` mantendo `authenticated`, após confirmar o fluxo e versionar a alteração em migração.
3. **Revisão de funções privilegiadas:** manter a validação de usuário, empresa e papel em todas as rotinas `SECURITY DEFINER`; não conceder execução pública por conveniência.

## 3. Testes automatizados

O projeto possui validação de build/TypeScript, mas não foi identificada suíte automatizada funcional. Priorizar testes de integridade transacional:

- recebimento de compras atualiza estoque e custo médio;
- produção consome lotes FEFO e cria lote de produto acabado;
- venda baixa estoque, registra pagamentos e atualiza caixa;
- cancelamento de venda registra justificativa e estorno;
- consignação concilia remessas, devoluções e acertos;
- financeiro sincroniza recebimentos e pagamentos sem duplicidade;
- isolamento por empresa e permissões por perfil.

## 4. Arquitetura da camada de dados

Criar serviços por domínio para concentrar consultas, RPCs, validações e tratamento de erros. Migrar módulo por módulo, mantendo a interface e os fluxos já aprovados.

## 5. CI/CD e dependências

- Versionar o lockfile do npm e usar instalação reproduzível.
- Alinhar a versão do Node usada no CI e na Vercel.
- Executar typecheck, build e testes automatizados em cada alteração.
- Não promover uma implantação sem confirmar o estado final do build.

## 6. Desempenho

O advisor identificou 25 chaves estrangeiras sem índice de cobertura e 9 índices sem uso observado. Os alertas serão analisados individualmente. Índices não serão removidos apenas por estarem marcados como não utilizados, pois podem atender rotinas pouco frequentes ou operações de integridade.

## 7. Critério para concluir cada etapa

Uma etapa só será marcada como concluída quando:
1. a alteração estiver versionada;
2. o ambiente de validação passar nos testes correspondentes;
3. não houver regressão nos módulos já aprovados;
4. houver evidência de que a alteração foi implantada no ambiente correto;
5. a documentação técnica estiver atualizada.

## Estado atual

Até esta revisão, as consultas de auditoria foram somente de leitura. Nenhuma alteração foi aplicada ao banco de produção. O relatório de migrações foi adicionado ao repositório para registrar a divergência e impedir reaplicações acidentais.
