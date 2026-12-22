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

create table acervo_private.events (
  id bigint generated always as identity primary key,
  reader uuid not null,
  kind text not null check(kind in ('Cadastro','Login','Sessão iniciada','Entrada automática','Sessão encerrada')),
  stamp timestamptz not null default now()
);
create index on acervo_private.events(reader,stamp desc,id desc);
create index on acervo_private.events(kind,stamp);
create table acervo_private.presence (
  reader uuid not null, sid uuid primary key,
  seen timestamptz not null, active_at timestamptz, resumed timestamptz, ended boolean not null default false
);
create index on acervo_private.presence(reader,seen desc);
alter table acervo_private.config enable row level security;
alter table acervo_private.events enable row level security;
alter table acervo_private.presence enable row level security;
revoke all on all tables in schema acervo_private from public,anon,authenticated;

create function public.acervo_session() returns boolean
language sql stable security definer set search_path='' as $
  select exists(select from auth.sessions s where s.user_id=auth.uid()
    and s.id=(auth.jwt()->>'session_id')::uuid)
$;

create function public.acervo_admin() returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select from acervo_private.config c join auth.sessions s on s.user_id=c.owner_id
    where c.owner_id=auth.uid() and s.id=(auth.jwt()->>'session_id')::uuid)
$$;

create function acervo_private.record_session() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_table_name='users' then
    insert into acervo_private.events(reader,kind) values(new.id,'Cadastro');
  elsif tg_op='INSERT' then
    insert into acervo_private.events(reader,kind) values(new.user_id,'Sessão iniciada');
    if not exists(select from acervo_private.events where reader=new.user_id and kind='Cadastro' and stamp=now()) then
      insert into acervo_private.events(reader,kind) values(new.user_id,'Login');
    end if;
  else
    update acervo_private.presence set ended=true where sid=old.id;
    insert into acervo_private.events(reader,kind) values(old.user_id,'Sessão encerrada');
  end if;
  return null;
end $$;
create trigger acervo_registration after insert on auth.users for each row execute function acervo_private.record_session();
create trigger acervo_session after insert or delete on auth.sessions for each row execute function acervo_private.record_session();

create function public.acervo_beat(interaction boolean, automatic boolean) returns void
language plpgsql security definer set search_path='' as $$
declare
  u uuid := auth.uid();
  k uuid := (auth.jwt()->>'session_id')::uuid;
  last_resume timestamptz;
begin
  if not exists(select from auth.sessions where id=k and user_id=u) then raise insufficient_privilege; end if;
  insert into acervo_private.presence(reader,sid,seen) values(u,k,now()) on conflict do nothing;
  select resumed into last_resume from acervo_private.presence where sid=k for update;
  if automatic and (last_resume is null or last_resume < now()-interval '5 minutes') then
    insert into acervo_private.events(reader,kind) values(u,'Entrada automática');
    last_resume := now();
  end if;
  update acervo_private.presence set seen=now(),resumed=last_resume,
    active_at=case when interaction or active_at is null then now() else active_at end where sid=k;
end $$;

create view acervo_private.readers as
with p as (
  select reader,max(seen) filter(where not ended) seen,max(active_at) active,
    max(active_at) filter(where not ended) recent from acervo_private.presence group by reader
), l as (
  select reader,min(stamp) first_login,max(stamp) last_login,count(*) logins
  from acervo_private.events where kind='Login' group by reader
)
select u.id, left(coalesce(to_jsonb(f)->>'social_name',to_jsonb(f)->>'name',u.raw_user_meta_data->>'social_name'),60) as name,
  left(split_part(u.email,'.acervo@',1),40) as login,
  u.created_at created,l.first_login,coalesce(l.last_login,u.last_sign_in_at) last_login,
  coalesce(l.logins,0) logins,p.active,
  case when p.seen is null or p.seen<now()-interval '5 minutes' then 'Offline'
    when p.recent>=now()-interval '1 minute' then 'Online' else 'Inativo' end status
from auth.users u left join public.profiles f on f.id=u.id
left join p on p.reader=u.id left join l on l.reader=u.id
where u.email like '%.acervo@gmail.com' and u.id<>(select owner_id from acervo_private.config);

create function public.acervo_panel(q text default '', state text default '', period integer default 0,
  ordering text default 'created', page_no integer default 0, person uuid default null,
  history_page integer default 0) returns jsonb
language plpgsql security definer set search_path='' set timezone='America/Recife' as $$
declare result jsonb;
begin
  if not public.acervo_admin() then raise insufficient_privilege; end if;
  with r as materialized (select * from acervo_private.readers),
  filtered as (select * from r where (state='' or status=state)
    and (period=0 or created::date>=current_date-period+1)
    and position(lower(left(q,80)) in lower(concat_ws(' ',name,login)))>0),
  rows_page as (select * from filtered order by
    case when ordering='login' then login end,
    case when ordering='active' then active end desc nulls last,
    case when ordering='count' then logins end desc,
    created desc,id limit 15 offset least(1000000,greatest(0,page_no))*15),
  events as (select e.stamp,e.kind,r.login,e.id from acervo_private.events e join r on r.id=e.reader
    where person is null or r.id=person order by stamp desc,e.id desc limit 21 offset least(1000000,greatest(0,history_page))*20),
  hours as (select stamp::date d,extract(hour from stamp)::int h,count(*) n
    from acervo_private.events e join r on r.id=e.reader where kind='Login' and stamp>=current_date-29 group by 1,2),
  days as (select current_date-i d,(select count(*) from r where created::date=current_date-i) joined,
    (select count(*) from r where created::date<=current_date-i) total,
    (select coalesce(sum(n),0) from hours where d=current_date-i) logins
    from generate_series(0,29) i)
  select jsonb_build_object('started',(select started from acervo_private.config),
    'startedDay',(select started::date from acervo_private.config),'today',current_date,'days',(select jsonb_agg(days order by d) from days),
    'hours',(select jsonb_agg(hours) from hours),
    'counts',(select jsonb_object_agg(status,n) from (select status,count(*) n from r group by status) t),
    'size',(select count(*) from filtered),'rows',(select jsonb_agg(rows_page) from rows_page),
    'profile',(select to_jsonb(r) from r where id=person),
    'events',(select jsonb_agg(events order by stamp desc,id desc) from events)) into result;
  return result;
end $$;

revoke all on all tables in schema acervo_private from public,anon,authenticated;
revoke execute on function public.acervo_session(),public.acervo_admin(),public.acervo_beat(boolean,boolean),
 public.acervo_panel(text,text,integer,text,integer,uuid,integer) from public,anon;
grant execute on function public.acervo_session(),public.acervo_admin(),public.acervo_beat(boolean,boolean),
 public.acervo_panel(text,text,integer,text,integer,uuid,integer) to authenticated;
alter table public.posts enable row level security;
create policy acervo_owner_insert on public.posts as restrictive for insert to authenticated with check(public.acervo_admin());
create policy acervo_owner_update on public.posts as restrictive for update to authenticated using(public.acervo_admin()) with check(public.acervo_admin());
create policy acervo_owner_delete on public.posts as restrictive for delete to authenticated using(public.acervo_admin());
-- Private rows stay scoped to their owner. Existing public card views remain separate.
alter table public.profiles enable row level security;
alter table public.saves enable row level security;
create policy acervo_private_profiles on public.profiles as restrictive for all to anon, authenticated
  using(id=auth.uid()) with check(id=auth.uid());
create policy acervo_private_saves on public.saves as restrictive for all to anon, authenticated
  using(user_id=auth.uid()) with check(user_id=auth.uid());
commit;