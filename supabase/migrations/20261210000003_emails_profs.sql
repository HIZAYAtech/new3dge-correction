-- Outil de correction New3dge — Étape 7a : l'email des profs n'est lisible que du superviseur.
-- Le site passe par moi() et liste_profs() ; les autres colonnes restent lisibles (noms des auteurs).
revoke select on table public.profs from authenticated;
grant select (id, prenom, nom, role, actif, compte_test, created_at) on table public.profs to authenticated;
