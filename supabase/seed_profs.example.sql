-- Modèle : copier en supabase/seed_profs.sql (non commité), remplir, puis
--   supabase db push --include-seed
-- Ré-exécutable sans risque : met à jour les profs déjà présents.
insert into public.profs (email, nom, role, actif) values
  ('prenom.nom@exemple.com', 'Prénom Nom', 'superviseur', true),
  ('autre.prof@exemple.com', 'Autre Prof', 'prof',        true)
on conflict (email) do update
  set nom = excluded.nom, role = excluded.role, actif = excluded.actif;
