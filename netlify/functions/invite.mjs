import { createClient } from '@supabase/supabase-js';
export default async (req) => {
  const { SUPABASE_URL: url, SUPABASE_ANON_KEY: anon, SUPABASE_SERVICE_ROLE_KEY: secret, URL: site } = process.env;
  if (req.method !== 'POST') return new Response('', { status: 405 });
  const user = createClient(url, anon, { global: { headers: { Authorization: req.headers.get('authorization') || '' } } });
  const { data: ok } = await user.rpc('is_admin');
  if (ok !== true) return new Response('Acesso negado', { status: 403 });
  const { email } = await req.json();
  const { data: emp } = await user.from('employees').select('email').eq('email', email).eq('active', true).maybeSingle();
  if (!emp) return new Response('Funcionário não cadastrado ou inativo', { status: 400 });
  const { error } = await createClient(url, secret).auth.admin.inviteUserByEmail(emp.email, { redirectTo: `${site}/login` });
  return new Response(error ? error.message : 'Convite enviado', { status: error ? 400 : 200 });
};
