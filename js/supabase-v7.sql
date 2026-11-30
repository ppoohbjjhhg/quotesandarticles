-- Cole no Supabase SQL Editor e execute para restringir publicacoes ao administrador.

drop policy if exists "leitor cria propria publicacao" on public.posts;
drop policy if exists "leitor edita propria publicacao" on public.posts;
drop policy if exists "leitor apaga propria publicacao" on public.posts;
drop policy if exists "admin edita" on public.posts;
drop policy if exists "admin cria publicacao" on public.posts;
drop policy if exists "admin edita publicacao" on public.posts;
drop policy if exists "admin apaga publicacao" on public.posts;

create policy "admin cria publicacao" on public.posts
  for insert to authenticated
  with check ((auth.jwt() ->> 'email') = 'admin@acervo.app');

create policy "admin edita publicacao" on public.posts
  for update to authenticated
  using ((auth.jwt() ->> 'email') = 'admin@acervo.app')
  with check ((auth.jwt() ->> 'email') = 'admin@acervo.app');

create policy "admin apaga publicacao" on public.posts
  for delete to authenticated
  using ((auth.jwt() ->> 'email') = 'admin@acervo.app');

revoke insert, update, delete on public.posts from anon, authenticated;
grant insert, update, delete on public.posts to authenticated;