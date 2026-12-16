# Avisos Board
Site estático (`public/`) + Supabase (dados, Auth, Storage, RLS) + uma função Netlify (convites).

## 1. Supabase
1. Crie um projeto e execute `supabase/schema.sql` no SQL Editor.
2. Authentication > Sign In / Providers: **desative o cadastro público** (Allow new users to sign up) e mantenha a confirmação de e-mail.
3. Authentication > URL Configuration: Site URL `https://avisosboard.netlify.app`; Redirect URL `https://avisosboard.netlify.app/login`.
4. Configure um SMTP próprio (Authentication > Emails). O SMTP padrão é muito limitado para convites.
5. Authentication > Users > Add user (com "Auto confirm"): crie o seu usuário e rode:
   `insert into admins select id,email from auth.users where email='SEU_EMAIL';`
6. Crie os outros 3 usuários da mesma forma e adicione-os pelo painel.

## 2. GitHub e Netlify
1. `git init && git add . && git commit -m "Avisos Board" && git branch -M main`, adicione o remoto e faça `git push`.
2. No Netlify, importe o repositório e defina o nome do site `avisosboard`.
3. Em Environment variables: `SUPABASE_URL`, `SUPABASE_ANON_KEY` (chave anon/publishable) e `SUPABASE_SERVICE_ROLE_KEY` (secreta, usada só pela função). Faça o deploy.

Local: `npm install`, depois `npx netlify-cli dev` com um `.env` baseado no `.env.example`.

## 3. Uso
Cadastre as empresas (logos em `logos/`), os funcionários, clique em **Convidar** e importe a escala.

Cores sugeridas a partir das logos (ajuste como preferir):
CONEXÃO #3f8a0a · DIGITAL #0c84cc · ESCRITÓRIO #846c3c · ESTRATÉGIA #0c6c6c · FECHOU #0c6ce4 · INFONAVI #0c2454 · NATIVA #5424cc · OPÇÃO #0c3c84 · PRONTA SERVIÇOS #d63a2f · SOS #0a8a0a · USONET #4f8a0a

## Planilha
Primeira aba, cabeçalhos: `matricula, email, data, entrada, saida, intervalo_inicio, intervalo_fim, folga, observacao`.
Informe matrícula ou e-mail; data DD/MM/AAAA; horas HH:MM; folga = `sim`. Uma linha por funcionário por dia.

## Teste de segurança antes de usar
Com dois funcionários de empresas diferentes: entre como A e abra o mural de B (deve negar); no console,
`await db.from('shifts').select()` deve retornar só a escala de A; `await db.from('notices').insert({title:'x',body:'x'})` deve falhar.
Desative A e confirme que os dados deixam de aparecer.
