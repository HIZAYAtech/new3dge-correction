# Correction New3dge

Outil de correction des livraisons VFX1. App web statique (GitHub Pages) + Supabase (base, connexion par lien mail).

État : **étape 2** — connexion, lecture du Drive, écrans Promo et Élève (checklist de livraison). Pas encore de visionneuse ni de notation.

## Structure

| Chemin | Rôle |
|---|---|
| `index.html` | Connexion : saisie de l'email, envoi du lien |
| `promo.html`, `js/promo.js` | Promo : liste des élèves, filtre par département, avancement de la livraison |
| `eleve.html`, `js/eleve.js` | Élève : checklist, fichiers à vérifier, arborescence Drive, J/K pour naviguer |
| `js/attendus.js` | **La checklist** : éléments attendus par département et motifs de noms de fichiers |
| `js/checklist.js` | Reconnaissance des noms de fichiers → checklist (fonctions pures, testées) |
| `js/drive.js` | Lecture du Drive par clé API + cache de session |
| `js/eleves.js`, `js/entete.js`, `js/vues.js`, `js/dom.js` | Table `eleves`, barre du haut, affichage |
| `scripts/sync-eleves.mjs` | Remplit `eleves` à partir des dossiers `NOM_Prenom` du Drive |
| `tests/` | Tests de la checklist (`node --test tests/*.test.mjs`) |
| `js/config.js` | URL Supabase + clé *publishable* (publique, la sécurité repose sur les RLS) ; clé Google (publique, restreinte à l'API Drive et à nos domaines) et id du dossier LIVRAISON_VFX1 |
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

## Élèves

### Synchroniser la liste depuis le Drive

Les noms des élèves ne sont jamais commités (`supabase/*.local.sql` est dans `.gitignore`).

```sh
set -a; . ./.env.local; set +a                         # GOOGLE_API_KEY
node scripts/sync-eleves.mjs > supabase/eleves.local.sql
supabase db query --linked -f supabase/eleves.local.sql
```

Ré-exécutable : ajoute les nouveaux dossiers, met à jour nom et prénom, ne touche pas au département.

### Renseigner le département

```sql
update public.eleves set departement = 'chara'  where nom = 'NOM' and prenom = 'Prenom';
update public.eleves set departement = 'enviro' where nom = 'NOM' and prenom = 'Prenom';
```

Tant que le département est vide, seuls les éléments communs aux deux départements sont comptés (« éléments communs »).

### Élève de test

Un élève de test sert à vérifier la checklist sans toucher aux dossiers des élèves : nom `TEST`, département `chara`, dossier Drive personnel partagé par lien (hors LIVRAISON_VFX1, donc ignoré par `sync-eleves.mjs`).

**Avant la mise en service (étape 7)**, le retirer :

```sh
supabase db query --linked -f scripts/retirer-eleves-test.sql
```

Le script supprime tout élève nommé `TEST`, avec ses notes, annotations et commentaires.

## Checklist de livraison

Définie dans `js/attendus.js` à partir du message envoyé aux élèves. Convention : `NOM_Prenom_ELEMENT_Detail.ext`.

- Comparaison tolérante : casse, accents, `_`, `-` et espaces ignorés ; le nom doit **commencer** par le motif (`SH030_FINAL` reconnaît `SH030_FINAL_Comp`).
- Variantes acceptées : `CHAUSSURES`/`CHAUSSURE`, `VESTE`/`MANCHE` (manche des enviros), `GROOM_Shot`/`GROOM_Rendu`, `MUR_V01`/`MUR_V1`. N'importe quel fichier de `ENVIRO/ASSET` compte pour « Modules et assets ».
- Captures : une ligne par élément rendu (veste/manche, chaussures, main, shot 030, mur, + visage et groom pour les charas), validée quand `<ELEMENT>_…LayerManager` **et** `<ELEMENT>_…AssetTracking` sont présents.
- Totaux : chara 33, enviro 32, département vide 18 (éléments communs).
- Signalé dans « À vérifier » (le fichier compte quand même s'il est reconnu) : mauvais dossier, préfixe différent de `NOM_Prenom_`, `.mov` (demander un MP4), `.exr` (demander un JPG), élément d'un autre département. Un nom non reconnu ne coche rien et est signalé.

Modifier `js/attendus.js` puis lancer `node --test tests/*.test.mjs`.

## Lecture du Drive

- LIVRAISON_VFX1 est sur un **Drive partagé** : chaque appel passe `supportsAllDrives=true` et `includeItemsFromAllDrives=true`.
- Avec une clé API, Drive n'accepte qu'un dossier parent par requête : ~10 requêtes par élève, ~340 pour la promo (≈ 4 s, 24 en parallèle, réessai automatique si Drive limite le débit).
- Cache de session (`sessionStorage`) partagé par Promo et Élève : changer de page ou d'élève (J/K) ne relit pas le Drive. Le bouton **Actualiser** relit tout (Promo) ou l'élève affiché (Élève). Un nouvel onglet relit le Drive.
- La clé Google est restreinte par domaine : en local, `http://localhost:8000` doit figurer dans ses restrictions pour que le Drive se lise.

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
