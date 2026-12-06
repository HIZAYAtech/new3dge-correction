# Correction New3dge

Outil de correction des livraisons VFX1. App web statique (GitHub Pages) + Supabase (base, connexion par lien mail).

État : **étape 4** — 10 exercices, fichiers pris dossier par dossier quel que soit leur nom, visionneuse d'image et annotations, notation par curseur, export. Pas encore de vidéo ni de comparaison.

## Structure

| Chemin | Rôle |
|---|---|
| `index.html` | Connexion : saisie de l'email, envoi du lien |
| `promo.html`, `js/promo.js` | Promo : liste des élèves, filtre par département, livraison, correction, export |
| `eleve.html`, `js/eleve.js` | Élève : fichiers de l'exercice, visionneuse, grille, J/K pour naviguer |
| `js/livraison.js` | **Quels fichiers pour quel exercice** : dossiers, captures, tri des dossiers partagés (fonctions pures, testées) |
| `js/drive.js` | Lecture du Drive par clé API + cache de session + téléchargement des images |
| `js/visionneuse-image.js` | Visionneuse JPG/PNG : zoom, déplacement, outils d'annotation, raccourcis |
| `js/formes.js` | Géométrie et validation des annotations (fonctions pures, testées) |
| `js/annotations.js` | Lecture et écriture de la table `annotations` |
| `js/grille.js` | Critères actifs, avancement, texte d'export (fonctions pures, testées) |
| `js/evaluations.js` | Exercices, notes, commentaire général, critères actifs (Supabase) |
| `js/panneau-grille.js` | Grille de notation de l'écran Élève |
| `js/curseur.js` | Curseur de notation à 6 crans (souris, clavier, accessible) |
| `js/eleves.js`, `js/entete.js`, `js/vues.js`, `js/dom.js` | Table `eleves`, barre du haut, affichage |
| `scripts/sync-eleves.mjs` | Remplit `eleves` à partir des dossiers `NOM_Prenom` du Drive |
| `tests/` | Tests de la livraison, des formes et de l'export (`node --test tests/*.test.mjs`) |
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

Garder ces lignes dans un fichier `supabase/*.local.sql` (ignoré par git). Tant que le département est vide, l'élève est traité comme concerné par tous les exercices.

### Élève de test

Un élève de test sert à vérifier l'outil sans toucher aux dossiers des élèves : nom `TEST`, département `chara`, dossier Drive personnel partagé par lien (hors LIVRAISON_VFX1, donc ignoré par `sync-eleves.mjs`).

**Avant la mise en service (étape 7)**, le retirer :

```sh
supabase db query --linked -f scripts/retirer-eleves-test.sql
```

Le script supprime tout élève nommé `TEST`, avec ses notes, annotations et commentaires.

## Fichiers livrés : le dossier fait foi

Les élèves nomment leurs fichiers chacun à sa façon : l'outil se fie aux **dossiers** et ne renomme ni ne déplace jamais rien (le Drive n'est que lu). Règles dans `js/livraison.js` :

- **Tout fichier image ou vidéo** d'un dossier de l'exercice compte pour cet exercice, quel que soit son nom, sous-dossiers compris. Le préfixe `NOM_Prenom` n'est pas obligatoire.
- **Captures** : un nom contenant `LAYER`, `LAYEUR`, `ASSETTRACK` ou `ASSETTRAK` (casse, `_`, `-` et espaces ignorés) va dans « Captures (n) », replié sous les rendus.
- **Tri, seulement quand deux exercices partagent un dossier** (`exercices.elements`) :

  | Dossier | Exercice | Mots-clés |
  |---|---|---|
  | CHARA/MAIN | Main | HAND, MAIN, MITTEN, PALM, PAUME |
  | CHARA/MAIN | Visage | VISAGE, LIKENESS, HEAD, PORTRAIT |
  | DELIVERY | Layout | LAYOUT, PRVZ, PREVIZ, PREVIS |
  | DELIVERY | Comp | tout le reste |

  Le nom du fichier décide, sinon le sous-dossier le plus proche. `FACE` n'est pas un mot-clé (c'est une vue : `HAND_FACE`). Un fichier de CHARA/MAIN sans mot-clé, ou avec ceux des deux, apparaît dans **les deux** exercices avec l'étiquette « à trier ».
- **Statut** d'un élève pour un exercice : « n fichiers · n captures », ou « rien de reconnu pour cet exercice » en gris. Aucune alerte.

Ajouter un mot-clé : `TRIS` dans `js/livraison.js`, puis `node --test tests/*.test.mjs`.

## Visionneuse et annotations

Un clic sur un JPG ou un PNG l'ouvre au centre de l'écran Élève. Les autres fichiers (vidéos comprises, jusqu'à l'étape 5) affichent leurs infos et un bouton « Ouvrir dans Drive ».

| Touche | Action |
|---|---|
| V | Déplacer (clic-glisser) |
| B | Pinceau |
| A | Flèche |
| R | Rectangle |
| T | Texte (clic, saisie, Entrée valide, Échap annule) |
| E | Gomme (seulement ses propres annotations) |
| 1 à 6 | Couleur : rouge, orange, jaune, vert, bleu, blanc |
| F | Ajuster l'image à la zone |
| H | Masquer / afficher les annotations |
| Molette | Zoom (centré sur le curseur) |
| Espace maintenu | Déplacer avec n'importe quel outil |
| Ctrl+Z / Cmd+Z | Annuler sa dernière action sur l'image |
| J / K | Élève suivant / précédent |

- Pendant la saisie d'un texte (et dans tout champ de saisie), aucun raccourci ne se déclenche.
- L'image n'est jamais modifiée : les annotations sont un calque SVG par-dessus.
- Une ligne de `annotations` par forme ; coordonnées relatives à l'image (0..1), épaisseur et taille du texte relatives au plus grand côté : rendu identique quels que soient le zoom et l'écran. Format : `js/formes.js`.
- Survol d'une forme : nom du prof et date. Légende : nombre d'annotations par prof, case pour masquer celles d'un prof.
- Chaque forme est enregistrée dès qu'elle est terminée (« Enregistré ✓ ») ; en cas d'erreur elle est retirée de l'écran.
- Les annotations des autres profs apparaissent au chargement de l'image ou avec « Actualiser ».

## Exercices, grille de notation et export

**Un exercice par partie corrigée** (migration `…_dix_exercices.sql`) :

| # | Exercice | Dossiers | Tri | Départements | Critères en plus de « globale » et des deux RIGUEUR |
|---|---|---|---|---|---|
| 1 | Asset chara | CHARA/ASSET | tous | chara + enviro | OBSERVATION, MODELING, LOOKDEV, LIGHTING |
| 2 | Main | CHARA/MAIN | MAIN | chara + enviro | OBSERVATION, MODELING, LOOKDEV, LIGHTING |
| 3 | Visage | CHARA/MAIN | VISAGE | chara | OBSERVATION, MODELING, LOOKDEV, LIGHTING |
| 4 | Groom | CHARA/GROOM | tous | chara | OBSERVATION, CFX, LIGHTING |
| 5 | Asset enviro | ENVIRO/ASSET | tous | chara + enviro | OBSERVATION, MODELING, LOOKDEV |
| 6 | Lookdev et lighting shot 030 | ENVIRO/MAIN | tous | enviro | OBSERVATION, LOOKDEV, LIGHTING |
| 7 | FX | FX | tous | chara + enviro | OBSERVATION, FX, LIGHTING |
| 8 | Comp | DELIVERY | COMP | chara + enviro | OBSERVATION, COMPOSITING |
| 9 | Layout | DELIVERY | LAYOUT | chara + enviro | OBSERVATION |
| 10 | Animation | aucun (hors Drive) | — | chara + enviro | OBSERVATION, RIG/ANIMATION |

- **Dossiers** : zéro, un ou plusieurs par exercice ; le superviseur les coche dans « Réglages de l'exercice » (Promo), avec les critères actifs. **Aucun dossier = rendu hors Drive** : pas de vignettes, la grille seule ; colonne Livraison « hors Drive ».
- **Tri** : quand deux exercices partagent un dossier, chacun ne garde que ses fichiers (voir « Fichiers livrés »). Ceux de l'exercice voisin restent dans « Reste de la livraison ».
- **Sélecteur d'exercice** en haut de Promo et de l'écran Élève ; choix mémorisé dans le navigateur. Tout suit l'exercice : grille, fichiers mis en avant, colonnes Livraison et Correction, export.
- **Critères actifs par exercice** : réglés par le superviseur (« Réglages de l'exercice » sur Promo). Même grille de niveaux pour tous.
- **Non concerné** : un exercice réservé à un département affiche « Non concerné » pour les élèves de l'autre département (grille, Promo). Département vide : l'élève est traité comme concerné.

**Notation (écran Élève, à droite)**

- Curseur à 6 crans : Trop Insuffisant → Insuffisant → Satisfaisant → Bien → Très Bien → Excellent. Pendant le déplacement, le niveau s'affiche en toutes lettres avec sa description ; **enregistré au relâchement**. Au repos, la description est en info-bulle.
- **Non noté** : piste en pointillés, sans poignée, « non noté » — jamais un niveau par défaut. Le premier clic choisit directement n'importe quel cran.
- **Non rendu** et **Triche** : boutons à part ; le curseur se grise. Recliquer sur le bouton actif, ou sur **×**, retire la note.
- Clavier sur un curseur sélectionné : ← → (enregistré après une courte pause), Début / Fin, Suppr pour effacer.
- Commentaire général enregistré automatiquement ; « Tout en Non rendu » (confirmation s'il y a déjà des notes) ; survol du nom d'un critère : dernier correcteur et date.
- Grille repliable (bouton ou **G**), état mémorisé ; J / K attendent la fin des enregistrements.

**Colonne de gauche**

- En haut, **les rendus de l'exercice** en vignettes (miniatures Drive), puis « Captures (n) » replié.
- **Reste de la livraison** : tout ce qui n'est pas montré en haut, dossiers repliés ; un clic pour déplier et ouvrir un fichier. Exercice hors Drive : toute la livraison, sous le titre « Livraison ».
- **Livraison (n)** (en-tête) : ouvre l'arborescence complète (Échap ou clic à côté pour fermer ; aucun raccourci ne s'active derrière).
- Les miniatures Drive expirent au bout de quelques heures : une vignette devenue illisible affiche l'extension ; « Actualiser » renouvelle les liens.

**Promo et export**

- Colonne **Livraison** : statut de l'élève pour l'exercice (« n fichiers », « rien de reconnu… », « hors Drive », « non concerné ») ; total de la livraison en info-bulle. Colonne **Correction** : critères notés / actifs.
- **Export** (« Copier l'export — exercice ») : une ligne par élève, NOM puis Prénom, élèves `TEST` exclus ; une colonne par critère actif de l'exercice ; intitulé exact du niveau ; **case vide si non noté ou non concerné** (l'alignement sur la liste complète est conservé). Options : en-tête, NOM et Prénom. Élèves et notes relus au moment de l'export.
- La base refuse un critère ou un niveau absent de la grille ; `prof_id` garde le dernier correcteur.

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
