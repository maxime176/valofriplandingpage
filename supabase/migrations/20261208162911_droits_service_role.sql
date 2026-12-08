-- Rôle serveur (scripts d'administration, migration) : accès complet, comme le prévoit Supabase.
grant select, insert, update, delete on public.pieces, public.bales, public.referentiel to service_role;
