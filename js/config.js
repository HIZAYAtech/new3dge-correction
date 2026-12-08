// Clé publique (publishable) : faite pour être dans le navigateur.
// La sécurité des données repose sur les règles RLS, pas sur ce secret.
export const SUPABASE_URL = 'https://psehrxczkttyzezdesvx.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_DsCkOmsJMdOOwHXKqfNxYw_Bc_3ZWEA';

// Le Drive se lit avec un jeton temporaire (voir acces-drive.js) : ni clé Google ni
// identifiant de dossier ici, ce dépôt est public.
export const DRIVE_API = 'https://www.googleapis.com/drive/v3/files';
