-- Outil de correction New3dge — Étape 3 : format des annotations
-- Une ligne = une forme (trait, flèche, rectangle ou texte), coordonnées relatives
-- à l'image (0..1). Le détail est validé par l'app (js/formes.js) ; la base garantit
-- au minimum le type et une taille raisonnable.
alter table public.annotations
  add constraint annotations_contenu_valide check (
    jsonb_typeof(contenu) = 'object'
    and contenu ->> 'type' in ('trait', 'fleche', 'rect', 'texte')
    and pg_column_size(contenu) < 200000
  );

-- Chargement des annotations d'un fichier image (frame vide).
create index annotations_fichier_frame_idx on public.annotations (drive_file_id, frame);
