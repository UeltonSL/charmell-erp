# Etapa 1 — Fundação da aplicação

## Tecnologias

- React e TypeScript
- Vite
- Tailwind CSS
- Supabase Auth e PostgreSQL
- Lucide React

## Escopo inicial

- Estrutura inicial executável.
- Tela de login conectável ao Supabase Auth.
- Navegação lateral responsiva.
- Visão geral inicial.
- Áreas dos módulos identificadas como em construção.

## Configuração local

1. Instalar Node.js na versão compatível com o projeto.
2. Clonar o repositório.
3. Executar npm install.
4. Copiar .env.example para .env.local.
5. Preencher VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY com os dados do projeto de desenvolvimento.
6. Executar npm run dev.
7. Validar com npm run typecheck e npm run build.

Sem as variáveis do Supabase, a aplicação deve informar a ausência de configuração, sem simular autenticação.

## Critérios de aceite

- [ ] Dependências instalam sem erros.
- [ ] TypeScript e build passam.
- [ ] Layout funciona em desktop e celular.
- [ ] Navegação entre módulos funciona.
- [ ] Login autentica usuário real no Supabase.
- [ ] Logout encerra a sessão.
- [ ] Nenhum indicador fictício é apresentado como dado real.

A etapa só deve ser considerada concluída após os testes em ambiente Supabase de desenvolvimento.
