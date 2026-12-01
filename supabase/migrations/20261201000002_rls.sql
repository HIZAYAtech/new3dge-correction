-- Outil de correction New3dge — Étape 1 : droits et règles d'accès (RLS)
-- Principe : seul un email présent et actif dans profs peut lire ou écrire.

-- ---------------------------------------------------------------------------
-- Droits de base : rien pour anon (non connecté), RLS filtre authenticated.
-- ---------------------------------------------------------------------------
revoke all on table
  public.profs, public.eleves, public.grilles, public.exercices,
  public.evaluations, public.annotations, public.commentaires_video
from anon;

-- Tables créées plus tard (étapes suivantes) : pas de droits anon par défaut non plus.
alter default privileges for role postgres in schema public revoke all on tables from anon;

grant select, insert, update, delete on table
  public.profs, public.eleves, public.grilles, public.exercices,
  public.evaluations, public.annotations, public.commentaires_video
to authenticated;

-- Fonctions : seule prof_autorise est appelable sans être connecté.
revoke execute on function public.current_prof_id()  from public, anon;
revoke execute on function public.is_superviseur()   from public, anon;
grant  execute on function public.current_prof_id()  to authenticated;
grant  execute on function public.is_superviseur()   to authenticated;

revoke execute on function public.prof_autorise(text) from public;
grant  execute on function public.prof_autorise(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Activation RLS
-- ---------------------------------------------------------------------------
alter table public.profs              enable row level security;
alter table public.eleves             enable row level security;
alter table public.grilles            enable row level security;
alter table public.exercices          enable row level security;
alter table public.evaluations        enable row level security;
alter table public.annotations        enable row level security;
alter table public.commentaires_video enable row level security;

-- ---------------------------------------------------------------------------
-- Référentiels (profs, eleves, grilles, exercices) :
-- lecture par tout prof actif, écriture par le superviseur.
-- ---------------------------------------------------------------------------
create policy "profs: lecture prof actif" on public.profs
  for select to authenticated using (public.current_prof_id() is not null);
create policy "profs: ecriture superviseur" on public.profs
  for all to authenticated using (public.is_superviseur()) with check (public.is_superviseur());

create policy "eleves: lecture prof actif" on public.eleves
  for select to authenticated using (public.current_prof_id() is not null);
create policy "eleves: ecriture superviseur" on public.eleves
  for all to authenticated using (public.is_superviseur()) with check (public.is_superviseur());

create policy "grilles: lecture prof actif" on public.grilles
  for select to authenticated using (public.current_prof_id() is not null);
create policy "grilles: ecriture superviseur" on public.grilles
  for all to authenticated using (public.is_superviseur()) with check (public.is_superviseur());

create policy "exercices: lecture prof actif" on public.exercices
  for select to authenticated using (public.current_prof_id() is not null);
create policy "exercices: ecriture superviseur" on public.exercices
  for all to authenticated using (public.is_superviseur()) with check (public.is_superviseur());

-- ---------------------------------------------------------------------------
-- evaluations : tout prof actif lit, note et corrige.
-- Le trigger force prof_id = prof connecté ; le WITH CHECK le vérifie.
-- ---------------------------------------------------------------------------
create policy "evaluations: lecture prof actif" on public.evaluations
  for select to authenticated using (public.current_prof_id() is not null);
create policy "evaluations: creation prof actif" on public.evaluations
  for insert to authenticated with check (prof_id = public.current_prof_id());
create policy "evaluations: correction prof actif" on public.evaluations
  for update to authenticated
  using (public.current_prof_id() is not null)
  with check (prof_id = public.current_prof_id());
create policy "evaluations: suppression prof actif" on public.evaluations
  for delete to authenticated using (public.current_prof_id() is not null);

-- ---------------------------------------------------------------------------
-- annotations et commentaires_video : tout prof actif lit ;
-- chacun ne crée, modifie et supprime que les siens.
-- ---------------------------------------------------------------------------
create policy "annotations: lecture prof actif" on public.annotations
  for select to authenticated using (public.current_prof_id() is not null);
create policy "annotations: creation par soi" on public.annotations
  for insert to authenticated with check (prof_id = public.current_prof_id());
create policy "annotations: modification des siennes" on public.annotations
  for update to authenticated
  using (prof_id = public.current_prof_id())
  with check (prof_id = public.current_prof_id());
create policy "annotations: suppression des siennes" on public.annotations
  for delete to authenticated using (prof_id = public.current_prof_id());

create policy "commentaires_video: lecture prof actif" on public.commentaires_video
  for select to authenticated using (public.current_prof_id() is not null);
create policy "commentaires_video: creation par soi" on public.commentaires_video
  for insert to authenticated with check (prof_id = public.current_prof_id());
create policy "commentaires_video: modification des siens" on public.commentaires_video
  for update to authenticated
  using (prof_id = public.current_prof_id())
  with check (prof_id = public.current_prof_id());
create policy "commentaires_video: suppression des siens" on public.commentaires_video
  for delete to authenticated using (prof_id = public.current_prof_id());
