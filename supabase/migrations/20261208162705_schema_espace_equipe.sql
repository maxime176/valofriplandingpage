-- Ticket 1 : schéma de l'espace d'équipe Valofrip (pièces, cartons, référentiel).

-- Pièces : colonnes de scan (jamais modifiées par le site) + colonnes de saisie.
create table public.pieces (
  ref                   text primary key,
  scanned               text not null,
  catalog               text,
  brand                 text,
  brand_tier            integer,
  size                  text,
  colors                text,
  gender                text,
  material              text,
  state                 text,
  sorting_label         text,
  sorting_nbr           integer,
  sorting_reason        text,
  decision_tree_version integer,
  price_helper          integer,
  price_v0              integer,
  price_v2              integer,
  price_confidence      double precision,
  defect_count          integer,
  defects_top           text,
  defects_bottom        text,
  validated             text,
  photo_url             text,

  condition_manuelle    text check (condition_manuelle in ('ok', 'trou', 'tache', 'bouilli', 'usé / bouloché', 'invendable')),
  etape                 text check (etape in ('non publié', 'packshot généré', 'brouillon', 'publié', 'vendu')),
  plateformes           text[] check (plateformes <@ array['Vinted', 'Vestiaire Collectif', 'Beebs', 'Le Bon Coin']::text[]),
  vendu_sur             text check (vendu_sur in ('Vinted', 'Vestiaire Collectif', 'Beebs', 'Le Bon Coin')),
  chemin_photos         text,
  titre                 text,
  description           text,
  categorie_vinted      text,
  prix_publication      numeric(10, 2) check (prix_publication >= 0),
  modifie_le            timestamptz
);

comment on table public.pieces is 'Une ligne par vêtement scanné de la tonne de test. Colonnes de scan figées ; colonnes de saisie modifiables depuis l''espace d''équipe.';

-- Cartons (bales).
create table public.bales (
  bale_serial integer primary key,
  blower      integer,
  bale        text,
  sealed_at   text,
  items       integer,
  closed_by   text,
  scenario    text
);

-- Référentiel : hypothèses de l'Excel, pesées, source. Repris tel quel en JSON.
create table public.referentiel (
  cle    text primary key,
  valeur jsonb not null
);

-- Date de dernière modification, posée dès qu'une colonne de saisie change.
create function public.pieces_modifie_le()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.condition_manuelle, new.etape, new.plateformes, new.vendu_sur, new.chemin_photos,
      new.titre, new.description, new.categorie_vinted, new.prix_publication)
     is distinct from
     (old.condition_manuelle, old.etape, old.plateformes, old.vendu_sur, old.chemin_photos,
      old.titre, old.description, old.categorie_vinted, old.prix_publication) then
    new.modifie_le := now();
  end if;
  return new;
end;
$$;

revoke execute on function public.pieces_modifie_le() from public, anon, authenticated;

create trigger pieces_modifie_le
before update on public.pieces
for each row execute function public.pieces_modifie_le();

-- Droits : rien pour les visiteurs ; lecture pour le compte connecté ; modification des seules colonnes de saisie.
alter table public.pieces enable row level security;
alter table public.bales enable row level security;
alter table public.referentiel enable row level security;

revoke all on public.pieces, public.bales, public.referentiel from anon, authenticated;
grant select on public.pieces, public.bales, public.referentiel to authenticated;
grant update (condition_manuelle, etape, plateformes, vendu_sur, chemin_photos,
              titre, description, categorie_vinted, prix_publication)
  on public.pieces to authenticated;

create policy "lecture connecté" on public.pieces for select to authenticated using (true);
create policy "saisie connecté" on public.pieces for update to authenticated using (true) with check (true);
create policy "lecture connecté" on public.bales for select to authenticated using (true);
create policy "lecture connecté" on public.referentiel for select to authenticated using (true);

-- Anti-pause : appelable sans connexion, ne touche à aucune donnée.
create function public.ping()
returns integer
language sql
stable
set search_path = ''
as $$ select 1 $$;

revoke execute on function public.ping() from public;
grant execute on function public.ping() to anon, authenticated;
