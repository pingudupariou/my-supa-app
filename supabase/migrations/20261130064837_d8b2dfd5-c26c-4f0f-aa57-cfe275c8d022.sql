DO $fix$
DECLARE
  original text;
  corrected text;
BEGIN
  SELECT pg_get_functiondef('public.sales_stats(date,date,boolean,text[],numeric)'::regprocedure) INTO original;
  corrected := replace(original, '''month'',mth,''channel'',dm.channel', '''month'',dm.mth,''channel'',dm.channel');
  corrected := replace(corrected, 'ORDER BY mth)', 'ORDER BY dm.mth)');
  IF corrected = original THEN
    RAISE EXCEPTION 'Expected ambiguous monthly references were not found';
  END IF;
  EXECUTE corrected;
END
$fix$;