-- Propriété « Kiabi » (oui / non) d'une pièce, saisie dans la fiche ou dans Analyses > Pièces.
alter table public.pieces add column kiabi boolean not null default false;

-- Colonne de saisie : modifiable par le compte connecté, comme les autres.
grant update (kiabi) on public.pieces to authenticated;

-- La date de dernière modification suit aussi ce champ.
create or replace function public.pieces_modifie_le()
 returns trigger
 language plpgsql
 set search_path to ''
as $function$
begin
  if (new.condition_manuelle, new.etape, new.plateformes, new.vendu_sur, new.chemin_photos,
      new.titre, new.description, new.categorie_vinted, new.prix_publication, new.kiabi)
     is distinct from
     (old.condition_manuelle, old.etape, old.plateformes, old.vendu_sur, old.chemin_photos,
      old.titre, old.description, old.categorie_vinted, old.prix_publication, old.kiabi) then
    new.modifie_le := now();
  end if;
  return new;
end;
$function$;
