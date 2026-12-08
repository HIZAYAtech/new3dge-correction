-- Première installation seulement : le premier superviseur. Ensuite, tout passe par l'écran Profs.
-- Modèle : copier en supabase/seed_profs.sql (non commité), remplir, coller dans le SQL Editor.
insert into public.profs (email, prenom, nom, role) values
  ('prenom.nom@exemple.com', 'Prénom', 'Nom', 'superviseur')
on conflict (email) do nothing;
