// Éléments attendus dans la livraison VFX1, par département.
// Source : message « Livraison de vos projets » envoyé aux élèves.
//
// Convention de nommage : NOM_Prenom_ELEMENT_Detail.ext
// Les motifs ci-dessous décrivent ce qui suit « NOM_Prenom_ ». La comparaison
// ignore la casse, les accents, les « _ », « - » et espaces : « MAIN_34 »
// reconnaît aussi « main_3-4 ». Un fichier est reconnu si son nom COMMENCE par
// l'un des motifs (« SH030_FINAL » reconnaît « SH030_FINAL_Comp »).
//
// Types d'éléments :
//   motifs      : au moins un fichier dont le nom commence par l'un des motifs
//   captures    : deux fichiers « <ELEMENT>_…LayerManager » et « <ELEMENT>_…AssetTracking »
//   toutFichier : n'importe quel fichier rangé dans `dossier`
// `dossier` : où le fichier doit être rangé (null = pas de contrainte).
// `affichage` : pour les captures, dossier (donc exercice) sous lequel la ligne s'affiche.

export const DEPARTEMENTS = ['chara', 'enviro'];

const TOUS = ['chara', 'enviro'];
const CHARA = ['chara'];
const ENVIRO = ['enviro'];

// Arborescence créée pour chaque élève (ordre d'affichage).
export const ARBORESCENCE = [
  'CHARA/ASSET', 'CHARA/GROOM', 'CHARA/MAIN', 'DELIVERY', 'ENVIRO/ASSET', 'ENVIRO/MAIN', 'FX',
];

const variantes = (elements, detail) => elements.map((e) => `${e}_${detail}`);
const CHAUSSURES = ['CHAUSSURES', 'CHAUSSURE'];
const VESTE_OU_MANCHE = ['VESTE', 'MANCHE'];

const shot030 = ['First', 'Mid', 'Last'].flatMap((frame) =>
  ['Beauty', 'Gloss', 'Normal', 'Diffuse'].map((passe) => ({
    id: `sh030-${frame}-${passe}`.toLowerCase(),
    dossier: 'ENVIRO/MAIN',
    libelle: `Shot 030 — ${frame.toLowerCase()} · ${passe.toLowerCase()}`,
    depts: ENVIRO,
    motifs: [`SH030_${frame}_${passe}`],
  })),
);

export const ATTENDUS = [
  // CHARA/ASSET
  { id: 'chaussures-34avant', dossier: 'CHARA/ASSET', libelle: 'Chaussures — 3/4 avant', depts: TOUS, motifs: variantes(CHAUSSURES, '34Avant') },
  { id: 'chaussures-34arriere', dossier: 'CHARA/ASSET', libelle: 'Chaussures — 3/4 arrière', depts: TOUS, motifs: variantes(CHAUSSURES, '34Arriere') },
  { id: 'veste-34avant', dossier: 'CHARA/ASSET', libelle: 'Veste entière — 3/4 avant', depts: CHARA, motifs: ['VESTE_34Avant'] },
  { id: 'veste-34arriere', dossier: 'CHARA/ASSET', libelle: 'Veste entière — 3/4 arrière', depts: CHARA, motifs: ['VESTE_34Arriere'] },
  { id: 'manche-34avant', dossier: 'CHARA/ASSET', libelle: 'Manche de veste — 3/4 avant', depts: ENVIRO, motifs: variantes(VESTE_OU_MANCHE, '34Avant') },
  { id: 'manche-34arriere', dossier: 'CHARA/ASSET', libelle: 'Manche de veste — 3/4 arrière', depts: ENVIRO, motifs: variantes(VESTE_OU_MANCHE, '34Arriere') },

  // CHARA/GROOM (charas)
  { id: 'groom-shot', dossier: 'CHARA/GROOM', libelle: 'Groom rendu dans le shot', depts: CHARA, motifs: ['GROOM_Shot', 'GROOM_Rendu'] },
  { id: 'groom-face', dossier: 'CHARA/GROOM', libelle: 'Turn groom — face', depts: CHARA, motifs: ['GROOM_Face'] },
  { id: 'groom-gauche', dossier: 'CHARA/GROOM', libelle: 'Turn groom — gauche', depts: CHARA, motifs: ['GROOM_Gauche'] },
  { id: 'groom-droite', dossier: 'CHARA/GROOM', libelle: 'Turn groom — droite', depts: CHARA, motifs: ['GROOM_Droite'] },
  { id: 'groom-dos', dossier: 'CHARA/GROOM', libelle: 'Turn groom — dos', depts: CHARA, motifs: ['GROOM_Dos'] },
  { id: 'groom-34avant', dossier: 'CHARA/GROOM', libelle: 'Turn groom — 3/4 avant', depts: CHARA, motifs: ['GROOM_34Avant'] },
  { id: 'groom-34arriere', dossier: 'CHARA/GROOM', libelle: 'Turn groom — 3/4 arrière', depts: CHARA, motifs: ['GROOM_34Arriere'] },
  { id: 'groom-guides', dossier: 'CHARA/GROOM', libelle: 'Guides dans le viewport', depts: CHARA, motifs: ['GROOM_Guides'] },

  // CHARA/MAIN
  { id: 'main-paume', dossier: 'CHARA/MAIN', libelle: 'Main — paume', depts: TOUS, motifs: ['MAIN_Paume'] },
  { id: 'main-dos', dossier: 'CHARA/MAIN', libelle: 'Main — dos', depts: TOUS, motifs: ['MAIN_Dos'] },
  { id: 'main-34', dossier: 'CHARA/MAIN', libelle: 'Main — 3/4', depts: TOUS, motifs: ['MAIN_34'] },
  { id: 'visage-face', dossier: 'CHARA/MAIN', libelle: 'Visage — face', depts: CHARA, motifs: ['VISAGE_Face'] },
  { id: 'visage-profil', dossier: 'CHARA/MAIN', libelle: 'Visage — profil', depts: CHARA, motifs: ['VISAGE_Profil'] },
  { id: 'visage-34', dossier: 'CHARA/MAIN', libelle: 'Visage — 3/4', depts: CHARA, motifs: ['VISAGE_34'] },

  // DELIVERY
  { id: 'delivery-layout', dossier: 'DELIVERY', libelle: 'Layout', depts: TOUS, motifs: ['SH030_LAYOUT'] },
  { id: 'delivery-brut', dossier: 'DELIVERY', libelle: 'Rendu brut avant compo', depts: TOUS, motifs: ['SH030_Brut'] },
  { id: 'delivery-final', dossier: 'DELIVERY', libelle: 'Rendu final compositingé', depts: TOUS, motifs: ['SH030_FINAL'] },

  // ENVIRO/ASSET
  { id: 'enviro-assets', dossier: 'ENVIRO/ASSET', libelle: "Modules et assets d'enviro", depts: TOUS, toutFichier: true },

  // ENVIRO/MAIN (enviros)
  ...shot030,

  // FX
  { id: 'mur-v1', dossier: 'FX', libelle: 'Mur — version 1 (V-Ray)', depts: TOUS, motifs: ['MUR_V01', 'MUR_V1'] },
  { id: 'mur-v2', dossier: 'FX', libelle: 'Mur — version 2 (V-Ray)', depts: TOUS, motifs: ['MUR_V02', 'MUR_V2'] },
  { id: 'mur-v3', dossier: 'FX', libelle: 'Mur — version 3 (V-Ray)', depts: TOUS, motifs: ['MUR_V03', 'MUR_V3'] },
  { id: 'tente-flipbook', dossier: 'FX', libelle: 'Flipbook de la tente (1920x1080, HD)', depts: TOUS, motifs: ['TENTE_Flipbook'] },

  // Captures Layer Manager + Asset Tracking, une ligne par élément rendu.
  { id: 'captures-veste', dossier: null, affichage: 'CHARA/ASSET', groupe: 'Captures', libelle: 'Captures — veste / manche', depts: TOUS, captures: VESTE_OU_MANCHE },
  { id: 'captures-chaussures', dossier: null, affichage: 'CHARA/ASSET', groupe: 'Captures', libelle: 'Captures — chaussures', depts: TOUS, captures: CHAUSSURES },
  { id: 'captures-main', dossier: null, affichage: 'CHARA/MAIN', groupe: 'Captures', libelle: 'Captures — main', depts: TOUS, captures: ['MAIN'] },
  { id: 'captures-visage', dossier: null, affichage: 'CHARA/MAIN', groupe: 'Captures', libelle: 'Captures — visage', depts: CHARA, captures: ['VISAGE'] },
  { id: 'captures-groom', dossier: null, affichage: 'CHARA/GROOM', groupe: 'Captures', libelle: 'Captures — groom', depts: CHARA, captures: ['GROOM'] },
  { id: 'captures-sh030', dossier: null, affichage: 'DELIVERY', groupe: 'Captures', libelle: 'Captures — shot 030', depts: TOUS, captures: ['SH030'] },
  { id: 'captures-mur', dossier: null, affichage: 'FX', groupe: 'Captures', libelle: 'Captures — mur', depts: TOUS, captures: ['MUR'] },
];

// Les deux captures exigées pour chaque élément rendu.
export const TYPES_CAPTURE = [
  { cle: 'layermanager', libelle: 'Layer Manager' },
  { cle: 'assettracking', libelle: 'Asset Tracking' },
];

// Formats signalés : présents mais non lisibles dans le navigateur.
export const FORMATS_A_SIGNALER = {
  mov: 'Format .mov non lisible dans le navigateur : demander un MP4.',
  exr: 'EXR non affichable : demander un JPG.',
};
