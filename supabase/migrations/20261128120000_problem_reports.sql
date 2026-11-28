-- "Reportar un problema" (supabase/functions/report-problem).
--
-- Cada nota que se manda desde la app queda aquí, y la función abre con ella una issue
-- en GitHub. Si GitHub falla, la nota se guarda igual, con issue_number vacío, y se
-- puede volver a mandar (ver README → "Reportar un problema").
create table if not exists public.problem_reports (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  section text not null,
  text text not null,
  device text not null default '',
  issue_number integer,
  issue_url text,
  created_at timestamptz not null default now()
);

-- Para contar las notas de cada persona en las últimas 24 h (el límite diario).
create index if not exists problem_reports_user_created_idx
  on public.problem_reports (user_id, created_at desc);

-- Solo escribe la función (con la service role). Las admins pueden leerlas todas desde
-- la app o el SQL Editor; nadie más las ve.
alter table public.problem_reports enable row level security;

drop policy if exists "admins read problem reports" on public.problem_reports;
create policy "admins read problem reports" on public.problem_reports
  for select to authenticated
  using (public.is_admin());
