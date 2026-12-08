-- Outil de correction New3dge — Étape 7a : gestion des profs par le superviseur.
--  1. prénom séparé, exercices assignés ; jamais de suppression d'un prof ;
--  2. un prof ne note que ses exercices assignés (le superviseur note partout) ;
--  3. garde-fous : soi-même, dernier superviseur ; sessions révoquées ;
--  4. fonctions de l'écran Profs ; hook qui refuse la connexion d'un prof désactivé.

-- ---------------------------------------------------------------------------
-- 1. Profs et exercices assignés
-- ---------------------------------------------------------------------------
alter table public.profs add column prenom text not null default '';
update public.profs
   set prenom = split_part(nom, ' ', 1), nom = btrim(substr(nom, position(' ' in nom) + 1))
 where position(' ' in nom) > 0;
alter table public.profs
  add constraint profs_nom_rempli   check (nom <> ''),
  add constraint profs_email_format check (email ~ '^[^\s@]+@[^\s@]+\.[^\s@]+$'),
  add constraint profs_test_sans_mail check (not compte_test or email like '%.invalid');

-- Écriture : superviseur, colonnes utiles seulement (jamais compte_test), aucune suppression.
revoke all on table public.profs from anon, authenticated;
grant select on table public.profs to authenticated;
grant insert (prenom, nom, email, role) on table public.profs to authenticated;
grant update (prenom, nom, email, role, actif) on table public.profs to authenticated;
drop policy "profs: ecriture superviseur" on public.profs;
create policy "profs: ajout superviseur" on public.profs
  for insert to authenticated with check (public.is_superviseur());
create policy "profs: modification superviseur" on public.profs
  for update to authenticated using (public.is_superviseur()) with check (public.is_superviseur());

create table public.prof_exercices (
  prof_id     uuid not null references public.profs (id)     on delete cascade,
  exercice_id uuid not null references public.exercices (id) on delete cascade,
  primary key (prof_id, exercice_id)
);
alter table public.prof_exercices enable row level security;
revoke all on table public.prof_exercices from anon, authenticated;
grant select, insert, delete on table public.prof_exercices to authenticated;
create policy "prof_exercices: superviseur" on public.prof_exercices
  for all to authenticated using (public.is_superviseur()) with check (public.is_superviseur());

-- ---------------------------------------------------------------------------
-- 2. Noter (grille et commentaire général) : exercices assignés seulement.
--    Règles restrictives : elles s'ajoutent aux règles existantes, sans en élargir aucune.
-- ---------------------------------------------------------------------------
create function public.peut_noter(p_exercice uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select public.is_superviseur() or exists (
    select 1 from public.prof_exercices x
    where x.prof_id = public.current_prof_id() and x.exercice_id = p_exercice
  )
$$;

create policy "evaluations: exercice assigné, creation" on public.evaluations as restrictive
  for insert to authenticated with check (public.peut_noter(exercice_id));
create policy "evaluations: exercice assigné, modification" on public.evaluations as restrictive
  for update to authenticated using (public.peut_noter(exercice_id)) with check (public.peut_noter(exercice_id));
create policy "evaluations: exercice assigné, suppression" on public.evaluations as restrictive
  for delete to authenticated using (public.peut_noter(exercice_id));

-- ---------------------------------------------------------------------------
-- 3. Garde-fous
-- ---------------------------------------------------------------------------
create function public.profs_garde_fous()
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
    if not new.actif           then raise exception 'Tu ne peux pas désactiver ton propre compte.'; end if;
    if new.role <> old.role    then raise exception 'Tu ne peux pas changer ton propre rôle.'; end if;
    if new.email <> old.email  then raise exception 'Tu ne peux pas changer ton propre email.'; end if;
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
create trigger profs_garde_fous
  before insert or update on public.profs
  for each row execute function public.profs_garde_fous();

-- Désactivation ou changement d'email : les sessions ouvertes sont fermées partout.
create function public.profs_fermer_sessions()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  delete from auth.sessions s using auth.users u
   where s.user_id = u.id and lower(u.email) = old.email;
  return null;
end
$$;
create trigger profs_fermer_sessions
  after update on public.profs
  for each row when (old.email <> new.email or (old.actif and not new.actif))
  execute function public.profs_fermer_sessions();

-- ---------------------------------------------------------------------------
-- 4. Fonctions appelées par le site
-- ---------------------------------------------------------------------------
-- Le prof connecté, ou null s'il n'est pas (ou plus) autorisé.
create function public.moi()
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p.id, 'prenom', p.prenom, 'nom', p.nom, 'role', p.role,
    'exercices', coalesce((select jsonb_agg(x.exercice_id) from public.prof_exercices x where x.prof_id = p.id), '[]'))
  from public.profs p where p.id = public.current_prof_id()
$$;

-- Tous les profs, pour l'écran Profs. Dernière connexion : lien ouvert ou session reprise.
create function public.liste_profs()
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if not public.is_superviseur() then
    raise exception 'Réservé au superviseur.' using errcode = '42501';
  end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id, 'prenom', p.prenom, 'nom', p.nom, 'email', p.email, 'role', p.role,
    'actif', p.actif, 'compte_test', p.compte_test,
    'exercices', coalesce((select jsonb_agg(x.exercice_id) from public.prof_exercices x where x.prof_id = p.id), '[]'),
    'derniere_connexion', (
      select greatest(max(u.last_sign_in_at), max(s.refreshed_at at time zone 'UTC'))
      from auth.users u left join auth.sessions s on s.user_id = u.id
      where lower(u.email) = p.email)
  ) order by p.nom, p.prenom), '[]') from public.profs p);
end
$$;

-- Ajoute (p_id null) ou modifie un prof et ses exercices, d'un seul tenant.
-- Sans élévation de droits : les règles d'accès de profs et prof_exercices s'appliquent.
create function public.enregistrer_prof(
  p_id uuid, p_prenom text, p_nom text, p_email text, p_role text, p_exercices uuid[]
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare v_id uuid := p_id;
begin
  if not public.is_superviseur() then
    raise exception 'Réservé au superviseur.' using errcode = '42501';
  end if;
  if btrim(coalesce(p_prenom, '')) = '' or btrim(coalesce(p_nom, '')) = '' then
    raise exception 'Le prénom et le nom sont obligatoires.';
  end if;
  if v_id is null then
    insert into public.profs (prenom, nom, email, role)
    values (p_prenom, p_nom, p_email, p_role) returning id into v_id;
  else
    update public.profs set prenom = p_prenom, nom = p_nom, email = p_email, role = p_role where id = v_id;
    if not found then raise exception 'Prof introuvable.'; end if;
  end if;
  delete from public.prof_exercices where prof_id = v_id and exercice_id <> all (coalesce(p_exercices, '{}'));
  insert into public.prof_exercices (prof_id, exercice_id)
  select v_id, e from unnest(coalesce(p_exercices, '{}')) e
  on conflict do nothing;
  return v_id;
end
$$;

-- Hook Supabase Auth « Customize Access Token » : joué à chaque connexion et à chaque
-- renouvellement de session. Refuse tout email qui n'est pas celui d'un prof actif.
-- Activé dans supabase/config.toml ([auth.hook.custom_access_token]) ; en cas de blocage,
-- voir « Couper le contrôle des connexions » dans le README.
create function public.hook_jeton_prof_actif(event jsonb)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.profs p where p.email = lower(event -> 'claims' ->> 'email') and p.actif) then
    return jsonb_build_object('claims', event -> 'claims');
  end if;
  return jsonb_build_object('error', jsonb_build_object(
    'http_code', 403,
    'message', 'Cet email n''est pas autorisé. Demande au superviseur de t''ajouter.'));
end
$$;

revoke execute on function
  public.peut_noter(uuid), public.moi(), public.liste_profs(),
  public.enregistrer_prof(uuid, text, text, text, text, uuid[]),
  public.profs_garde_fous(), public.profs_fermer_sessions(), public.hook_jeton_prof_actif(jsonb)
from public, anon, authenticated;
grant execute on function
  public.peut_noter(uuid), public.moi(), public.liste_profs(),
  public.enregistrer_prof(uuid, text, text, text, text, uuid[])
to authenticated;
grant execute on function public.hook_jeton_prof_actif(jsonb) to supabase_auth_admin;
