-- Outil de correction New3dge — Compte prof de test permanent.
-- Simple prof, désactivable (actif = false), jamais supprimé. Il n'écrit que sur l'élève TEST,
-- et ses notes sont ignorées par Promo et par l'export. Le compte n'est pas dans ce dépôt public.
alter table public.profs add column compte_test boolean not null default false;
alter table public.profs add constraint profs_test_simple_prof check (not compte_test or role = 'prof');

create function public.profs_garder_compte_test()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Le compte de test ne se supprime pas : passe actif à false pour le désactiver.';
end
$$;
create trigger profs_garder_compte_test
  before delete on public.profs
  for each row when (old.compte_test) execute function public.profs_garder_compte_test();

-- Vrai si le prof connecté peut écrire sur cet élève.
create function public.ecriture_permise(p_eleve uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select not exists (select 1 from public.profs p where p.id = public.current_prof_id() and p.compte_test)
      or exists (select 1 from public.eleves e where e.id = p_eleve and e.nom = 'TEST')
$$;
revoke execute on function public.ecriture_permise(uuid) from public, anon;
grant  execute on function public.ecriture_permise(uuid) to authenticated;

-- Règles restrictives : elles s'ajoutent aux règles existantes, sans en élargir aucune.
do $$
declare t text;
begin
  foreach t in array array['evaluations', 'annotations', 'calques', 'commentaires_video'] loop
    execute format('create policy "%s: compte de test, creation" on public.%I as restrictive for insert to authenticated with check (public.ecriture_permise(eleve_id))', t, t);
    execute format('create policy "%s: compte de test, modification" on public.%I as restrictive for update to authenticated using (public.ecriture_permise(eleve_id)) with check (public.ecriture_permise(eleve_id))', t, t);
    execute format('create policy "%s: compte de test, suppression" on public.%I as restrictive for delete to authenticated using (public.ecriture_permise(eleve_id))', t, t);
  end loop;
end
$$;
