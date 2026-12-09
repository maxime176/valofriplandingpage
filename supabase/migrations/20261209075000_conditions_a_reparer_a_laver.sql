-- Deux conditions manuelles de plus : « à réparer » et « à laver ».
alter table public.pieces drop constraint pieces_condition_manuelle_check;
alter table public.pieces add constraint pieces_condition_manuelle_check
  check (condition_manuelle in ('ok', 'à laver', 'à réparer', 'trou', 'tache', 'bouilli', 'usé / bouloché', 'invendable'));
