-- Read-only regression tests against the deployed accounting helpers.
-- Each assertion divides by zero on failure; no fixture is saved to the database.
WITH docs AS (
 SELECT '[
 {"id":"invoice:summit","doc_type":"invoice","status":"cancelled","customer_id":"summit","dated_at":"2026-06-10","total_ht":19983},
 {"id":"credit:summit","doc_type":"credit_note","counted":true,"customer_id":"summit","dated_at":"2026-06-10","total_ht":-19983},
 {"id":"invoice:new","doc_type":"invoice","status":"paid","customer_id":"summit","dated_at":"2026-06-10","total_ht":19583.34},
 {"id":"credit:partial","doc_type":"credit_note","counted":true,"customer_id":"summit","dated_at":"2026-06-10","total_ht":-50},
 {"id":"invoice:edge","doc_type":"invoice","status":"cancelled","customer_id":"edge","dated_at":"2026-07-28","total_ht":325.61},
 {"id":"credit:edge","doc_type":"credit_note","counted":true,"customer_id":"edge","dated_at":"2026-09-12","total_ht":-325.63},
 {"id":"invoice:far","doc_type":"invoice","status":"cancelled","customer_id":"far","dated_at":"2026-01-01","total_ht":100},
 {"id":"credit:far","doc_type":"credit_note","counted":true,"customer_id":"far","dated_at":"2026-03-02","total_ht":-100},
 {"id":"invoice:linked","doc_type":"invoice","status":"cancelled","customer_id":"linked","dated_at":"2026-01-01","total_ht":200},
 {"id":"credit:linked","doc_type":"credit_note","counted":true,"customer_id":"linked","dated_at":"2026-04-01","total_ht":-200,"original_invoice_ids":["invoice:linked"]},
 {"id":"invoice:duplicate","doc_type":"invoice","status":"cancelled","customer_id":"duplicate","dated_at":"2026-01-01","total_ht":80},
 {"id":"credit:duplicate1","doc_type":"credit_note","counted":true,"customer_id":"duplicate","dated_at":"2026-01-01","total_ht":-80},
 {"id":"credit:duplicate2","doc_type":"credit_note","counted":true,"customer_id":"duplicate","dated_at":"2026-01-02","total_ht":-80},
 {"id":"credit:other-customer","doc_type":"credit_note","counted":true,"customer_id":"other","dated_at":"2026-06-10","total_ht":-19983}
 ]'::jsonb value
), pairs AS MATERIALIZED (SELECT p.* FROM docs CROSS JOIN LATERAL public.sales_cancellation_pairs(docs.value) p),
checks AS (
 SELECT 'Summit cancellation is matched once' test,
   (SELECT count(*) FROM pairs WHERE invoice_id='invoice:summit' AND credit_id='credit:summit')=1 passed
 UNION ALL SELECT 'Ordinary partial credits remain deducted', NOT EXISTS(SELECT 1 FROM pairs WHERE credit_id='credit:partial')
 UNION ALL SELECT 'Tolerance includes exactly 0.02 EUR', EXISTS(SELECT 1 FROM pairs WHERE credit_id='credit:edge')
 UNION ALL SELECT 'Fallback excludes exactly 60 days', NOT EXISTS(SELECT 1 FROM pairs WHERE credit_id='credit:far')
 UNION ALL SELECT 'Explicit Erplain link outranks the date fallback', EXISTS(SELECT 1 FROM pairs WHERE credit_id='credit:linked' AND method='lien Erplain')
 UNION ALL SELECT 'One cancelled invoice neutralizes at most one credit', (SELECT count(*) FROM pairs WHERE invoice_id='invoice:duplicate')=1
 UNION ALL SELECT 'Customer ID must match', NOT EXISTS(SELECT 1 FROM pairs WHERE credit_id='credit:other-customer')
 UNION ALL SELECT '116 USD at invoice rate 1.16 gives 100 EUR', round(116*public.sales_eur_factor('USD',1.16),2)=100
 UNION ALL SELECT 'EUR is not converted a second time', public.sales_eur_factor('EUR',1.16)=1
 UNION ALL SELECT 'Missing foreign exchange rate is never guessed', public.sales_eur_factor('USD',NULL) IS NULL
 UNION ALL SELECT 'Unknown currency is never silently EUR', public.sales_eur_factor(NULL,1.16) IS NULL
 UNION ALL SELECT 'Summit net revenue retains exactly 19583.34',
 (SELECT sum(x.total_ht) FROM docs CROSS JOIN LATERAL jsonb_to_recordset(docs.value) AS x(id text,total_ht numeric)
 WHERE x.id IN ('invoice:summit','credit:summit','invoice:new')
 AND NOT EXISTS(SELECT 1 FROM pairs p WHERE p.invoice_id=x.id OR p.credit_id=x.id))=19583.34
)
SELECT test,1/(CASE WHEN passed THEN 1 ELSE 0 END) AS assertion FROM checks;
