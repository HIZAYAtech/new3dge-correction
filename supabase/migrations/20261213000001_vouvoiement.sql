-- Outil de correction New3dge — Jamais de tutoiement : messages de la base au vouvoiement.
-- Mêmes règles qu'avant (20261210000001_profs.sql, 20261209000004_compte_test.sql), seuls les textes changent.

create or replace function public.profs_garde_fous()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  new.prenom := btrim(new.prenom);
  new.nom    := btrim(new.nom);
  new.email  := lower(btrim(new.email));
  if tg_op = 'INSERT' then return new; end if;

  if old.id = public.current_prof_id() then
    if not new.actif           then raise exception 'Vous ne pouvez pas désactiver votre propre compte.'; end if;
    if new.role <> old.role    then raise exception 'Vous ne pouvez pas changer votre propre rôle.'; end if;
    if new.email <> old.email  then raise exception 'Vous ne pouvez pas changer votre propre email.'; end if;
  end if;

  if old.actif and old.role = 'superviseur' and not (new.actif and new.role = 'superviseur') then
    -- Un seul retrait à la fois : deux superviseurs ne peuvent pas se retirer l'un l'autre.
    perform pg_advisory_xact_lock(hashtext('profs:superviseurs'));
    if not exists (select 1 from public.profs p where p.id <> old.id and p.actif and p.role = 'superviseur') then
      raise exception 'Il faut garder au moins un superviseur actif.';
    end if;
  end if;
  return new;
end
$$;

create or replace function public.profs_garder_compte_test()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Le compte de test ne se supprime pas : mettre actif à false pour le désactiver.';
end
$$;
