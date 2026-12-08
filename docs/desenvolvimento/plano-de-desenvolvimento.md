# Plano de desenvolvimento — Charmell ERP

**Última revisão registrada:** 08/12/2026 — homologação da Etapa 3 e diagnóstico inicial do banco  
**Branch de referência:** main

Este plano diferencia código identificado de fluxo testado e homologado. A presença de um módulo ou uma compilação bem-sucedida não comprova prontidão operacional.

## Legenda

- [x] Evidência identificada no repositório ou verificação técnica consultada.
- [ ] Pendente de implementação, inspeção ou validação.
- **Validar:** implementação identificada, mas falta evidência suficiente de homologação.

## Etapa 1 — Fundação e engenharia

- [x] Repositório GitHub e branch principal main.
- [x] Aplicação React, TypeScript e Vite.
- [x] Cliente Supabase em src/lib/supabase.ts.
- [x] Workflow GitHub Actions para instalação e build.
- [ ] Documentar instalação e variáveis de ambiente.
- [ ] Confirmar ambientes de desenvolvimento, homologação e produção.
- [ ] Auditar autenticação, perfis e permissões.
- [ ] Definir backup e testar restauração.

## Etapa 2 — Cadastros, produtos e custos

- [x] Código de produtos e fornecedores em src/modules/CatalogModule.tsx.
- [x] Código de fichas técnicas em src/modules/RecipesModule.tsx.
- [ ] Validar cadastro, edição, inativação e relacionamentos.
- [ ] Validar ingredientes, embalagens, unidades e conversões.
- [ ] Validar versões das fichas técnicas e custo médio.
- [ ] Garantir preservação dos custos históricos.

## Etapa 3 — Compras, estoque e produção

- [x] Código dos módulos de compras, estoque e produção identificado.
- [ ] Validar recebimento e movimentações de estoque.
- [ ] Validar lotes, validade e FEFO.
- [ ] Validar consumo, rendimento e entrada de produtos acabados.
- [ ] Validar perdas, ajustes, inventário e auditoria.
- [ ] Conferir locais de estoque previstos nas regras do negócio.

## Etapa 4 — Vendas, caixa e consignação

- [x] Código dos módulos de vendas/caixa e consignação identificado.
- [ ] Testar vendas, descontos, pagamentos parciais e formas de pagamento.
- [ ] Validar abertura, movimentações e fechamento de caixa.
- [ ] Validar cancelamentos, devoluções e estornos.
- [ ] Validar transferência para consignação sem faturamento prematuro.
- [ ] Validar unidades vendidas, devolvidas, recolhidas e comissão.
- [ ] Validar acerto semanal e reflexos financeiros.

## Etapa 5 — Financeiro e relatórios

- [x] Código dos módulos financeiro e relatórios identificado.
- [ ] Conciliar vendas, recebimentos, despesas, pagamentos e caixa.
- [ ] Validar contas a pagar e receber.
- [ ] Conferir receita, custo, margem e lucro.
- [ ] Validar filtros e exportações.
- [ ] Comparar relatórios com lançamentos de origem.

## Etapa 6 — Auditoria, qualidade e publicação

- [x] Build de CI observado com sucesso no commit consultado em 07/12/2026.
- [ ] Criar testes unitários, integração e ponta a ponta.
- [ ] Auditar schema, constraints, índices, triggers e funções.
- [ ] Auditar RLS e permissões.
- [ ] Revisar segredos e variáveis de ambiente.
- [ ] Testar concorrência e operações repetidas.
- [ ] Testar backup, restauração e recuperação.
- [ ] Executar homologação com dados controlados.
- [ ] Autorizar produção somente após os critérios abaixo.

## Critérios mínimos de homologação

1. Dados persistem corretamente no banco.
2. Regras funcionam em cenários normais e de erro.
3. Operações relacionadas são atômicas ou possuem compensação auditável.
4. Permissões impedem acesso e alteração não autorizados.
5. Histórico permite rastrear autor, data, motivo e origem, quando aplicável.
6. Testes demonstram o resultado esperado após recarregar a aplicação.

## Próxima ordem recomendada

1. **Em andamento — Reconciliação do banco:** inventário inicial concluído; reconciliar os 39 registros de migrations aplicadas com os arquivos versionados antes de qualquer alteração de schema.
2. Segurança e permissões.
3. Testes dos fluxos de estoque, vendas, consignação e financeiro.
4. Camada de dados e CI/CD.
5. Desempenho, backup e documentação operacional.

### Diagnóstico de reconciliação do banco — 08/12/2026

- Supabase `charmell-erp`: `ACTIVE_HEALTHY`, PostgreSQL 17.12.
- Histórico do banco: 39 migrations aplicadas.
- Foram encontradas 33 migrations SQL no GitHub: 16 em `database/migrations` e 17 em `supabase/migrations`. A verificação inicial anterior considerava apenas a segunda pasta e foi corrigida.
- 27 arquivos correspondem diretamente a versões registradas. Cinco arquivos de produção têm timestamps diferentes dos cinco registros aplicados correspondentes e precisam ser reconciliados antes de serem movidos ou renomeados.
- Sete migrations aplicadas não têm arquivo correspondente nas duas pastas: três relacionadas à consignação e quatro relacionadas a vendas/caixa. O histórico do banco registra seus nomes, mas não armazena o SQL original.
- Existe o arquivo `database/migrations/20261204164500_optional_recipe_components.sql`, mas essa versão não consta no histórico aplicado. A coluna `recipe_items.component_name` já existe no banco e a função atual `private.save_recipe_version` foi posteriormente substituída por uma versão que grava `Geral`; não aplicar esse arquivo como migration pendente.
- O repositório mantém duas pastas de migrations e não contém `supabase/config.toml` na pasta Supabase. A descoberta padrão do CLI pode não incluir automaticamente os arquivos de `database/migrations`; é necessário definir uma única fonte de verdade.
- Schema `public`: 33 tabelas, todas com RLS habilitado, e 70 policies.
- Auditoria de funções: 31 funções `SECURITY DEFINER` estão no schema `private`; nenhuma foi encontrada em `public`. Quatorze funções internas do tipo trigger mantêm `EXECUTE` de `PUBLIC`, privilégio desnecessário que será revisto.
- Advisor de segurança: proteção contra senhas vazadas desabilitada.
- Advisor de performance: 25 chaves estrangeiras sem índice de cobertura e 5 índices reportados como não utilizados. Nenhum índice foi alterado.
- **Nenhum reset, drop, repair ou alteração de schema foi executado.**
- Próximo passo: registrar o inventário, recuperar ou reconstruir de forma controlada a definição das sete migrations sem arquivo e gerar uma linha de base verificável do schema atual. Não reaplicar migrations antigas no banco ativo.

## Estado geral

O repositório contém código para os principais módulos e validação automatizada de build. A homologação funcional completa, a auditoria de segurança e a preparação para produção permanecem pendentes.

## Configurações do sistema — implantação incremental

### Etapa 1 — Dados da empresa
- [x] Formulário cadastral integrado à tabela `companies`.
- [x] Leitura dos dados da empresa vinculada ao usuário autenticado.
- [x] Edição restrita ao perfil Administrador e protegida por RLS.
- [x] Confirmação de atualização somente após retorno do registro atualizado.
- [x] **Homologada pelo usuário em 08/12/2026.**

### Etapa 2 — Usuários e permissões
- [x] Tela para listar vínculos existentes em `company_members`.
- [x] Alteração de função entre Gerente, Operador e Consulta.
- [x] Ativação e desativação de vínculos não administradores.
- [x] Proteção da conta Administrador na interface.
- [x] Convite por e-mail via Edge Function autenticada, com credencial administrativa somente no servidor.
- [x] Remoção de vínculo e cancelamento de convite via Edge Function autenticada, preservando contas com outros vínculos.
- [x] **Fluxos testados e aprovados pelo usuário em 08/12/2026.**
- [ ] Exibir nome e e-mail dos usuários com política de leitura administrativa adequada.
- [ ] Definir e aplicar permissões efetivas por módulo, incluindo proteção das operações no banco.
- [ ] Implementar proteção transacional do último administrador e fluxo de associação de contas Auth já existentes.

**Estado desta entrega:** etapa homologada. Permanecem melhorias de identificação de usuários, vinculação de contas existentes e granularidade/robustez de permissões, registradas como pendências técnicas futuras.

### Etapa 3 — Preferências do sistema
- [x] Criar tabela `company_settings` com uma linha por empresa.
- [x] Habilitar RLS e restringir leitura a membros e escrita a Administradores.
- [x] Conceder explicitamente SELECT, INSERT e UPDATE a authenticated na Data API.
- [x] Implementar tela de preferências regionais, operacionais e de aparência.
- [x] Disponibilizar tema claro e tema escuro, persistidos por empresa.
- [x] Integrar prazo de alerta de validade e opção de alerta de estoque mínimo ao indicador do menu Estoque.
- [x] Aplicar fuso horário e formato de data à data do cabeçalho e cálculo dos alertas.
- [x] **Preferências testadas e aprovadas pelo usuário em 08/12/2026.**
- [ ] Aplicar formato numérico e de datas de forma consistente nos demais módulos.
- [ ] Habilitar outros idiomas/moedas somente após internacionalização completa.

**Estado:** etapa 3 homologada. Permanecem como melhorias futuras a aplicação transversal dos formatos numéricos e de data nos demais módulos e a internacionalização completa.


### Auditoria de segurança preliminar — 08/12/2026

- As 33 tabelas de `public` têm RLS habilitado; foram encontradas 70 policies.
- A view `stock_balances` está configurada com `security_invoker=true`.
- Foram identificadas 31 funções `SECURITY DEFINER` no schema `private`. Isso pode ser adequado para operações internas, mas exige revisão de cada corpo e de seus privilégios.
- Quatorze funções internas que retornam `trigger` mantêm `EXECUTE` concedido a `PUBLIC`. Como são funções de trigger, não são invocáveis diretamente como RPC comum; ainda assim, a permissão é desnecessária e deve ser revogada.
- Cinco RPCs públicas — `cancel_sale`, `open_cash_register`, `cash_register_manual_movement`, `close_cash_register` e `finalize_sale` — podem ser chamadas pelo papel `anon` por herança de `PUBLIC`. Elas são wrappers `SECURITY INVOKER` que delegam ao schema `private`; o papel `anon` não possui `USAGE` nesse schema, então não foi demonstrada execução anônima bem-sucedida. Mesmo assim, o privilégio público deve ser removido.
- Doze tabelas possuem policies de escrita que verificam apenas associação ativa à empresa (`is_company_member`), sem restringir a função do membro. Como a tabela `company_members` prevê o papel Consulta (`viewer`), a policy atual permite que esse papel tente inserir/alterar dados diretamente pela API em categorias, unidades, parceiros, produtos, compras, locais de estoque, fornecedores, remessas de consignação e lançamentos/pagamentos financeiros. Isso precisa ser corrigido no RLS, não apenas na interface.
- O Advisor do Supabase continua sinalizando a proteção contra senhas vazadas desabilitada.
- Nenhuma permissão, policy ou configuração de Auth foi alterada durante esta auditoria.
- Próximas correções propostas: matriz de permissões por papel nas policies; revogação de `EXECUTE` público das RPCs e funções internas; habilitação da proteção contra senhas vazadas após aprovação.


### Auditoria de rastreabilidade preliminar — 08/12/2026

- Foram encontrados 27 triggers no schema `public`; a maioria mantém regras operacionais e sincronizações entre módulos, não um histórico genérico de alterações.
- Existe `company_reset_history`, com um registro no momento da consulta.
- Há rastreabilidade por evento em operações como vendas canceladas (`cancelled_by`, `cancelled_at`), compras recebidas (`received_by`, `received_at`), ordens de produção (`created_by`, `completed_by`), movimentações de estoque e caixa (`created_by`) e acertos de consignação.
- Cadastros como produtos, fornecedores e parceiros têm `created_at`/`updated_at`, mas não mantêm `updated_by` nem histórico de valores anteriores. Não foi identificada uma tabela geral de auditoria de alterações.
- A auditoria operacional completa permanece pendente; deve incluir autor, data, operação, entidade, valores anteriores/novos e motivo quando aplicável.
- **Backup:** estado de backups automáticos e plano do projeto ainda não verificados. A conexão atual não disponibiliza a listagem de backups; é necessário confirmar no Dashboard em Database > Backups.
