begin;
create schema acervo_private;
revoke all on schema acervo_private from public, anon, authenticated;

create table acervo_private.config (
  singleton boolean primary key default true check(singleton),
  owner_id uuid not null,
  started timestamptz not null default now()
);
insert into acervo_private.config(owner_id)
values ((select id from auth.users where email='admin@acervo.app' and email_confirmed_at is not null));

alter table acervo_private.config enable row level security;
revoke all on all tables in schema acervo_private from public,anon,authenticated;

create function public.acervo_session() returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select from auth.sessions s where s.user_id=auth.uid()
    and s.id=(auth.jwt()->>'session_id')::uuid)
$$;

create function public.acervo_admin() returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select from acervo_private.config c join auth.sessions s on s.user_id=c.owner_id
    where c.owner_id=auth.uid() and s.id=(auth.jwt()->>'session_id')::uuid)
$$;

revoke execute on function public.acervo_session(), public.acervo_admin() from public, anon;
grant execute on function public.acervo_session(), public.acervo_admin() to authenticated;
notify pgrst, 'reload schema';
commit;
