# Correction New3dge

Outil de correction des livraisons VFX1. App web statique (GitHub Pages) + Supabase (base, connexion par code reçu par mail).

État : **étape 6** — 10 exercices, fichiers pris dossier par dossier quel que soit leur nom, annotations d'image en calques, review vidéo et commentaires sur une image précise, comparaison de deux fichiers, notation par échelle, export.

## Structure

| Chemin | Rôle |
|---|---|
| `index.html`, `js/connexion.js` | Connexion : l'email, puis le code à 6 chiffres reçu par mail |
| `accueil.html`, `js/accueil.js` | Accueil, première page après la connexion : ce qui reste à noter, « Reprendre la correction » ; avancement de tous les exercices pour le superviseur |
| `js/avancement.js` | Avancement d'un exercice, prochain élève à noter, nouveaux dépôts, phrases de l'accueil (fonctions pures, testées) |
| `promo.html`, `js/promo.js` | Promo : liste des élèves, filtre par département, livraison, correction, export |
| `eleve.html`, `js/eleve.js` | Élève : fichiers de l'exercice, visionneuse, grille, J/K pour naviguer |
| `exercices.html`, `js/exercices.js` | Exercices (superviseur) : critères notés et dossiers du rendu, enregistrés à chaque clic |
| `profs.html`, `js/profs.js` | Profs (superviseur) : fiches enregistrées seules ; adresse et désactivation confirmées |
| `js/livraison.js` | **Quels fichiers pour quel exercice** : dossiers, captures, tri des dossiers partagés (fonctions pures, testées) |
| `js/drive.js` | Lecture du Drive (dossiers, images, morceaux de vidéo) + cache de session |
| `js/liste-fichiers.js`, `js/periodique.js` | Nouveaux dépôts ajoutés sans saut d'affichage ; tâches de fond toutes les 3 minutes |
| `js/version.js`, `scripts/versionner.mjs`, `version.json` | Nouvelle version du site : adresses versionnées, bandeau « Recharger » |
| `js/vignettes.js` | Vignettes : lien expiré redemandé automatiquement, puis repli sur l'extension |
| `js/acces-drive.js`, `supabase/functions/jeton-drive/` | Jeton Google temporaire, en lecture seule, pour les profs connectés |
| `js/lecteur-video.js`, `js/panneau-video.js` | Lecture image par image ; commandes, raccourcis et commentaires |
| `js/visionneuse-video.js`, `js/commentaires-video.js`, `js/filtre-auteurs.js` | Review d'une vidéo ; lecture et écriture de `commentaires_video` ; qui voit quoi |
| `js/comparaison.js`, `js/lecteur-double.js` | Comparaison de deux fichiers ; deux vidéos lues ensemble |
| `js/choix-comparaison.js` | Fichiers comparés d'office (fonctions pures, testées) |
| `js/mp4.js`, `js/temps-video.js` | Cadence et instant exact de chaque image d'un MP4 (fonctions pures, testées) |
| `js/octets-video.js`, `js/flux-video.js`, `sw-video.js` | Lecture progressive des vidéos du Drive |
| `js/visionneuse-image.js` | Visionneuse JPG/PNG : zoom, déplacement, outils d'annotation, raccourcis |
| `js/tableau.js` | Vue Tableau : tout le rendu d'un élève sur une grande surface, par dossier |
| `js/formes.js` | Géométrie et validation des annotations (fonctions pures, testées) |
| `js/panneau-calques.js`, `js/ordre-calques.js` | Panneau des calques ; noms et ordre (fonctions pures, testées) |
| `js/annotations.js` | Lecture et écriture des tables `calques` et `annotations` |
| `js/grille.js` | Critères actifs, avancement, texte d'export (fonctions pures, testées) |
| `js/evaluations.js` | Exercices, notes, commentaire général, critères actifs (Supabase) |
| `js/panneau-grille.js` | Grille de notation de l'écran Élève |
| `js/echelle.js` | Échelle de notation à 6 traits (souris, clavier, accessible) |
| `js/curseur.js` | Sur téléphone : curseur de notation à six crans (doigt, clavier, accessible) |
| `js/regles.js` | Règles de notation : niveaux et définitions des critères (textes fournis, tels quels), fenêtre « Avant de corriger » |
| `js/eleves.js`, `js/entete.js`, `js/vues.js`, `js/dom.js` | Table `eleves`, barre du haut, affichage |
| `css/charte/`, `css/commun.css` | Charte New3dge : copie de l'archive fournie (gardée hors du dépôt, `skills/` et `*.skill` ignorés ; `tokens.css` corrigé : chemin des polices, rayons) et ce que partagent les écrans. Accent neutre ; le rouge New3dge ne marque que « New3dge » et la progression d'une vidéo ; panneaux en verre sur un fond à halos |
| `scripts/sync-eleves.mjs` | Remplit `eleves` à partir des dossiers `NOM_Prenom` du Drive |
| `scripts/serveur-local.sh` | Site en local, sur ce Mac uniquement |
| `tests/` | Tests de la livraison, des formes, des calques, de l'export, de la vidéo et de la comparaison (`node --test tests/*.test.mjs`) |
| `js/config.js` | URL Supabase + clé *publishable* (publique, la sécurité repose sur les RLS)  ; ni clé Google ni identifiant de dossier |
| `js/supabase.js`, `js/auth.js` | Client Supabase, connexion, garde de page |
| `supabase/migrations/` | Tables, règles RLS, hook de refus des emails inconnus |
| `supabase/config.toml` | Réglages Auth (URLs de redirection, hook, modèles de mail, SMTP) |
| `supabase/templates/` | Modèles des mails de connexion (français) |

## Accueil

Première page après la connexion. Titre : « Bonjour » et le prénom du compte ; la date du jour dessous, plus petite.

- **Prof** : une phrase de résumé (« Il vous reste 22 élèves à noter en Comp. »), puis **À corriger**, ses exercices assignés (et eux seuls), chacun avec « 12 / 34 notés » et les nouveaux dépôts depuis sa dernière visite. L'action principale ouvre le prochain élève non noté (de A à Z, élèves non concernés et élève TEST ignorés) du dernier exercice ouvert, sinon du premier qui n'est pas fini : « Corriger Comp » tant qu'aucune note n'y est posée, « Reprendre la correction » ensuite, avec « Prochain élève : NOM Prénom » dessous ; un clic sur une ligne fait pareil pour cet exercice. Un exercice fini dit « Terminé » ; tout fini, la phrase devient « Tout est noté en Comp. » et l'action disparaît.
- **Superviseur** : en plus, **Tous les exercices**, avec leur avancement et leurs profs (comptes de test exclus), ce qui n'est assigné à personne en premier.
- **Noté** : tous les critères actifs de l'exercice ont un niveau ; les notes du compte de test ne comptent pas.
- **Dernière visite** : seule donnée ajoutée (table `visites`, une ligne par prof et par exercice, fonction `noter_visite`). Elle est notée à l'ouverture de Promo ou de l'écran Élève sur cet exercice. Un dépôt = un élève dont un fichier de l'exercice a été ajouté ou modifié sur le Drive depuis.

## Qui peut se connecter

Seuls les emails présents **et actifs** dans la table `profs`.

- La page vérifie l'email avant d'envoyer quoi que ce soit (`etat_prof`).
- Côté Supabase, le hook *Before User Created* (`hook_before_user_created`) refuse toute création de compte pour un email hors `profs`, même par appel direct à l'API.
- Un prof désactivé perd l'accès aussitôt : toutes les règles d'accès (RLS) et la fonction du jeton Drive exigent un prof actif, et ses sessions sont fermées par la base (`profs_fermer_sessions`). S'il revient, le site n'affiche que « Compte désactivé ». Un jeton Drive déjà remis expire dans l'heure.
- Aucun hook n'intervient à la connexion ni au renouvellement des sessions : rien ne peut bloquer tous les profs d'un coup.
- Email inconnu : « Cette adresse n'a pas accès à l'outil, contactez Patrice. », rien n'est envoyé.

Règles d'accès : tout prof actif lit élèves, exercices, grilles et profs. Le superviseur écrit `profs`, `eleves`, `grilles`, `exercices`. **Un prof ne voit que ses exercices assignés** (`prof_exercices`) : Accueil, Promo et menu d'exercice de l'écran Élève n'en montrent pas d'autre (un seul exercice : son nom, sans menu) ; un lien direct vers un autre exercice (`?exercice=`) ou un prof sans exercice revient à l'Accueil. « Tout le rendu » reste : les fichiers seulement. La base le garantit : un prof ne lit et n'écrit `evaluations`, `commentaires_video`, `calques` et `annotations` que de ses exercices (règles restrictives, fonction `mes_exercices`, migration `20261214000001`) ; le superviseur, tout. Noter (`prof_id` = dernier correcteur) : fonction `peut_noter`. Chacun ne modifie que ses propres calques, annotations et commentaires vidéo ; un prof ne voit que ses commentaires vidéo, le superviseur tous.

### Connexion par code

1. **Email** : pré-rempli par `?email=` (lien d'invitation), sinon par l'adresse de la dernière connexion réussie sur cet appareil (`localStorage`, `connexion:email`). Un seul bouton : « Recevoir mon code ».
2. **Code** : « Code envoyé à … », 6 cases. Un seul vrai champ (`autocomplete="one-time-code"`, `inputmode="numeric"`, 16 px pour qu'iOS ne zoome pas) posé sur les cases : saisie, collage (même « Code : 123 456 »), remplissage automatique iOS/Android et effacement passent par lui. Au 6e chiffre, la connexion part seule (`verifyOtp`, type `email`). Code faux ou expiré : « Code incorrect ou expiré. » sous les cases, qui se vident. « Renvoyer le code » après 30 s ; « Changer d'adresse » revient à l'email. Si le téléphone recharge la page au retour du mail, l'écran du code revient (`sessionStorage`, une heure au plus).
3. **Mail** : le code en grand et une phrase, aucun lien (`supabase/templates/magic_link.html` et `confirmation.html` pour une première connexion). Valable 1 heure (`otp_expiry`), un renvoi toutes les 30 s au plus (`max_frequency`).
4. **Session** : gardée sur l'appareil (`localStorage`, jeton renouvelé seul) jusqu'à « Se déconnecter », qui ne ferme que cet appareil.
5. **Anciens liens magiques** (expirés, déjà servis, ouverts ailleurs) : la page de connexion habituelle, adresse pré-remplie si l'appareil la connaît ; jamais une erreur. Un ancien lien encore valable connecte toujours (flux « implicit »).
6. **Invitation** : écran Profs, « Préparer l'invitation » ouvre un brouillon dans la messagerie du superviseur, avec le lien du site et `?email=` ; rien ne part sans lui. Le lien n'expire jamais (aucun jeton). Texte dans `js/lien-connexion.js` (`mailInvitation`), le même que `supabase/templates/invite.html`.

## Gérer les profs

Écran **Profs** (dans la Nav, superviseur seulement) : ajouter, modifier, assigner des exercices, préparer l'invitation (brouillon de mail, voir « Connexion par code »), désactiver ou réactiver. Pas de bouton « Enregistrer » : prénom, nom (en quittant le champ), rôle (avec « Annuler ») et exercices s'enregistrent seuls. Changer l'adresse et désactiver un compte demandent une confirmation ; seul un nouveau prof a son bouton « Ajouter le prof ».

- Un prof ne se supprime jamais : désactivé, il garde ses notes, commentaires et calques.
- Désactiver un prof ou changer son email ferme ses sessions en cours.
- Garde-fous, dans la base : un superviseur ne peut ni se désactiver, ni changer son propre rôle ou email ; il reste toujours au moins un superviseur actif.
- Les comptes de test (`compte_test`) n'écrivent que sur l'élève TEST et sont ignorés par Promo et l'export.

Première installation seulement (aucun superviseur en base) : copier `supabase/seed_profs.example.sql` en `supabase/seed_profs.sql` (jamais commité : vrais emails), le remplir et le coller dans le SQL Editor du tableau de bord Supabase.

## Élèves

### Synchroniser la liste depuis le Drive

Les noms des élèves ne sont jamais commités (`supabase/*.local.sql` est dans `.gitignore`).

```sh
node scripts/sync-eleves.mjs <id du dossier> <clé JSON du compte de service> > supabase/eleves.local.sql
supabase db query --linked -f supabase/eleves.local.sql
```

L'id du dossier est à la fin de son adresse dans le Drive. Il n'est pas dans le code : ce dépôt est public.

Ré-exécutable : ajoute les nouveaux dossiers, met à jour nom et prénom, ne touche pas au département.

### Renseigner le département

```sql
update public.eleves set departement = 'chara'  where nom = 'NOM' and prenom = 'Prenom';
update public.eleves set departement = 'enviro' where nom = 'NOM' and prenom = 'Prenom';
```

Garder ces lignes dans un fichier `supabase/*.local.sql` (ignoré par git). Tant que le département est vide, l'élève est traité comme concerné par tous les exercices.

### Élève de test

Un élève de test sert à vérifier l'outil sans toucher aux dossiers des élèves : nom `TEST`, département `chara`, dossier Drive personnel partagé avec le compte de service (hors LIVRAISON_VFX1, donc ignoré par `sync-eleves.mjs`).

Il n'apparaît dans aucune liste : ni Promo, ni J/K, ni Accueil, ni l'export. On l'ouvre par son lien direct (`eleve.html?id=…`), comme le fait le contrôle en ligne avec Prof Test.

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

## Écran Élève : deux vues

Boutons en haut, ou touche **T** (inactive pendant la saisie) ; choix gardé d'un élève à l'autre.

- **Exercice** (par défaut) : les seuls fichiers de l'exercice ouvert, en grandes vignettes ; captures repliées dessous.
- **Tout le rendu** : toute la livraison, dossier par dossier ; les fichiers de l'exercice ressortent, les autres sont atténués.

Un clic ouvre le fichier, sans changer d'exercice ni de grille. Aucun fichier ouvert : les vignettes prennent toute la largeur. Google coupe les liens de miniature au bout de quelques heures : une vignette refusée redemande toute seule un lien neuf (deux essais, une relecture du Drive par minute au plus), puis affiche l'extension.

## Visionneuse et annotations

Un clic sur un JPG ou un PNG l'ouvre au centre de l'écran Élève. Un MP4 s'ouvre dans la visionneuse vidéo (ci-dessous). Les autres fichiers affichent leurs infos et un bouton « Ouvrir dans Drive ».

| Touche | Action |
|---|---|
| V | Déplacer (clic-glisser) |
| B | Pinceau |
| A | Flèche |
| R | Rectangle |
| X | Texte (clic, saisie, Entrée valide, Échap annule) |
| E | Gomme (seulement ses propres annotations) |
| 1 à 6 | Couleur : rouge, orange, jaune, vert, bleu, blanc |
| F | Ajuster l'image à la zone |
| H | Masquer / afficher les annotations |
| Molette | Zoom (centré sur le curseur) |
| Espace maintenu | Déplacer avec n'importe quel outil |
| Ctrl+Z / Cmd+Z | Annuler sa dernière action sur l'image |
| ← / → | Fichier précédent / suivant sur une image ; image par image sur une vidéo ou en Séquence |
| ↑ / ↓ | Fichier précédent / suivant, partout (vidéos et Séquence comprises) |
| Échap | Retour au Tableau, si le fichier y a été ouvert |
| J / K | Élève suivant / précédent |

- Pendant la saisie d'un texte (et dans tout champ de saisie), aucun raccourci ne se déclenche.
- L'image n'est jamais modifiée : les annotations sont dessinées par-dessus (SVG).
- Une ligne de `annotations` par forme ; coordonnées relatives à l'image (0..1), épaisseur et taille du texte relatives au plus grand côté : rendu identique quels que soient le zoom et l'écran. Format : `js/formes.js`.
- Survol d'une forme : nom du prof et date.
- Chaque forme est enregistrée dès qu'elle est terminée (« Enregistré ») ; en cas d'erreur elle est retirée de l'écran.

### Calques

Sous la notation, toujours visibles quand une image est ouverte ; le premier de la liste est au-dessus.

- **+** en crée un ; le premier trait crée « Calque 1 » tout seul. Les dessins vont sur le calque **actif** (un clic pour le choisir).
- Double-clic : renommer. Glisser : réordonner. Œil : afficher ou masquer. Curseur : opacité du calque actif. Corbeille : supprimer, avec ses dessins (confirmation, sauf calque vide).
- Un calque appartient à un élève, un fichier, un **exercice** et un **prof** : la même image ouverte dans un autre exercice a d'autres calques.
- Ceux des autres profs sont groupés par prof, verrouillés, et masqués à chaque ouverture ; l'œil les affiche. Le superviseur les voit d'emblée, sans pouvoir les modifier.

## Review vidéo

Un clic sur un MP4, dans n'importe quel exercice, l'ouvre au centre de l'écran Élève.

| Touche | Action |
|---|---|
| Espace | Lecture / pause |
| ← → | Image précédente / suivante de la vidéo |
| ↑ ↓ | Fichier précédent / suivant |
| Maj + ← → | Reculer / avancer d'une seconde |
| L | Boucle |
| C | Commenter l'image (Entrée enregistre, Maj+Entrée va à la ligne, Échap annule) |

- **Numéro d'image** : la première est la 0. La cadence et l'instant de chaque image sont **lus dans le fichier** (les élèves livrent en 24, 25 ou 30 i/s) ; à défaut, la cadence de l'exercice (24).
- Un commentaire garde le numéro de l'image. Pour l'afficher, la vidéo est amenée au milieu de cette image : même résultat sur tous les postes. Après chaque saut, l'outil vérifie l'image affichée (Safari se trompe parfois) et recommence si besoin.
- Un commentaire appartient à un élève, un fichier, un **exercice** et un **prof**. Un prof ne voit que les siens. Le superviseur voit tout, en lecture seule pour ceux des autres, avec un menu par prof quand ils sont plusieurs.
- Les commentaires sont sous la notation, à droite. Le champ est toujours là : y entrer (ou **C**) met en pause et retient l'image. Un commentaire commencé n'est jamais perdu sans confirmation ; un commentaire supprimé peut être rétabli (« Annuler »).
- Un clic sur un commentaire, ou sur son repère de la frise, met en pause et y va. Chacun ne modifie et ne supprime que les siens (RLS).
- Après un clic n'importe où, les flèches reviennent à la vidéo, sinon elles changeraient la note qu'on vient de poser. Une échelle de note atteinte avec Tab les garde.
- **Lecture progressive** : `<video>` ne sait pas envoyer le jeton Google. Elle lit une adresse du site que `sw-video.js` (service worker) intercepte ; il demande les octets à la page, qui les lit chez Google par morceaux de 2 Mo et les garde en mémoire. Sans service worker : téléchargement complet.
- .mov, MP4 abîmé ou faux : message et lien Drive.

Ordre des flèches : celui de la colonne des médias, captures comprises (une capture repliée s'ouvre) ; pour un fichier ouvert depuis le Tableau, celui de la livraison. Pas de retour au début après le dernier. Rien ne se déclenche pendant une saisie ni dans un menu ouvert.

## Tableau

« Tableau » (au-dessus de l'image) : toute la livraison de l'élève sur une grande surface, un bloc par dossier, dans l'ordre de l'arborescence, disposés pour tout montrer le plus grand possible. Rien ne se déplace ni ne s'enregistre : le Drive fait foi. Les fichiers de l'exercice ressortent, les autres sont atténués ; le nom apparaît au survol.

| Geste ou touche | Action |
|---|---|
| Glisser, deux doigts, flèches (Maj : plus loin) | Se déplacer |
| Pincer, Ctrl + molette, + / − | Zoomer (sous le curseur) |
| F, bouton « Tout voir » | Tout voir |
| Clic | Choisir une carte |
| Double-clic, Entrée | Ouvrir en Image ou en Séquence |
| Échap ou « Tableau » | Revenir au même endroit, le dernier fichier regardé marqué |

Le Tableau reste ouvert d'un élève à l'autre (J / K) jusqu'à ce qu'on le ferme (✕).

## Disposition de l'écran Élève

- Au-dessus de l'image : seulement le choix de la vue (Image · Comparer · Séquence · Tableau).
- En tête de la colonne des fichiers : « Exercice / Tout le rendu » et le bouton qui replie la colonne (une fois repliée, il passe au début de la barre au-dessus de l'image).
- Le nom du fichier n'est pas affiché en permanence : au survol de l'image, il apparaît en capsule en haut à gauche ; au survol d'une vignette, en bulle (en Comparer, les deux noms au survol, chacun au-dessus de sa moitié). Sur téléphone, il est en tête du menu ⋯ de l'image.
- Partout (titre, vignettes, Comparer, menus, Tableau), un nom s'affiche sans le préfixe NOM_Prénom de l'élève, l'extension plus discrète, et ne passe à la ligne qu'aux séparateurs (`_`, `-`, `.`) : jamais au milieu d'un mot, jamais de « … » (`nomFichier` dans `js/dom.js`).
- Sur l'image : une capsule translucide en haut à droite (Ouvrir dans Drive, fermer ; en Comparer : mode, choix des fichiers, inverser, fermer), « Enregistré » en face, en haut à gauche, et les outils de dessin en bas.
- Ce qui flotte est concentrique : capsule de 40 px, boutons ronds de 32 centrés (4 px en haut, en bas et sur les côtés), 4 px entre deux boutons ; posée à 12 px (space-3) du bord, et tout ce qui flotte sur un même bord sur la même ligne.
- « Sombre » est dans le menu du nom, en haut à droite, sur tous les écrans.
- Tous les menus s'ouvrent dans une couche au-dessus de tout (posés à la fin de la page, `menu()` dans `js/charte.js`) : jamais coupés par l'en-tête ou un panneau, surface pleine, sous leur bouton ou au-dessus si la place manque en bas. Ni séparateur en tête ou en fin, ni retrait à gauche quand aucune ligne n'a d'icône ou de coche.
- Quand la place manque, dans l'ordre : les actions secondaires passent dans « Plus d'options » (⋯), puis les choix segmentés deviennent des menus déroulants, puis la notation passe sous l'image (fenêtre de 1000 px ou moins). Aucun texte ne passe à la ligne dans une capsule ; aucun nom n'est coupé.

## Règles de notation

- **« Avant de corriger »** s'ouvre au premier élève d'un exercice, au plus une fois par jour et par exercice (`regles:vues` dans le navigateur) : les niveaux et leur phrase, les critères actifs de l'exercice (repliés : un clic ouvre la définition), comment ça marche (gestes sur téléphone, raccourcis sur ordinateur), « Commencer la correction ». « Ne plus afficher » vaut pour ce navigateur (`regles:jamais`).
- Le bouton **i** de l'en-tête de la notation (ordinateur et téléphone) rouvre ces règles à tout moment.
- Un clic sur le **nom d'un critère** déplie sa définition sur place.
- Le rappel « Un commentaire vidéo individuel est aussi attendu pour chaque élève. » est prêt mais éteint : `RAPPEL_COMMENTAIRE_VIDEO` dans `js/regles.js`.
- Les textes des niveaux et des critères sont dans `js/regles.js`, tels que fournis.

## Épuré

Un écran montre ce qui sert au moment présent ; le reste vient au survol (ordinateur) ou sur demande.

- **Noms de fichiers** : au survol (voir plus haut) ; sur téléphone, dans le menu ⋯ avec « Ouvrir dans Drive ».
- **Écran Élève** : la position « 33 / 35 » est dans la bulle des flèches d'élève ; les nombres de fichiers et l'en-tête de la colonne viennent au survol de la colonne ; « À noter » n'est plus écrit sous un critère sans note ; « Captures » sans compte ; plus d'aide « Le premier trait crée Calque 1 ».
- **Accueil** : plus de compteurs de section ; un prof qui n'a qu'un exercice ne voit plus la liste « À corriger » (l'action principale suffit) ; les nouveaux dépôts ne s'écrivent que s'il y en a ; « Lecture du Drive… » et « Aucun nouveau dépôt » ne s'affichent plus.
- **Promo** : « Drive lu à … » et « Actualiser » viennent au survol de la barre du haut (une erreur de lecture reste affichée) ; sur téléphone, seul « Actualiser ».
- **Exercices, Profs** : les compteurs de section et le « N critères notés » de chaque ligne (dans sa bulle) ; les textes d'aide viennent au survol de leur section, sauf l'avertissement sur les dossiers partagés.
- Sur un écran tactile, rien ne s'affiche « au survol » : iOS avalerait le premier tap (toutes ces règles sont sous `@media (hover: hover)`).

## Sur téléphone

Sur un téléphone en portrait (moins de 700 px de large), on note ; la gestion reste sur ordinateur (`js/telephone.js`, blocs `max-width: 699.98px` des CSS). Au-delà, rien ne change.

- **Écran Élève** : en-tête sur une ligne (‹, le nom, l'exercice). L'image en haut ; glisser à gauche ou à droite = fichier suivant ou précédent, compteur « 3 / 12 » en capsule translucide ; pincer = zoom, double tap = ajuster ; tap = plein écran, un autre tap pour revenir. Vidéos : une frise qu'on tire au doigt sur toute sa hauteur, un gros bouton Lecture / Pause (56 px) entre image précédente et suivante, le numéro de l'image ; vitesse et boucle dans le menu ⋯ ; un tap sur la vidéo la met en pause, glisser = fichier voisin. Sous l'image, les fichiers en bande défilante, le courant marqué.
- **Feuille de notation** posée en bas, à trois crans, qu'on tire par sa poignée (un tap l'ouvre ou la réduit) : réduite (« Notation · 4 / 8 critères » et élève précédent / suivant), à mi-hauteur par défaut (les critères défilent, l'image reste visible au-dessus), pleine (jusqu'au commentaire général). Le cran est gardé d'un élève à l'autre. Chaque critère a un **curseur à six crans** (de Trop Insuffisant à Excellent) : on le tire, la goutte se pose sur le cran le plus proche et le nom du niveau s'affiche en grand pendant le geste ; un tap pose directement un cran. Tirer un curseur ne fait ni défiler la feuille ni changer d'image ; un geste vertical fait défiler sans noter. Non Rendu et Triche restent deux boutons ; « Tout en Non Rendu » est en fin de liste. À côté de « Notation · … », le bouton i (règles).
- **Accueil** : une colonne ; l'action principale en bas, grande, au-dessus de la Nav en barre (absente de l'écran Élève).
- « Disponible sur ordinateur » : Profs, Exercices, l'export vers le Sheet, Comparer, Tableau et le dessin sur l'image (dans le menu ⋯ de l'image).
- Zones tactiles d'au moins 44 px ; encoche et barre d'accueil respectées (`viewport-fit=cover`, `safe-area`). Vérifié de 360 à 430 px de large : aucun contrôle n'en recouvre un autre.
- Un tap hors d'un menu ouvert le ferme, sans rien déclencher dessous.

## Comparaison

« Comparer » (au-dessus de l'image) : deux images, ou deux vidéos, du même élève. Ouverts d'office : Brut ↔ Comp s'il y en a un de chaque dans DELIVERY, sinon Layout ↔ rendu, sinon le fichier ouvert et son voisin ; un fichier déjà ouvert passe devant. Les deux se choisissent dans le menu « Choisir les fichiers… » (noms complets) ; leurs noms sont écrits en bas de l'image, avant à gauche, après à droite.

- **Côte à côte** ou **volet** (on tire l'image : avant à gauche, après à droite) ; **M** bascule, **Échap** quitte, ⇄ inverse.
- Vidéos : mêmes raccourcis que la review. Elles sont calées sur le **temps** : exactement en pause, à une image près en lecture. Si les cadences ou les durées diffèrent, un statut orange le dit à côté du timecode.
- **C** commente le fichier « après », à l'image affichée. Pas de dessin en comparaison.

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

- **Dossiers** : zéro, un ou plusieurs par exercice ; le superviseur les règle sur l'écran **Exercices**, avec les critères actifs. **Aucun dossier = rendu hors Drive** : pas de vignettes, la grille seule ; colonne Livraison « hors Drive ».
- **Tri** : quand deux exercices partagent un dossier, chacun ne garde que ses fichiers (voir « Fichiers livrés »). Ceux de l'exercice voisin restent dans « Tout le rendu ».
- **Sélecteur d'exercice** en haut de Promo et de l'écran Élève ; choix mémorisé dans le navigateur. Tout suit l'exercice : grille, fichiers mis en avant, colonnes Livraison et Correction, export.
- **Critères actifs par exercice** : réglés par le superviseur sur l'écran **Exercices**. Même grille de niveaux pour tous.
- **Non concerné** : un exercice réservé à un département affiche « Non concerné » pour les élèves de l'autre département (grille, Promo). Département vide : l'élève est traité comme concerné.

**Notation (écran Élève, à droite)**

- Six traits par critère : Trop Insuffisant → Insuffisant → Satisfaisant → Bien → Très Bien → Excellent. Un clic note, **enregistré au relâchement** ; au survol, le niveau visé s'affiche en toutes lettres, puis sa description à côté.
- **Non noté** : traits éteints, « À noter » — jamais un niveau par défaut.
- **Non Rendu**, **Triche** et **Effacer** apparaissent au survol du critère. Recliquer sur le bouton actif retire la note.
- Clavier sur une échelle sélectionnée : ← → (enregistré après une courte pause), Début / Fin, Suppr pour effacer.
- Commentaire général enregistré automatiquement ; replié tant qu'il est vide ; « Tout en Non Rendu » dans le menu ⋯, avec « Annuler » juste après ; survol du nom d'un critère : dernier correcteur et date.
- Colonne de droite (notation, calques) masquable : bouton ou **G**. Colonne des médias : bouton ou **P**. États mémorisés ; J / K attendent la fin des enregistrements.

**Promo et export**

- Colonne **Livraison** : statut de l'élève pour l'exercice (« n fichiers », « rien de reconnu… », « hors Drive », « non concerné ») ; total de la livraison en info-bulle. Colonne **Correction** : critères notés / actifs.
- **Copier pour le Sheet** : un bloc de 34 lignes × 11 colonnes (critères de D à N, toujours les mêmes), à coller en **D4** de l'onglet de l'exercice, dont le nom est affiché sous le bouton (`exercices.onglet_sheet`). Ni en-tête ni noms ; élèves par NOM puis Prénom, `TEST` et notes des comptes de test exclus ; libellés exacts de la liste du Sheet. **Case vide** si le critère est désactivé, non noté, ou l'élève non concerné : le collage écrase ce qui existe. Si la base ne compte pas 34 élèves, rien n'est copié (les lignes se décaleraient).
- La base refuse un critère ou un niveau absent de la grille ; `prof_id` garde le dernier correcteur.

## Lecture du Drive

- LIVRAISON_VFX1 est sur un **Drive partagé** : chaque appel passe `supportsAllDrives=true` et `includeItemsFromAllDrives=true`.
- **Accès** : un compte de service Google, Lecteur sur LIVRAISON_VFX1 et sur le dossier de test. Sa clé est un secret Supabase ; la fonction `jeton-drive` en tire un jeton **en lecture seule**, valable une heure au plus, et ne le remet qu'à un prof connecté et actif. Le navigateur lit ensuite Google directement : rien ne transite par Supabase. Ni clé API, ni lien public. Un prof désactivé peut garder jusqu'à une heure un jeton déjà reçu.
- Google bloque les réseaux qui font trop de requêtes : les dossiers demandés ensemble sont lus ensemble (jusqu'à 40 par requête), soit une quinzaine de requêtes pour la promo.
- **Nouveaux dépôts** : le Drive est relu en arrière-plan toutes les 3 minutes (Promo et Élève) et à chaque ouverture d'élève. Les nouveaux fichiers s'ajoutent au bout de leur dossier, marqués « Nouveau » ; rien ne bouge sous la souris (au besoin ils attendent qu'elle s'écarte) et la visionneuse n'est pas touchée. Un fichier retiré du Drive reste grisé à sa place jusqu'au prochain affichage.
- **Lecture préparée** : la liste d'un dossier élève demande trois requêtes Drive l'une après l'autre (environ 3 s, latence de Google). L'accueil lit donc à l'avance le prochain élève de chaque exercice à corriger, et l'écran Élève l'élève suivant (J) : le clic les affiche aussitôt. Sinon (lien ouvert dans un nouvel onglet), le milieu de l'écran dit « Connexion au Drive… » puis « Lecture du Drive… » ; le nom et la grille sont déjà là.
- Cache de session (`sessionStorage`) partagé par Promo et Élève : changer de page ou d'élève (J/K) affiche tout de suite la dernière lecture. Le bouton **Actualiser** relit tout (Promo) ou l'élève affiché (Élève). Un nouvel onglet relit le Drive ; une lecture de plus de 30 minutes aussi, pour ne jamais garder de lien de miniature expiré.

## Versions du site

Chaque commit passe par `.githooks/pre-commit`, qui lance `scripts/versionner.mjs` : une empreinte de tous les fichiers est ajoutée à leurs adresses (`?v=…`, via une *import map* dans chaque page) et écrite dans `version.json`. Plus besoin de vider le cache. Une page ouverte depuis une copie ancienne se recharge seule, avant que le prof n'ait rien touché ; une page déjà en service affiche « Nouvelle version — Recharger » et attend la fin des enregistrements.

À faire une fois par copie du dépôt : `git config core.hooksPath .githooks`.

## Compte prof de test

Une ligne de `profs` avec `compte_test = true` : simple prof, en `.invalid` (aucun mail possible), jamais supprimable (la base refuse), désactivable avec `actif = false`. La base ne le laisse écrire que sur l'élève TEST ; Promo et l'export ignorent ses notes.

## Mise en place (une seule fois)

Prérequis : [Supabase CLI](https://supabase.com/docs/guides/cli) connectée (`supabase login`).

```sh
supabase link --project-ref psehrxczkttyzezdesvx
supabase db push                     # tables, RLS, hook de création de compte
supabase config push                 # Auth : redirections, hook, mails, SMTP
```

Le mot de passe de la base est dans `.env.local` (non commité). Si Docker n'est pas lancé et que la CLI s'en plaint, préfixer par `DOCKER_CONTEXT=default`.

### Accès au Drive (compte de service)

Clé JSON gardée **hors du dépôt** (`cle.json` ci-dessous). À refaire seulement si on change de clé :

```sh
umask 077; printf 'GOOGLE_COMPTE_SERVICE=%s\n' "$(base64 -i cle.json | tr -d '\n')" > secret.tmp
supabase secrets set --env-file secret.tmp; rm secret.tmp
supabase functions deploy jeton-drive --use-api --no-verify-jwt
```

### Mail (SMTP Resend)

Le SMTP par défaut de Supabase n'envoie qu'aux membres de l'équipe du projet. Les mails partent donc par Resend, expéditeur `correction@send.hizaya.io` (domaine `send.hizaya.io`, déjà vérifié dans Resend). La clé Resend n'est jamais commitée : `config.toml` la lit dans la variable `RESEND_SMTP_KEY`.

```sh
export RESEND_SMTP_KEY=re_xxx   # ou la mettre dans .env.local
supabase config push
```

## Développement local

```sh
scripts/serveur-local.sh      # puis http://localhost:8000
```

Sert une copie des seuls fichiers publics, sur 127.0.0.1. Ne jamais lancer un serveur à la racine du projet : il exposerait `.env.local` au réseau.

`http://localhost:8000/**` est dans les URLs de redirection autorisées.

## Déploiement

GitHub Pages sert la branche `main` à la racine : https://hizayatech.github.io/new3dge-correction/
