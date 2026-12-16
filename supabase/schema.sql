-- Execute uma única vez no SQL Editor do Supabase (projeto novo)
create table companies(id uuid primary key default gen_random_uuid(), name text not null, cnpj text unique,
 slug text not null unique check(slug ~ '^[a-z0-9-]+$' and slug not in('admin','escala','login')),
 color text not null default '#1f4e79' check(color ~ '^#[0-9a-fA-F]{6}$'), logo_path text);
create table admins(user_id uuid primary key references auth.users on delete cascade, email text not null);
create table employees(id uuid primary key default gen_random_uuid(), company_id uuid not null references companies on delete restrict,
 name text not null, email text not null unique check(email=lower(email) and email ~ '^[^@\s]+@opcaonet\.com\.br$'),
 code text not null unique, active boolean not null default true);
create table notices(id uuid primary key default gen_random_uuid(), company_id uuid references companies on delete restrict, -- null = todas
 title text not null, body text not null, link text check(link ~* '^https?://'), important boolean not null default false,
 publish_at timestamptz not null default now(), expires_at timestamptz check(expires_at>publish_at));
create table imports(id uuid primary key default gen_random_uuid(), file_name text not null, week_start date not null,
 row_count int not null, created_by uuid references auth.users on delete set null, created_at timestamptz default now());
create table shifts(employee_id uuid references employees on delete cascade, day date, start_time time, end_time time,
 break_start time, break_end time, is_off boolean not null default false, note text,
 import_id uuid references imports, primary key(employee_id,day));
create index on employees(company_id); create index on notices(company_id,publish_at desc); create index on shifts(day);

create function is_admin() returns boolean language sql stable security definer set search_path=public as
$$ select exists(select 1 from admins where user_id=auth.uid()) $$;
-- vínculo conta <-> funcionário: e-mail confirmado e cadastro ativo
create function my_employee() returns uuid language sql stable security definer set search_path=public as
$$ select e.id from employees e join auth.users u on lower(u.email)=e.email
   where u.id=auth.uid() and u.email_confirmed_at is not null and e.active $$;
create function my_company() returns uuid language sql stable security definer set search_path=public as
$$ select company_id from employees where id=my_employee() $$;
-- única informação disponível sem login: identidade visual
create function branding(p_slug text) returns table(name text,color text,logo_path text)
 language sql stable security definer set search_path=public as
$$ select name,color,logo_path from companies where slug=p_slug $$;

do $$ declare t text; begin
 foreach t in array array['companies','admins','employees','notices','imports','shifts'] loop
  execute format('alter table %I enable row level security',t);
  execute format('revoke all on %I from anon',t);
  execute format('create policy adm on %I for all to authenticated using(is_admin()) with check(is_admin())',t);
 end loop; end $$;
create policy own on companies for select to authenticated using(id=my_company());
create policy own on employees for select to authenticated using(id=my_employee());
create policy own on shifts for select to authenticated using(employee_id=my_employee());
create policy own on notices for select to authenticated using(
 my_employee() is not null and (company_id is null or company_id=my_company())
 and publish_at<=now() and (expires_at is null or expires_at>now()));

-- administradores: no máximo 4
create function limit_admins() returns trigger language plpgsql as $$ begin
 lock table admins in exclusive mode;
 if (select count(*) from admins)>=4 then raise exception 'Limite de 4 administradores'; end if; return new; end $$;
create trigger t before insert on admins for each row execute function limit_admins();
create function add_admin(p_email text) returns void language plpgsql security definer set search_path=public as $$
begin if not is_admin() then raise exception 'Acesso negado'; end if;
 insert into admins select id,email from auth.users where lower(email)=lower(p_email) and email_confirmed_at is not null;
 if not found then raise exception 'Crie antes o usuário em Authentication'; end if; end $$;
create function remove_admin(p_id uuid) returns void language plpgsql security definer set search_path=public as $$
begin if not is_admin() or p_id=auth.uid() then raise exception 'Operação não permitida'; end if;
 delete from admins where user_id=p_id; end $$;
revoke insert,update,delete on admins from authenticated;

-- importação atômica e validada
create function import_schedule(p_week date,p_file text,p_rows jsonb,p_replace boolean) returns int
 language plpgsql security definer set search_path=public as $$
declare v uuid; n int:=jsonb_array_length(p_rows);
begin
 if not is_admin() then raise exception 'Acesso negado'; end if;
 if extract(isodow from p_week)<>1 then raise exception 'A semana deve começar na segunda'; end if;
 if n=0 or n>5000 then raise exception 'Quantidade de linhas inválida'; end if;
 if exists(select 1 from jsonb_to_recordset(p_rows) r(day date) where day is null or day<p_week or day>p_week+6)
   then raise exception 'Data fora da semana'; end if;
 if exists(select 1 from jsonb_to_recordset(p_rows) r(is_off bool,start_time time,end_time time)
   where not is_off and (start_time is null or end_time is null)) then raise exception 'Horário ausente'; end if;
 if not p_replace and exists(select 1 from shifts s join jsonb_to_recordset(p_rows) r(employee_id uuid)
   using(employee_id) where s.day between p_week and p_week+6) then raise exception 'JA_EXISTE'; end if;
 delete from shifts where day between p_week and p_week+6
   and employee_id in(select employee_id from jsonb_to_recordset(p_rows) r(employee_id uuid));
 insert into imports(file_name,week_start,row_count,created_by) values(p_file,p_week,n,auth.uid()) returning id into v;
 insert into shifts select employee_id,day,start_time,end_time,break_start,break_end,is_off,note,v
  from jsonb_to_recordset(p_rows) r(employee_id uuid,day date,start_time time,end_time time,break_start time,break_end time,is_off bool,note text);
 return n; end $$;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('logos','logos',true,2097152,array['image/png','image/jpeg','image/webp']);
create policy logos_adm on storage.objects for all to authenticated
 using(bucket_id='logos' and is_admin()) with check(bucket_id='logos' and is_admin());
