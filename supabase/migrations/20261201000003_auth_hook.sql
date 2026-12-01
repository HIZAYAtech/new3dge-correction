-- Outil de correction New3dge — Étape 1 : refus de création de compte hors profs
-- Hook Supabase Auth « Before User Created » : appelé avant toute création de
-- compte. Si l'email n'est pas un prof actif, Auth renvoie 403 et ne crée rien.
-- Activé dans supabase/config.toml ([auth.hook.before_user_created]).

create function public.hook_before_user_created(event jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(event -> 'user' ->> 'email');
begin
  if v_email is not null and exists (
    select 1 from public.profs p where p.email = v_email and p.actif
  ) then
    return '{}'::jsonb;
  end if;

  return jsonb_build_object(
    'error', jsonb_build_object(
      'http_code', 403,
      'message', 'Cet email n''est pas autorisé. Demande au superviseur de t''ajouter.'
    )
  );
end
$$;

-- Seul le service Auth peut l'appeler.
revoke execute on function public.hook_before_user_created(jsonb) from public, anon, authenticated;
grant usage on schema public to supabase_auth_admin;
grant execute on function public.hook_before_user_created(jsonb) to supabase_auth_admin;
