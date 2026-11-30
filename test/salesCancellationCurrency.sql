-- Read-only fixtures: partial currency reads must not undo native-amount pairing.
WITH docs AS (SELECT '[
 {"id":"invoice:eur","doc_type":"invoice","status":"cancelled","customer_id":"summit","dated_at":"2026-06-10","total_ht":19983,"currency":"EUR","currency_read_at":"2026-11-30T21:55:00Z"},
 {"id":"credit:legacy","doc_type":"credit_note","counted":true,"customer_id":"summit","dated_at":"2026-06-10","total_ht":-19983},
 {"id":"credit:partial","doc_type":"credit_note","counted":true,"customer_id":"summit","dated_at":"2026-06-10","total_ht":-50},
 {"id":"invoice:usd","doc_type":"invoice","status":"cancelled","customer_id":"foreign","dated_at":"2026-07-01","total_ht":116,"currency":"USD"},
 {"id":"credit:eur","doc_type":"credit_note","counted":true,"customer_id":"foreign","dated_at":"2026-07-01","total_ht":-116,"currency":"EUR"},
 {"id":"invoice:read","doc_type":"invoice","status":"cancelled","customer_id":"read","dated_at":"2026-07-01","total_ht":100,"currency":"EUR"},
 {"id":"credit:unknown","doc_type":"credit_note","counted":true,"customer_id":"read","dated_at":"2026-07-01","total_ht":-100,"currency_read_at":"2026-11-30T21:55:00Z"}
]'::jsonb value), pairs AS MATERIALIZED (SELECT p.* FROM docs CROSS JOIN LATERAL public.sales_cancellation_pairs(docs.value) p), checks AS (
 SELECT 'Summit 19983 legacy credit remains paired after invoice EUR read' test,
 EXISTS(SELECT 1 FROM pairs WHERE invoice_id='invoice:eur' AND credit_id='credit:legacy') passed
 UNION ALL SELECT 'Legacy currency match is explicitly provisional',
 EXISTS(SELECT 1 FROM pairs WHERE credit_id='credit:legacy' AND method LIKE '%devise à confirmer%')
 UNION ALL SELECT 'Partial 50 credit remains deducted',NOT EXISTS(SELECT 1 FROM pairs WHERE credit_id='credit:partial')
 UNION ALL SELECT 'Known USD and EUR must never match',NOT EXISTS(SELECT 1 FROM pairs WHERE credit_id='credit:eur')
 UNION ALL SELECT 'Unknown currency after a certified read is not legacy',NOT EXISTS(SELECT 1 FROM pairs WHERE credit_id='credit:unknown')
)
SELECT test,1/(CASE WHEN passed THEN 1 ELSE 0 END) assertion FROM checks;