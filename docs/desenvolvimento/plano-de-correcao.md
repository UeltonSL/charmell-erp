# Plano de correção técnica — Charmell ERP

**Revisão:** 07/12/2026  
**Repositório:** UeltonSL/charmell-erp  
**Projeto Supabase:** dawilmyxteegtwvbqsti

## Princípio

O projeto está em desenvolvimento e testes. Os dados atuais são descartáveis ao final, mas o schema, as regras de negócio e o processo de instalação precisam ser reproduzíveis. Corrigir em etapas pequenas e validar cada etapa.

## Prioridades

| Prioridade | Frente | Situação | Próxima ação |
|---|---|---|---|
| 1 | Migrações | Diagnóstico concluído; reconstrução pendente | Recuperar fontes ausentes e consolidar sequência canônica |
| 2 | Segurança | Auditoria inicial concluída | Revisar permissões anon das RPCs e proteção contra senhas vazadas |
| 3 | Testes | Suíte funcional não identificada | Automatizar compras, estoque, produção, vendas, caixa, consignação e financeiro |
| 4 | Camada de dados | Consultas distribuídas nos módulos | Introduzir serviços por domínio gradualmente |
| 5 | CI/CD | Ajustes pendentes | Lockfile, Node alinhado e testes no pipeline |
| 6 | Desempenho | Alertas identificados | Avaliar índices individualmente |
| 7 | Operação | Documentação parcial | Testar backup, restauração, implantação e recuperação |

## 1. Migrações

A auditoria encontrou 31 arquivos SQL em duas pastas, enquanto o banco registra 37 migrações aplicadas. Doze versões aplicadas não têm arquivo com o mesmo identificador e seis arquivos não aparecem como aplicados sob sua própria versão.

Cinco dos seis arquivos sem registro aparentam corresponder a estruturas já presentes sob versões diferentes. O arquivo de componentes opcionais de fichas técnicas não está implementado de ponta a ponta: o formulário não envia o nome da etapa e a função instalada grava o componente como Geral.

Detalhes: [Reconciliação de migrações](../banco-de-dados/reconciliacao-de-migracoes.md).

## 2. Segurança

### Verificações observadas

- 32 de 32 tabelas do schema public estavam com RLS habilitado.
- Foram encontradas 67 políticas RLS.
- A única view pública identificada estava configurada com security_invoker=true.

### Correções pendentes

1. Habilitar proteção contra senhas vazadas no Supabase Auth e validar cadastro/alteração de senha.
2. Cinco RPCs públicas de vendas/caixa permitiam execução pelo papel anon. Os wrappers são SECURITY INVOKER; rotinas privadas chamadas são SECURITY DEFINER e verificam autenticação e papel. Não foi comprovada exploração anônima. Se o uso for somente autenticado, revogar permissões desnecessárias após confirmar o fluxo e versionar a alteração.
3. Preservar verificações de usuário, empresa e papel em todas as funções privilegiadas.

## 3. Testes prioritários

- Recebimento de compras atualiza estoque e custo médio.
- Produção consome lotes FEFO e cria lote acabado.
- Venda baixa estoque, registra pagamentos e atualiza caixa.
- Cancelamento registra justificativa e estorno.
- Consignação concilia remessas, devoluções e acertos.
- Financeiro sincroniza recebimentos sem duplicidade.
- Isolamento entre empresas e permissões por perfil.

## 4. Camada de dados

Criar serviços por domínio para concentrar consultas, RPCs, validações e tratamento de erros. Migrar módulo por módulo.

## 5. CI/CD

- Versionar lockfile e usar instalação reproduzível.
- Alinhar Node no CI e na Vercel.
- Executar typecheck, build e testes em cada alteração.
- Confirmar o estado final antes de promover implantação.

## 6. Desempenho

O advisor identificou 25 chaves estrangeiras sem índice de cobertura e 9 índices sem uso observado. Avaliar individualmente; não remover índices automaticamente.

## Critério de conclusão

Concluir uma etapa somente quando a alteração estiver versionada, passar nos testes do ambiente de validação, não regredir módulos existentes e tiver evidência de implantação correta e documentação atualizada.

## Estado

As consultas descritas na auditoria foram somente de leitura. Nenhuma alteração de schema ou dado foi aplicada como parte daquele diagnóstico.
