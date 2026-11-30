DO $fix$
DECLARE d text;
BEGIN
SELECT pg_get_functiondef('public.sales_cancellation_pairs(jsonb)'::regprocedure) INTO d;
IF position('AND upper(coalesce(i.currency,''''))=upper(coalesce(c.currency,''''))' in d)=0 THEN RAISE EXCEPTION 'Définition de rapprochement inattendue'; END IF;
d:=replace(d,'currency text,original_invoice_ids text[]','currency text,original_invoice_ids text[],currency_read_at timestamptz');
d:=replace(d,'ELSE ''client/montant/date'' END how','ELSE ''client/montant/date'' END || CASE WHEN (i.currency IS NULL OR c.currency IS NULL) AND (i.currency IS NOT NULL OR c.currency IS NOT NULL) THEN '' · devise à confirmer'' ELSE '''' END how');
d:=replace(d,'AND upper(coalesce(i.currency,''''))=upper(coalesce(c.currency,''''))','AND (upper(coalesce(i.currency,''''))=upper(coalesce(c.currency,'''')) OR (i.currency IS NULL AND i.currency_read_at IS NULL) OR (c.currency IS NULL AND c.currency_read_at IS NULL))');
EXECUTE d;
SELECT pg_get_functiondef('public.sales_cancellation_pairs()'::regprocedure) INTO d;
d:=replace(d,'''total_ht'',total_ht,''currency'',currency,''original_invoice_ids'',original_invoice_ids','''total_ht'',original_total_ht,''currency'',currency,''original_invoice_ids'',original_invoice_ids,''currency_read_at'',currency_read_at');
EXECUTE d;
SELECT pg_get_functiondef('public.sales_accounting_audit(date,date)'::regprocedure) INTO d;
d:=replace(d,'FROM public.erplain_sales_documents s WHERE s.counted','FROM public.sales_documents_eur s WHERE s.counted');
d:=replace(d,'AND currency IS NOT NULL AND upper(currency)<>''EUR''','AND (currency_status<>''vérifié'' OR (currency IS NOT NULL AND upper(currency)<>''EUR''))');
EXECUTE d;
END $fix$;