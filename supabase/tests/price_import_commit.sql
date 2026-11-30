-- Regression: the user-approved 314-product import must persist its result,
-- not roll back on a missing FROM-clause error at the final status update.
SELECT 1 / CASE WHEN status = 'committed'
  AND (result->>'products')::integer = 314
  AND (result->>'items')::integer = 942
  AND (result->>'ca_before')::numeric = 802489.60
  AND (result->>'ca_after')::numeric = 802489.60
  AND (SELECT count(*) FROM jsonb_array_elements(result->'grids') g
       WHERE (g->>'count')::integer = 314) = 3
  THEN 1 ELSE 0 END AS import_validation_passed
FROM public.price_import_sessions
WHERE id = 'b84aee8c-f24f-4afc-b5a8-e3929346c9a6';