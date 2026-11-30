DO $fix$
DECLARE definition text;
BEGIN
SELECT pg_get_functiondef('public.price_import_commit(uuid)'::regprocedure) INTO definition;
IF position('result=price_import_commit.result' in definition)=0 THEN RAISE EXCEPTION 'Référence incorrecte attendue absente : aucune modification'; END IF;
definition:=replace(definition,'after_ca numeric; result jsonb;','after_ca numeric; import_result jsonb;');
definition:=replace(definition,'result:=jsonb_build_object','import_result:=jsonb_build_object');
definition:=replace(definition,'result=price_import_commit.result','result=import_result');
definition:=replace(definition,'RETURN result;','RETURN import_result;');
EXECUTE definition;
END $fix$;