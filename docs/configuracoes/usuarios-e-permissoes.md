# Configurações — usuários e permissões

## Estado

Etapa 1 — Dados da empresa: homologada pelo usuário em 08/12/2026.

Etapa 2 — Usuários e permissões: primeira interface implementada; pendente de homologação e complementos de segurança.

## Dados da empresa

A tela `src/modules/CompanySettings.tsx` consulta a empresa vinculada ao usuário autenticado em `company_members` e carrega os dados de `companies`. A edição é apresentada somente para Administrador. A atualização solicita o registro atualizado e só apresenta sucesso quando recebe confirmação do banco.

Campos: razão social, nome fantasia, CNPJ/CPF, e-mail, telefone, CEP, endereço, número, complemento, bairro, cidade e UF.

## Usuários e permissões

A tabela `company_members` já possui os papéis `admin`, `manager`, `operator` e `viewer`, além do indicador `is_active`. A primeira interface em `src/modules/UserAccessSettings.tsx` permite ao administrador:
- Consultar vínculos já existentes da empresa.
- Alterar usuários não administradores entre Gerente, Operador e Consulta.
- Ativar ou desativar vínculos não administradores.
- Atualizar a lista após alterações.

A conta Administrador é protegida contra alteração e desativação nesta interface. As operações usam a sessão autenticada e as políticas RLS existentes de `company_members`.

### Limitações conhecidas — não considerar concluído

- A tela ainda não convida nem cria usuários no Supabase Auth.
- A lista identifica usuários pelo identificador parcial do Auth; nome e e-mail ainda não são apresentados.
- Os papéis existentes são níveis gerais. Não existe ainda uma matriz de permissões individuais por módulo aplicada integralmente na interface e no banco.
- A proteção visual da conta Administrador não substitui uma regra transacional no banco que impeça a remoção do último administrador.
- É necessário testar cada papel com contas distintas e verificar o acesso direto às operações e às tabelas protegidas por RLS.

## Próximas ações

1. Criar fluxo de convite via Edge Function autenticada, usando credenciais administrativas somente no servidor.
2. Permitir leitura administrativa mínima dos perfis vinculados à mesma empresa.
3. Definir matriz de permissões por módulo e ação; aplicar no front-end e nas políticas/RPCs do banco.
4. Impedir desativação ou rebaixamento do último administrador no banco.
5. Executar testes de acesso autorizado e negado com contas reais.
