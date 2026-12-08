-- Outil de correction New3dge — Étape 7a : prof désactivé.
-- Pas de hook à la connexion (aucun point de défaillance unique) : un prof désactivé peut au
-- mieux ouvrir une session vide. Toutes les règles d'accès exigent un prof actif, ses sessions
-- sont fermées à la désactivation (profs_fermer_sessions), et le site lui répond « Compte désactivé ».
drop function public.hook_jeton_prof_actif(jsonb);

-- Le prof connecté ; { desactive: true } si son compte est désactivé ; null si email inconnu.
create or replace function public.moi()
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select case when p.actif then jsonb_build_object(
    'id', p.id, 'prenom', p.prenom, 'nom', p.nom, 'role', p.role,
    'exercices', coalesce((select jsonb_agg(x.exercice_id) from public.prof_exercices x where x.prof_id = p.id), '[]'))
  else jsonb_build_object('desactive', true) end
  from public.profs p where p.email = lower(auth.jwt() ->> 'email')
$$;

-- Page de connexion : « actif », « desactive », ou null si l'email n'est pas celui d'un prof.
-- (prof_autorise reste pour les pages encore en cache.)
create function public.etat_prof(p_email text)
returns text
language sql stable security definer
set search_path = ''
as $$
  select case when p.actif then 'actif' else 'desactive' end
  from public.profs p where p.email = lower(btrim(p_email))
$$;
revoke execute on function public.etat_prof(text) from public;
grant  execute on function public.etat_prof(text) to anon, authenticated;
