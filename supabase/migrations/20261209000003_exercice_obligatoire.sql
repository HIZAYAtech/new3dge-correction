-- Outil de correction New3dge — Étape 6 : exercice et calque obligatoires.
-- À APPLIQUER APRÈS la mise en ligne du code de l'étape 6 (l'ancien code ne les remplit pas).

-- Commentaires posés par l'ancien code entre-temps : rattachés à Comp, l'exercice des vidéos.
update public.commentaires_video
set exercice_id = (select id from public.exercices where nom = 'Comp')
where exercice_id is null;
alter table public.commentaires_video alter column exercice_id set not null;

-- Annotations sans calque : il n'y en avait aucune le 8 décembre 2026.
delete from public.annotations where calque_id is null;
alter table public.annotations alter column calque_id set not null;

alter policy "annotations: creation par soi" on public.annotations
  with check (
    prof_id = public.current_prof_id()
    and exists (
      select 1 from public.calques c
      where c.id = calque_id
        and c.prof_id = public.current_prof_id()
        and c.drive_file_id = annotations.drive_file_id
        and c.eleve_id = annotations.eleve_id
    )
  );
alter policy "annotations: modification des siennes" on public.annotations
  using (prof_id = public.current_prof_id())
  with check (
    prof_id = public.current_prof_id()
    and exists (
      select 1 from public.calques c
      where c.id = calque_id
        and c.prof_id = public.current_prof_id()
        and c.drive_file_id = annotations.drive_file_id
        and c.eleve_id = annotations.eleve_id
    )
  );
