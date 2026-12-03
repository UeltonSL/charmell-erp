# Etapa 1 — Fundação da aplicação

## Stack
- React + TypeScript
- Vite
- Tailwind CSS
- Supabase Auth e PostgreSQL
- Lucide React para ícones

## Escopo desta entrega
- Estrutura inicial executável.
- Tela de login conectável ao Supabase Auth.
- Navegação lateral responsiva.
- Dashboard inicial sem dados fictícios.
- Áreas dos módulos identificadas como em construção.

## Configuração local
1. Instale Node.js LTS.
2. Clone o repositório.
3. Execute `npm install`.
4. Copie `.env.example` para `.env.local`.
5. Preencha `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` com os dados do projeto Supabase.
6. Execute `npm run dev`.
7. Valide a compilação com `npm run build`.

Sem as variáveis do Supabase, o sistema mostra uma mensagem de configuração e não simula autenticação.

## Critérios de aceite
- [ ] Dependências instalam sem erros.
- [ ] TypeScript e build passam.
- [ ] Layout funciona em desktop e celular.
- [ ] Navegação entre módulos funciona.
- [ ] Login autentica usuário real no Supabase.
- [ ] Logout encerra a sessão.
- [ ] Nenhum indicador fictício é apresentado como dado real.

A etapa só deve ser considerada concluída após os testes acima, incluindo autenticação em um projeto Supabase de desenvolvimento.