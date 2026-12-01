-- Outil de correction New3dge — Un exercice par partie corrigée
--
-- Chaque exercice est lié à un dossier de la livraison et à un ou deux
-- départements. Il remplace « Livraison projet » (notes de test uniquement :
-- elles sont supprimées avec lui, on delete cascade).

alter table public.exercices
  add column dossier text,
  add column departements text[] not null default array['chara', 'enviro']
    check (departements <@ array['chara', 'enviro'] and cardinality(departements) > 0),
  add column ordre integer not null default 0;

delete from public.exercices where nom = 'Livraison projet';

insert into public.exercices (nom, dossier, departements, ordre, grille_id, criteres_actifs)
select v.nom, v.dossier, v.departements, v.ordre, g.id, v.actifs
from public.grilles g,
  (values
    ('Asset chara',     'CHARA/ASSET',  array['chara', 'enviro'], 1,
       array['global', 'rigueur-brief', 'rigueur-fichier', 'observation', 'modeling', 'lookdev', 'lighting']),
    ('Main et visage',  'CHARA/MAIN',   array['chara', 'enviro'], 2,
       array['global', 'rigueur-brief', 'rigueur-fichier', 'observation', 'modeling', 'lookdev', 'lighting']),
    ('Groom',           'CHARA/GROOM',  array['chara'],           3,
       array['global', 'rigueur-brief', 'rigueur-fichier', 'observation', 'cfx', 'lighting']),
    ('Asset enviro',    'ENVIRO/ASSET', array['chara', 'enviro'], 4,
       array['global', 'rigueur-brief', 'rigueur-fichier', 'observation', 'modeling', 'lookdev']),
    ('Shot enviro 030', 'ENVIRO/MAIN',  array['enviro'],          5,
       array['global', 'rigueur-brief', 'rigueur-fichier', 'observation', 'lighting', 'compositing']),
    ('FX',              'FX',           array['chara', 'enviro'], 6,
       array['global', 'rigueur-brief', 'rigueur-fichier', 'observation', 'fx', 'lighting']),
    ('Delivery',        'DELIVERY',     array['chara', 'enviro'], 7,
       array['global', 'rigueur-brief', 'rigueur-fichier', 'observation', 'lighting', 'compositing'])
  ) as v(nom, dossier, departements, ordre, actifs)
where g.nom = 'Évaluation New3dge';
