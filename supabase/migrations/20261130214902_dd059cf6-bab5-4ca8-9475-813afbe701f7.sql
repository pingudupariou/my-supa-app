DO $$ DECLARE definition text; BEGIN
SELECT pg_get_functiondef('public.sales_cancellation_pairs(jsonb)'::regprocedure) INTO definition;
definition:=replace(definition,'i.total_ht>0 AND c.total_ht<0','i.total_ht>=0 AND c.total_ht<=0');
EXECUTE definition;
END $$;