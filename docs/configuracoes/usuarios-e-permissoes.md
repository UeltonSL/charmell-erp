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
- Remover o acesso de usuários não administradores, com confirmação antes da ação.
- Cancelar convites pendentes pela remoção da conta convidada no Auth, quando não houver outros vínculos.
- Atualizar a lista após alterações.

A conta Administrador é protegida contra alteração e desativação nesta interface. As operações usam a sessão autenticada e as políticas RLS existentes de `company_members`.

### Limitações conhecidas — não considerar concluído

- A tela permite convidar novos usuários por e-mail. A Edge Function `invite-company-user` valida a sessão e o vínculo de Administrador ativo, envia o convite pelo Supabase Auth e cria o vínculo em `company_members` com a função escolhida. A chave administrativa é usada somente no servidor.
- A remoção usa a Edge Function `remove-company-user`, que valida JWT e Administrador ativo, protege contas Administrador e o próprio solicitante, remove o vínculo da empresa e exclui a conta Auth somente quando não restam outros vínculos. Se a exclusão Auth falhar (por exemplo, por objetos de Storage pertencentes ao usuário), o acesso à empresa é removido e a interface informa que a conta permaneceu.
- A lista identifica usuários pelo identificador parcial do Auth; nome e e-mail ainda não são apresentados.
- O convite é destinado a um endereço que ainda não possui conta no Auth deste projeto; contas já existentes retornam erro e precisam de um fluxo separado de vinculação.
- Os papéis existentes são níveis gerais. Não existe ainda uma matriz de permissões individuais por módulo aplicada integralmente na interface e no banco.
- A proteção visual da conta Administrador não substitui uma regra transacional no banco que impeça a remoção do último administrador.
- É necessário testar cada papel com contas distintas e verificar o acesso direto às operações e às tabelas protegidas por RLS.

## Próximas ações

1. Validar o fluxo de convite com um endereço de e-mail real, confirmar recebimento, definição de senha e primeiro login.
2. Testar remoção de convite pendente, usuário ativo, usuário com outro vínculo e tentativa de remover Administrador.
3. Permitir leitura administrativa mínima dos perfis vinculados à mesma empresa.
4. Definir matriz de permissões por módulo e ação; aplicar no front-end e nas políticas/RPCs do banco.
5. Impedir desativação ou rebaixamento do último administrador no banco.
6. Executar testes de acesso autorizado e negado com contas reais.
