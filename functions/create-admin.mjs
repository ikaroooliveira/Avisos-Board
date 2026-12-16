import { createClient } from '@supabase/supabase-js';
export default async (req) => {
  const { SUPABASE_URL: url, SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: secret } = process.env;
  if (req.method !== 'POST') return new Response('', { status: 405 });
  const user = createClient(url, anon, { global: { headers: { Authorization: req.headers.get('authorization') || '' } } });
  const { data: ok } = await user.rpc('is_admin');
  if (ok !== true) return new Response('Acesso negado', { status: 403 });

  const { email, password } = await req.json();
  if (!email || !password || password.length < 8) return new Response('Use uma senha com 8 caracteres ou mais', { status: 400 });
  const service = createClient(url, secret);
  const created = await service.auth.admin.createUser({ email, password, email_confirm: true });
  if (created.error && created.error.code !== 'email_exists') return new Response(created.error.message, { status: 400 });

  const { error } = await user.rpc('add_admin', { p_email: email }); // mantém o limite de 4
  if (error) {
    if (created.data.user) await service.auth.admin.deleteUser(created.data.user.id);
    return new Response(error.message, { status: 400 });
  }
  return new Response(created.error ? 'Usuário já existia e virou administrador (senha mantida)' : 'Administrador criado');
};
