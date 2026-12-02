-- Outil de correction New3dge — 10 exercices, dossiers multiples, filtre par élément
--
-- - exercices.dossiers : zéro, un ou plusieurs dossiers de la livraison (aucun = rendu
--   hors Drive). Remplace la colonne `dossier`.
-- - exercices.elements : filtre facultatif sur les éléments attendus (ex. MAIN, VISAGE)
--   quand deux exercices partagent un dossier. Vide = tous les éléments du dossier.
-- - Les 7 exercices précédents sont remplacés. Garde-fou : la migration s'arrête si
--   des notes existent déjà (elles seraient supprimées avec leur exercice).

do $$
begin
  if exists (select 1 from public.evaluations) then
    raise exception 'Des notes existent : remplacement des exercices annulé.';
  end if;
end
$$;

alter table public.exercices
  add column dossiers text[] not null default '{}'
    check (dossiers <@ array['CHARA/ASSET', 'CHARA/GROOM', 'CHARA/MAIN', 'DELIVERY', 'ENVIRO/ASSET', 'ENVIRO/MAIN', 'FX']),
  add column elements text[] not null default '{}';

delete from public.exercices;
alter table public.exercices drop column dossier;

insert into public.exercices (nom, dossiers, elements, departements, ordre, grille_id, criteres_actifs)
select v.nom, v.dossiers, v.elements, v.departements, v.ordre, g.id,
       array['global', 'rigueur-brief', 'rigueur-fichier'] || v.criteres
from public.grilles g,
  (values
    ('Asset chara',                  array['CHARA/ASSET'],  '{}'::text[],        array['chara', 'enviro'], 1, array['observation', 'modeling', 'lookdev', 'lighting']),
    ('Main',                         array['CHARA/MAIN'],   array['MAIN'],       array['chara', 'enviro'], 2, array['observation', 'modeling', 'lookdev', 'lighting']),
    ('Visage',                       array['CHARA/MAIN'],   array['VISAGE'],     array['chara'],           3, array['observation', 'modeling', 'lookdev', 'lighting']),
    ('Groom',                        array['CHARA/GROOM'],  '{}'::text[],        array['chara'],           4, array['observation', 'cfx', 'lighting']),
    ('Asset enviro',                 array['ENVIRO/ASSET'], '{}'::text[],        array['chara', 'enviro'], 5, array['observation', 'modeling', 'lookdev']),
    ('Lookdev et lighting shot 030', array['ENVIRO/MAIN'],  '{}'::text[],        array['enviro'],          6, array['observation', 'lookdev', 'lighting']),
    ('FX',                           array['FX'],           '{}'::text[],        array['chara', 'enviro'], 7, array['observation', 'fx', 'lighting']),
    ('Comp',                         array['DELIVERY'],     '{}'::text[],        array['chara', 'enviro'], 8, array['observation', 'compositing']),
    ('Layout',                       array['DELIVERY'],     '{}'::text[],        array['chara', 'enviro'], 9, array['observation']),
    ('Animation',                    '{}'::text[],          '{}'::text[],        array['chara', 'enviro'], 10, array['observation', 'rig-animation'])
  ) as v(nom, dossiers, elements, departements, ordre, criteres)
where g.nom = 'Évaluation New3dge';
