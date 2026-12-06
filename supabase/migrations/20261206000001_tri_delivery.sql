-- Outil de correction New3dge — DELIVERY partagé par Layout et Comp
--
-- `exercices.elements` = catégorie(s) que l'exercice garde dans un dossier partagé
-- (mots-clés : TRIS dans js/livraison.js). Main et Visage l'ont déjà.
--
-- À APPLIQUER APRÈS la mise en ligne du code qui connaît ces catégories : l'ancien code
-- n'afficherait plus rien pour Comp et Layout. Le nouveau fonctionne avec ou sans.
update public.exercices set elements = array['LAYOUT'] where nom = 'Layout' and dossiers = array['DELIVERY'];
update public.exercices set elements = array['COMP']   where nom = 'Comp'   and dossiers = array['DELIVERY'];
