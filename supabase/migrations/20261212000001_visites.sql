-- Outil de correction New3dge — Écran d'accueil : date de dernière visite, par prof et par exercice.
-- Seule donnée ajoutée par l'accueil. Elle sert à compter les nouveaux dépôts depuis la dernière
-- visite. Une visite = l'écran Promo ou Élève ouvert sur cet exercice.

create table public.visites (
  prof_id     uuid not null references public.profs (id)     on delete cascade,
  exercice_id uuid not null references public.exercices (id) on delete cascade,
  vu_le       timestamptz not null default now(),
  primary key (prof_id, exercice_id)
);
alter table public.visites enable row level security;
revoke all on table public.visites from anon, authenticated;
grant select on table public.visites to authenticated;
create policy "visites: les siennes" on public.visites
  for select to authenticated using (prof_id = public.current_prof_id());

-- Note la visite du prof connecté (rien s'il n'est pas un prof actif).
create function public.noter_visite(p_exercice uuid)
returns void
language sql security definer
set search_path = ''
as $$
  insert into public.visites (prof_id, exercice_id)
  select public.current_prof_id(), p_exercice
  where public.current_prof_id() is not null
  on conflict (prof_id, exercice_id) do update set vu_le = now()
$$;
revoke execute on function public.noter_visite(uuid) from public, anon;
grant  execute on function public.noter_visite(uuid) to authenticated;
