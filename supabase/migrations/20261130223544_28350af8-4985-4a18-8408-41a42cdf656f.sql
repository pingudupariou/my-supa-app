SELECT set_config('request.jwt.claims','{"sub":"8307b2af-e9f6-4bad-b84d-8f497644386b","role":"authenticated"}',true);
SET LOCAL ROLE authenticated;
DO $validate$
DECLARE import_result jsonb;
BEGIN
IF auth.uid() IS DISTINCT FROM '8307b2af-e9f6-4bad-b84d-8f497644386b'::uuid OR public.current_user_tab_access('sales-stats') IS DISTINCT FROM 'write' THEN RAISE EXCEPTION 'Compte propriétaire non autorisé'; END IF;
IF NOT EXISTS (SELECT 1 FROM public.price_import_sessions WHERE id='b84aee8c-f24f-4afc-b5a8-e3929346c9a6' AND user_id=auth.uid() AND expected_products=314 AND tiers=ARRAY['DISTRI_1','DISTRI_2','SHOP']::text[] AND status IN ('prepared','committed')) THEN RAISE EXCEPTION 'Import préparé attendu introuvable'; END IF;
import_result:=public.price_import_commit('b84aee8c-f24f-4afc-b5a8-e3929346c9a6');
IF (import_result->>'products')::integer IS DISTINCT FROM 314 OR (import_result->>'items')::integer IS DISTINCT FROM 942 THEN RAISE EXCEPTION 'Nombre de lignes inattendu'; END IF;
IF (import_result->>'ca_before')::numeric IS DISTINCT FROM (import_result->>'ca_after')::numeric THEN RAISE EXCEPTION 'CA modifié'; END IF;
END $validate$;
RESET ROLE;