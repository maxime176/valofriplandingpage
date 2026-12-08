-- « Vendu sur » n'a de sens que pour une pièce vendue.
alter table public.pieces
  add constraint vendu_sur_si_vendu check (vendu_sur is null or etape = 'vendu');
