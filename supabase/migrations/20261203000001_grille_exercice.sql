-- Outil de correction New3dge — Étape 4 : grille de notation et exercice
--
-- - exercices.criteres_actifs : codes des critères affichés et exportés pour cet
--   exercice (réglé par le superviseur).
-- - evaluations : une ligne par élève, exercice et critère. Le commentaire général
--   est une ligne à part : critere = 'commentaire-general', niveau vide.
-- - Contrôles : critère et niveau doivent exister dans la grille de l'exercice.

alter table public.exercices
  add column criteres_actifs text[] not null default '{}';

-- ---------------------------------------------------------------------------
-- Contrôle des critères actifs d'un exercice
-- ---------------------------------------------------------------------------
create function public.exercices_valider_criteres()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_inconnus text[];
begin
  if new.grille_id is null then
    if cardinality(new.criteres_actifs) > 0 then
      raise exception 'Critères actifs sans grille pour l''exercice %', new.nom;
    end if;
    return new;
  end if;
  select array_agg(code) into v_inconnus
  from unnest(new.criteres_actifs) as code
  where not exists (
    select 1 from public.grilles g, jsonb_array_elements(g.criteres) c
    where g.id = new.grille_id and c ->> 'code' = code
  );
  if v_inconnus is not null then
    raise exception 'Critères inconnus dans la grille : %', array_to_string(v_inconnus, ', ');
  end if;
  return new;
end
$$;

create trigger exercices_valider_criteres
  before insert or update on public.exercices
  for each row execute function public.exercices_valider_criteres();

-- ---------------------------------------------------------------------------
-- Contrôle des évaluations (critère et niveau de la grille de l'exercice)
-- ---------------------------------------------------------------------------
create function public.evaluations_valider()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_criteres jsonb;
  v_niveaux jsonb;
begin
  select g.criteres, g.niveaux into v_criteres, v_niveaux
  from public.exercices e
  join public.grilles g on g.id = e.grille_id
  where e.id = new.exercice_id;

  if not found then
    raise exception 'Exercice sans grille : %', new.exercice_id;
  end if;

  if new.critere = 'commentaire-general' then
    if new.niveau is not null then
      raise exception 'Le commentaire général n''a pas de niveau';
    end if;
    return new;
  end if;

  if not exists (select 1 from jsonb_array_elements(v_criteres) c where c ->> 'code' = new.critere) then
    raise exception 'Critère inconnu : %', new.critere;
  end if;
  if new.niveau is null
     or not exists (select 1 from jsonb_array_elements(v_niveaux) n where n ->> 'code' = new.niveau) then
    raise exception 'Niveau inconnu : %', coalesce(new.niveau, '(vide)');
  end if;
  return new;
end
$$;

create trigger evaluations_valider
  before insert or update on public.evaluations
  for each row execute function public.evaluations_valider();

create index evaluations_eleve_exercice_idx on public.evaluations (eleve_id, exercice_id);

-- ---------------------------------------------------------------------------
-- Grille « Évaluation New3dge » et exercice « Livraison projet »
-- ---------------------------------------------------------------------------
with grille as (
  insert into public.grilles (nom, criteres, niveaux) values (
    'Évaluation New3dge',
    '[
      {"code": "global",          "libelle": "Exercice de façon globale"},
      {"code": "rigueur-brief",   "libelle": "RIGUEUR, RESPECT DE BRIEF & EFFICACITE DE PRODUCTION"},
      {"code": "rigueur-fichier", "libelle": "RIGUEUR & GESTION DE FICHIER/SCENE"},
      {"code": "observation",     "libelle": "OBSERVATION/SENS ARTISTIQUE/LOGIQUE"},
      {"code": "modeling",        "libelle": "MODELING/SCULPT"},
      {"code": "lookdev",         "libelle": "LOOKDEV/SURFACING"},
      {"code": "cfx",             "libelle": "CFX"},
      {"code": "rig-animation",   "libelle": "RIG/ANIMATION"},
      {"code": "fx",              "libelle": "FX"},
      {"code": "lighting",        "libelle": "LIGHTING/RENDERING"},
      {"code": "compositing",     "libelle": "COMPOSITING/COLOR GRADING"}
    ]'::jsonb,
    '[
      {"code": "excellent",        "court": "Exc", "libelle": "Excellent",        "description": "Rendus réellement exceptionnels, qui dépassent les attentes, donc très rare."},
      {"code": "tres-bien",        "court": "TB",  "libelle": "Très Bien",        "description": "Très bon sous tous les aspects ou presque, sans atteindre un seuil exceptionnel."},
      {"code": "bien",             "court": "B",   "libelle": "Bien",             "description": "Travail sérieux et maîtrisé, avec toutefois des points à parfaire."},
      {"code": "satisfaisant",     "court": "S",   "libelle": "Satisfaisant",     "description": "Malgré de nombreuses améliorations possibles, travail correct, c''est la moyenne."},
      {"code": "insuffisant",      "court": "I",   "libelle": "Insuffisant",      "description": "Des lacunes, cela n''est pas encore assez maîtrisé."},
      {"code": "trop-insuffisant", "court": "TI",  "libelle": "Trop Insuffisant", "description": "Extrêmement faible, que ce soit en quantité, maîtrise de compétence ou respect de la commande."},
      {"code": "non-rendu",        "court": "NR",  "libelle": "Non rendu",        "description": "Aucun rendu d''exercice."},
      {"code": "triche",           "court": "T",   "libelle": "Triche",           "description": "Décalquage, utilisation proscrite d''asset préfait etc."}
    ]'::jsonb
  )
  returning id
)
insert into public.exercices (nom, grille_id, criteres_actifs)
select 'Livraison projet', grille.id,
       array['global', 'rigueur-brief', 'rigueur-fichier', 'observation', 'modeling', 'lookdev', 'lighting', 'compositing']
from grille;
