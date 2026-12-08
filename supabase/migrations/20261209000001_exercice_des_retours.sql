-- Outil de correction New3dge — Étape 6 : un commentaire vidéo ou une annotation appartient
-- à (élève, fichier, exercice, auteur).
--
-- Première moitié, À APPLIQUER AVANT la mise en ligne : colonne facultative, l'ancien code
-- continue de fonctionner. La seconde (…_exercice_obligatoire.sql) s'applique APRÈS.
--
-- Lecture : tout prof actif (inchangé), car un prof peut choisir de voir les retours des
-- autres. Écriture : chacun les siens (inchangé).
alter table public.commentaires_video
  add column exercice_id uuid references public.exercices (id) on delete cascade;
alter table public.annotations
  add column exercice_id uuid references public.exercices (id) on delete cascade;

-- Commentaires d'avant cette étape : essais faits dans l'exercice Comp.
update public.commentaires_video
  set exercice_id = (select id from public.exercices where nom = 'Comp')
  where exercice_id is null;

create index commentaires_video_retours_idx on public.commentaires_video (drive_file_id, exercice_id, prof_id);
create index annotations_retours_idx on public.annotations (drive_file_id, exercice_id, prof_id);
