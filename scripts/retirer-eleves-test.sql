-- Avant la mise en service (étape 7) : retire les élèves de test.
-- Convention : un élève de test a le nom « TEST » (aucun élève réel ne s'appelle ainsi).
-- Supprime aussi leurs notes, annotations et commentaires (on delete cascade).
--
--   supabase db query --linked -f scripts/retirer-eleves-test.sql
delete from public.eleves
where nom = 'TEST'
returning nom, prenom;
