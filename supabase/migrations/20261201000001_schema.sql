-- Outil de correction New3dge — Étape 1 : schéma
-- Ordre : profs → fonctions d'accès (qui lisent profs) → autres tables (qui les utilisent en défaut).

-- ---------------------------------------------------------------------------
-- profs : les personnes autorisées à se connecter
-- ---------------------------------------------------------------------------
create table public.profs (
  id         uuid primary key default gen_random_uuid(),
  email      text not null unique check (email = lower(email)),
  nom        text not null,
  role       text not null default 'prof' check (role in ('prof', 'superviseur')),
  actif      boolean not null default true,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Fonctions d'accès. SECURITY DEFINER : elles lisent profs sans passer par ses
-- propres règles RLS (évite la récursion). search_path vide : noms qualifiés.
-- ---------------------------------------------------------------------------

-- Id du prof actif correspondant à l'email du jeton, sinon NULL.
create function public.current_prof_id()
returns uuid
language sql stable security definer
set search_path = ''
as $$
  select p.id
  from public.profs p
  where p.email = lower(auth.jwt() ->> 'email')
    and p.actif
$$;

-- Vrai si l'utilisateur connecté est un superviseur actif.
create function public.is_superviseur()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profs p
    where p.email = lower(auth.jwt() ->> 'email')
      and p.actif
      and p.role = 'superviseur'
  )
$$;

-- Appelable sans être connecté : dit seulement si un email est autorisé.
create function public.prof_autorise(p_email text)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profs p
    where p.email = lower(trim(p_email))
      and p.actif
  )
$$;

-- Trigger générique : met à jour updated_at.
create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end
$$;

-- ---------------------------------------------------------------------------
-- eleves
-- ---------------------------------------------------------------------------
create table public.eleves (
  id              uuid primary key default gen_random_uuid(),
  nom             text not null,
  prenom          text not null,
  departement     text check (departement in ('chara', 'enviro')),
  drive_folder_id text unique,
  created_at      timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- grilles : critères et niveaux, en listes ordonnées
--   criteres : [{"code": "compo", "libelle": "Composition"}, ...]
--   niveaux  : [{"code": "A", "libelle": "Acquis", "description": "..."}, ...]
-- ---------------------------------------------------------------------------
create table public.grilles (
  id         uuid primary key default gen_random_uuid(),
  nom        text not null,
  criteres   jsonb not null default '[]'::jsonb check (jsonb_typeof(criteres) = 'array'),
  niveaux    jsonb not null default '[]'::jsonb check (jsonb_typeof(niveaux) = 'array'),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- exercices
-- ---------------------------------------------------------------------------
create table public.exercices (
  id         uuid primary key default gen_random_uuid(),
  nom        text not null,
  date       date,
  grille_id  uuid references public.grilles (id) on delete restrict,
  cadence    integer not null default 24 check (cadence > 0),  -- images/s, pour l'image par image
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- evaluations : une note par élève, exercice et critère.
-- Tout prof actif peut noter ou corriger ; prof_id = dernier correcteur.
-- ---------------------------------------------------------------------------
create table public.evaluations (
  id          uuid primary key default gen_random_uuid(),
  eleve_id    uuid not null references public.eleves (id) on delete cascade,
  exercice_id uuid not null references public.exercices (id) on delete cascade,
  critere     text not null,   -- code du critère dans la grille
  niveau      text,            -- code du niveau dans la grille
  commentaire text,
  prof_id     uuid not null default public.current_prof_id() references public.profs (id),
  updated_at  timestamptz not null default now(),
  unique (eleve_id, exercice_id, critere)
);

create index evaluations_exercice_idx on public.evaluations (exercice_id);

-- Force prof_id = prof connecté à chaque écriture (dernier correcteur).
-- coalesce : garde la valeur fournie quand on écrit depuis l'éditeur SQL (pas de jeton).
create function public.evaluations_dernier_correcteur()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.prof_id    := coalesce(public.current_prof_id(), new.prof_id);
  new.updated_at := now();
  return new;
end
$$;

create trigger evaluations_dernier_correcteur
  before insert or update on public.evaluations
  for each row execute function public.evaluations_dernier_correcteur();

-- ---------------------------------------------------------------------------
-- annotations : dessins et textes posés sur une image ou une frame
-- ---------------------------------------------------------------------------
create table public.annotations (
  id            uuid primary key default gen_random_uuid(),
  drive_file_id text not null,
  eleve_id      uuid not null references public.eleves (id) on delete cascade,
  prof_id       uuid not null default public.current_prof_id() references public.profs (id),
  frame         integer check (frame >= 0),   -- NULL pour une image fixe
  contenu       jsonb not null,               -- traits et textes
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index annotations_fichier_idx on public.annotations (drive_file_id);
create index annotations_eleve_idx   on public.annotations (eleve_id);

create trigger annotations_updated_at
  before update on public.annotations
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- commentaires_video : commentaires posés sur un numéro de frame
-- ---------------------------------------------------------------------------
create table public.commentaires_video (
  id            uuid primary key default gen_random_uuid(),
  drive_file_id text not null,
  eleve_id      uuid not null references public.eleves (id) on delete cascade,
  prof_id       uuid not null default public.current_prof_id() references public.profs (id),
  frame         integer not null check (frame >= 0),
  texte         text not null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index commentaires_video_fichier_idx on public.commentaires_video (drive_file_id);
create index commentaires_video_eleve_idx   on public.commentaires_video (eleve_id);

create trigger commentaires_video_updated_at
  before update on public.commentaires_video
  for each row execute function public.set_updated_at();
