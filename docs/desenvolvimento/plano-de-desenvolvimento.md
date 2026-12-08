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

### Diagnóstico inicial do banco — 08/12/2026

- Supabase `charmell-erp` está `ACTIVE_HEALTHY`, PostgreSQL 17.12.
- Histórico do banco: 39 migrations aplicadas.
- Diretório `supabase/migrations` no GitHub contém 17 arquivos. A diferença de 22 arquivos precisa ser reconciliada; não presumir que o banco possa ser reconstruído a partir do estado atual do repositório.
- Schema `public`: 33 tabelas; todas com RLS habilitado; 70 policies identificadas.
- Nenhuma função `SECURITY DEFINER` no schema `public` foi encontrada na consulta inicial.
- Advisor de segurança: proteção contra senhas vazadas desabilitada.
- Advisor de performance: 25 chaves estrangeiras sem índice de cobertura e 5 índices reportados como não utilizados. Os índices não serão removidos sem análise de uso e impacto.
- **Nenhum reset, drop, repair ou alteração de schema foi executado nesta etapa.**
- Próximo passo: localizar/recuperar as migrations ausentes e comparar o schema real com a sequência versionada, preservando os dados existentes.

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
