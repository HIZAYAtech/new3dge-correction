-- Outil de correction New3dge — un prof ne voit que ses exercices assignés.
-- Notes, commentaires vidéo, calques et annotations : un prof ne lit (et n'écrit) que ceux de ses exercices
-- assignés ; le superviseur, tout. Les fichiers du Drive (« Tout le rendu ») ne sont pas concernés.
-- Règles restrictives : elles s'ajoutent aux règles existantes, sans en élargir aucune.

-- Exercices assignés au prof connecté. prof_exercices n'est lisible que par le superviseur : la fonction
-- la lit pour le prof (security definer). Appelée une fois par requête (select … in), pas une fois par ligne.
create function public.mes_exercices()
returns setof uuid
language sql stable security definer
set search_path = ''
as $$
  select x.exercice_id from public.prof_exercices x where x.prof_id = public.current_prof_id()
$$;
revoke all on function public.mes_exercices() from public, anon;
grant execute on function public.mes_exercices() to authenticated;

create policy "evaluations: lecture exercice assigné" on public.evaluations as restrictive
  for select to authenticated
  using ((select public.is_superviseur()) or exercice_id in (select public.mes_exercices()));

create policy "commentaires_video: exercice assigné" on public.commentaires_video as restrictive
  for all to authenticated
  using ((select public.is_superviseur()) or exercice_id in (select public.mes_exercices()))
  with check ((select public.is_superviseur()) or exercice_id in (select public.mes_exercices()));

create policy "calques: exercice assigné" on public.calques as restrictive
  for all to authenticated
  using ((select public.is_superviseur()) or exercice_id in (select public.mes_exercices()))
  with check ((select public.is_superviseur()) or exercice_id in (select public.mes_exercices()));

create policy "annotations: exercice assigné" on public.annotations as restrictive
  for all to authenticated
  using ((select public.is_superviseur()) or calque_id in (
    select c.id from public.calques c where c.exercice_id in (select public.mes_exercices())))
  with check ((select public.is_superviseur()) or calque_id in (
    select c.id from public.calques c where c.exercice_id in (select public.mes_exercices())));
