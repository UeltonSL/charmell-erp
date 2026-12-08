# Configurações — usuários e permissões

## Estado

Etapa 1 — Dados da empresa: homologada pelo usuário em 08/12/2026.

Etapa 2 — Usuários e permissões: **testada e aprovada pelo usuário em 08/12/2026**.

## Dados da empresa

A tela `src/modules/CompanySettings.tsx` consulta a empresa vinculada ao usuário autenticado em `company_members` e carrega os dados de `companies`. A edição é apresentada somente para Administrador. A atualização solicita o registro atualizado e só apresenta sucesso quando recebe confirmação do banco.

Campos: razão social, nome fantasia, CNPJ/CPF, e-mail, telefone, CEP, endereço, número, complemento, bairro, cidade e UF.

## Usuários e permissões

A tabela `company_members` já possui os papéis `admin`, `manager`, `operator` e `viewer`, além do indicador `is_active`. A interface em `src/modules/UserAccessSettings.tsx` permite ao administrador:

- Consultar vínculos já existentes da empresa.
- Alterar usuários não administradores entre Gerente, Operador e Consulta.
- Ativar ou desativar vínculos não administradores.
- Convidar novos usuários por e-mail e definir a função inicial.
- Remover o acesso de usuários não administradores, com confirmação antes da ação.
- Cancelar convites pendentes pela remoção da conta convidada no Auth, quando não houver outros vínculos.
- Atualizar a lista após alterações.

A conta Administrador é protegida contra alteração e desativação nesta interface. As operações usam a sessão autenticada; os fluxos de convite e remoção são executados por Edge Functions com validação de JWT e verificação de vínculo de Administrador ativo.

### Convites

A Edge Function `invite-company-user` valida a sessão e o vínculo de Administrador ativo, envia o convite pelo Supabase Auth e cria o vínculo em `company_members` com a função escolhida. A chave administrativa é usada somente no servidor. O convite aceita endereços que ainda não possuem conta no Auth deste projeto.

### Remoções

A Edge Function `remove-company-user` valida JWT e Administrador ativo, protege contas Administrador e o próprio solicitante, remove o vínculo da empresa e exclui a conta Auth somente quando não restam outros vínculos. Se houver outros vínculos, preserva a conta e remove somente a associação com a empresa. Se a exclusão Auth falhar (por exemplo, por objetos de Storage pertencentes ao usuário), o acesso à empresa é removido e a interface informa que a conta permaneceu.

## Pendências técnicas conhecidas

A homologação funcional desta etapa foi aprovada pelo usuário. Permanecem como melhorias e controles técnicos futuros:

- A lista identifica usuários pelo identificador parcial do Auth; nome e e-mail ainda não são apresentados.
- Contas que já existem no Auth precisam de um fluxo separado de vinculação à empresa.
- Os papéis existentes são níveis gerais. Ainda não existe uma matriz de permissões individuais por módulo aplicada integralmente na interface e no banco.
- A proteção visual da conta Administrador não substitui uma regra transacional no banco que impeça a remoção ou o rebaixamento do último administrador.
- A validação aprofundada de acesso direto às operações e às tabelas protegidas por RLS continua fazendo parte da auditoria geral de segurança.

## Próximas melhorias

1. Permitir leitura administrativa mínima dos perfis vinculados à mesma empresa.
2. Criar fluxo de vinculação de contas Auth já existentes.
3. Definir matriz de permissões por módulo e ação; aplicar no front-end e nas políticas/RPCs do banco.
4. Impedir desativação ou rebaixamento do último administrador no banco.
5. Executar testes automatizados de acesso autorizado e negado por papel.
