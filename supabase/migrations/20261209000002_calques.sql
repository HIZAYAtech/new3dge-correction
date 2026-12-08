-- Outil de correction New3dge — Étape 6 : calques d'annotation.
-- Un calque appartient à (élève, fichier, exercice, auteur) ; une annotation appartient à un
-- calque, et tient de lui son exercice.
--
-- À APPLIQUER AVANT la mise en ligne : calque_id est d'abord facultatif, l'ancien code continue
-- de fonctionner. Il devient obligatoire dans …_exercice_obligatoire.sql, APRÈS.
create table public.calques (
  id            uuid primary key default gen_random_uuid(),
  drive_file_id text not null,
  eleve_id      uuid not null references public.eleves (id) on delete cascade,
  exercice_id   uuid not null references public.exercices (id) on delete cascade,
  prof_id       uuid not null default public.current_prof_id() references public.profs (id),
  nom           text not null check (char_length(nom) between 1 and 60),
  visible       boolean not null default true,
  opacite       smallint not null default 100 check (opacite between 0 and 100),
  ordre         integer not null default 0,   -- le plus grand est au-dessus
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index calques_fichier_idx on public.calques (drive_file_id, exercice_id);
create trigger calques_updated_at before update on public.calques
  for each row execute function public.set_updated_at();

revoke all on table public.calques from anon;
grant select, insert, update, delete on table public.calques to authenticated;
alter table public.calques enable row level security;
create policy "calques: lecture prof actif" on public.calques
  for select to authenticated using (public.current_prof_id() is not null);
create policy "calques: creation par soi" on public.calques
  for insert to authenticated with check (prof_id = public.current_prof_id());
create policy "calques: modification des siens" on public.calques
  for update to authenticated
  using (prof_id = public.current_prof_id()) with check (prof_id = public.current_prof_id());
create policy "calques: suppression des siens" on public.calques
  for delete to authenticated using (prof_id = public.current_prof_id());

-- L'exercice d'une annotation est celui de son calque (colonne ajoutée puis abandonnée, vide).
alter table public.annotations drop column exercice_id;
alter table public.annotations add column calque_id uuid references public.calques (id) on delete cascade;
create index annotations_calque_idx on public.annotations (calque_id);

-- On ne dessine que sur ses propres calques, et sur le fichier du calque.
alter policy "annotations: creation par soi" on public.annotations
  with check (
    prof_id = public.current_prof_id()
    and (calque_id is null or exists (
      select 1 from public.calques c
      where c.id = calque_id
        and c.prof_id = public.current_prof_id()
        and c.drive_file_id = annotations.drive_file_id
        and c.eleve_id = annotations.eleve_id
    ))
  );
alter policy "annotations: modification des siennes" on public.annotations
  using (prof_id = public.current_prof_id())
  with check (
    prof_id = public.current_prof_id()
    and (calque_id is null or exists (
      select 1 from public.calques c
      where c.id = calque_id
        and c.prof_id = public.current_prof_id()
        and c.drive_file_id = annotations.drive_file_id
        and c.eleve_id = annotations.eleve_id
    ))
  );
