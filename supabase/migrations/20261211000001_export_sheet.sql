-- Outil de correction New3dge — Export vers le Sheet d'évaluation : un onglet par exercice.
alter table public.exercices add column onglet_sheet text;
update public.exercices e set onglet_sheet = o.onglet
from (values
  ('Asset chara', 'Asset chara'), ('Main', 'Chara Hand'), ('Visage', 'Chara Face'), ('Groom', 'Groom'),
  ('Asset enviro', 'Asset enviro'), ('Lookdev et lighting shot 030', 'Lookdev et lighting'), ('FX', 'FX'),
  ('Comp', 'Comp'), ('Layout', 'Layout'), ('Animation', 'Animation')
) o(nom, onglet)
where e.nom = o.nom;

-- Libellé exact de la liste du Sheet : « Non Rendu », R majuscule. Le code (non-rendu) ne change pas.
update public.grilles g set niveaux = (
  select jsonb_agg(case when n.v ->> 'code' = 'non-rendu' then jsonb_set(n.v, '{libelle}', '"Non Rendu"') else n.v end order by n.i)
  from jsonb_array_elements(g.niveaux) with ordinality n(v, i)
);
