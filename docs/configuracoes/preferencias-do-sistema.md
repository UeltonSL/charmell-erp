# Preferências do sistema

## Estado da implementação

- Tabela `public.company_settings` criada no Supabase pela migração `20261208030930_company_system_preferences`.
- RLS habilitado; membros ativos da empresa podem consultar as preferências, mas somente Administradores podem inserir ou alterar.
- Acesso à Data API concedido explicitamente ao papel `authenticated` para SELECT, INSERT e UPDATE.
- Índice parcial em `updated_by` para apoiar a integridade da chave estrangeira e as operações de manutenção de usuários.
- Interface em `src/modules/SystemPreferencesSettings.tsx`, integrada em Configurações.
- Integração de tema, data e alertas operacionais em `src/App.tsx`.
- Estilos dos temas em `src/styles.css`.
- **Ainda aguarda validação funcional do usuário.**

## Preferências disponíveis

### Regional e formatos

| Preferência | Configuração |
|---|---|
| Idioma | Português (Brasil), único idioma disponibilizado até existir tradução integral |
| Moeda operacional | Real brasileiro (BRL), mantido para não reinterpretar valores já registrados |
| Fuso horário | Brasília, Manaus, Rio Branco ou Fernando de Noronha |
| Data | DD/MM/AAAA ou AAAA-MM-DD |
| Números | 1.234,56 ou 1,234.56 |

Idioma e moeda aparecem bloqueados por enquanto: habilitar outros valores antes da internacionalização e da adaptação dos cálculos/relatórios poderia produzir uma interface parcialmente traduzida ou valores financeiros inconsistentes.

### Alertas operacionais

- Antecedência de vencimento: 7, 15, 30, 45 ou 60 dias.
- Alerta de estoque mínimo: pode ser ativado/desativado.
- O indicador no menu Estoque usa o prazo configurado e respeita a opção de alerta de estoque mínimo.
- Lotes vencidos com saldo permanecem como alerta crítico.

### Aparência

- Tema claro.
- Tema escuro.
- A escolha é armazenada por empresa e aplicada ao ambiente depois de salvar e também ao entrar novamente no sistema.

## Segurança e persistência

A tabela tem uma linha por empresa, identificada por `company_id`. A política SELECT usa `private.is_company_member(company_id)`; as políticas INSERT e UPDATE usam `private.is_company_admin(company_id)`. O usuário autenticado pode consultar as preferências da empresa à qual pertence, mas apenas Administrador pode alterá-las.

A tabela não concede DELETE ao papel `authenticated`. Os valores permitidos são limitados por constraints no banco, além das validações da interface.

## Limites conhecidos / próximos ajustes

- Idioma e moeda continuam fixos em Português (Brasil) e BRL até que todos os módulos suportem internacionalização.
- O formato numérico está persistido; a aplicação dos formatadores em todos os módulos deve ser feita de forma transversal, sem alterar valores armazenados.
- O fuso horário e formato de data já afetam a data do cabeçalho e a avaliação do prazo dos alertas de validade; outros módulos que exibem datas precisam ser revisados para adotar o padrão.
- A preferência de alerta de estoque mínimo controla o indicador do menu; outros pontos de notificação devem adotar a mesma configuração.
- Executar testes com um Administrador e um usuário não administrador para confirmar gravação, leitura, bloqueio de edição e persistência após novo login.
