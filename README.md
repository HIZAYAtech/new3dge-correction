# Correction New3dge

Outil de correction des livraisons VFX1. App web statique (GitHub Pages) + Supabase (base, connexion par lien mail).

État : **étape 1** — connexion par lien mail, page Promo vide.

## Structure

| Chemin | Rôle |
|---|---|
| `index.html` | Connexion : saisie de l'email, envoi du lien |
| `promo.html` | Page Promo (vide à l'étape 1) : nom du prof, déconnexion |
| `js/config.js` | URL Supabase + clé *publishable* (publique, la sécurité repose sur les RLS) |
| `js/supabase.js`, `js/auth.js` | Client Supabase, connexion, garde de page |
| `supabase/migrations/` | Tables, règles RLS, hook de refus des emails inconnus |
| `supabase/config.toml` | Réglages Auth (URLs de redirection, hook, modèles de mail, SMTP) |
| `supabase/templates/` | Modèles des mails de connexion (français) |

## Qui peut se connecter

Seuls les emails présents **et actifs** dans la table `profs`.

- La page vérifie l'email avant d'envoyer quoi que ce soit (`prof_autorise`).
- Côté Supabase, le hook *Before User Created* (`hook_before_user_created`) refuse toute création de compte pour un email hors `profs`, même par appel direct à l'API.
- Un prof passé à `actif = false` perd immédiatement l'accès aux données (RLS) et est déconnecté à l'ouverture de la page.

Règles d'accès : tout prof actif lit tout. Le superviseur écrit `profs`, `eleves`, `grilles`, `exercices`. Tout prof actif note ou corrige `evaluations` (`prof_id` = dernier correcteur). Chacun ne modifie que ses propres `annotations` et `commentaires_video`.

## Ajouter ou désactiver un prof

Les vrais emails ne sont jamais commités : `supabase/seed_profs.sql` est dans `.gitignore`.

1. Copier `supabase/seed_profs.example.sql` en `supabase/seed_profs.sql` (s'il n'existe pas déjà).
2. Ajouter ou modifier les lignes (email en minuscules, rôle `prof` ou `superviseur`, `actif` à `false` pour désactiver).
3. Appliquer :
   ```sh
   supabase db push --include-seed -p "$SUPABASE_DB_PASSWORD"
   ```
   Le fichier est ré-exécutable : les profs existants sont mis à jour.

Alternative sans CLI : coller le contenu de `seed_profs.sql` dans le SQL Editor du dashboard Supabase.

## Mise en place (une seule fois)

Prérequis : [Supabase CLI](https://supabase.com/docs/guides/cli) connectée (`supabase login`).

```sh
supabase link --project-ref psehrxczkttyzezdesvx
supabase db push --include-seed      # tables, RLS, hook, profs
supabase config push                 # Auth : redirections, hook, mails, SMTP
```

Le mot de passe de la base est dans `.env.local` (non commité). Si Docker n'est pas lancé et que la CLI s'en plaint, préfixer par `DOCKER_CONTEXT=default`.

### Mail (SMTP Resend)

Le SMTP par défaut de Supabase n'envoie qu'aux membres de l'équipe du projet. Les mails partent donc par Resend, expéditeur `correction@send.hizaya.io` (domaine `send.hizaya.io`, déjà vérifié dans Resend). La clé Resend n'est jamais commitée : `config.toml` la lit dans la variable `RESEND_SMTP_KEY`.

```sh
export RESEND_SMTP_KEY=re_xxx   # ou la mettre dans .env.local
supabase config push
```

## Développement local

```sh
python3 -m http.server 8000
# puis http://localhost:8000
```

`http://localhost:8000/**` est dans les URLs de redirection autorisées.

## Déploiement

GitHub Pages sert la branche `main` à la racine : https://hizayatech.github.io/new3dge-correction/
