import { supabase } from '@/integrations/supabase/client';
import { mergeCatalog, ruleRows, type CatalogRow, type CatalogRule } from './productCatalogModel';
import { bounded, readAll } from './priceImportIO';

export type ErplainCatalogVariant = { variant_id: string; sku: string | null; label: string | null; active: boolean | null; ean: string | null };
export async function readErplainVariants(onProgress: (read: number, total: number | null) => void) {
  const variants: ErplainCatalogVariant[] = [];
  let page: number | null = 1, total: number | null = null;
  for (let batch = 0; page && batch < 50; batch++) {
    const requestedPage: number = page;
    const { data, error } = await bounded(supabase.functions.invoke('erplain-sync', { body: { action: 'catalog_variants', page } }), 'Lecture des produits Erplain', 60000);
    if (error) throw new Error(error.message);
    if (data?.status !== 'success' && data?.status !== 'partial') throw new Error(data?.message ?? data?.error ?? 'Lecture Erplain impossible');
    variants.push(...(data.variants ?? [])); total = data.total ?? total;
    onProgress(variants.length, total);
    const next = data.next == null ? null : Number(data.next);
    if (data.status === 'partial' && (next == null || !Number.isInteger(next) || next <= requestedPage)) throw new Error('Lecture Erplain incomplète : relancez la lecture.');
    page = next;
  }
  if (page || (total != null && variants.length !== total)) throw new Error('Lecture Erplain incomplète : aucun rapprochement validé.');
  return { variants, total };
}

/** Grid items without variant: re-resolve against the current catalog (same matching as the import) and attach the found ones. */
export async function reattachPriceItems(): Promise<number> {
  const r = await bounded(supabase.rpc('reattach_price_catalog' as any), 'Rattachement des grilles');
  if (r.error) throw new Error(r.error.message);
  return Number(r.data) || 0;
}

/** Read-only read of every Erplain variant, added to the catalog with the usual rules (manual rows untouched), then grid items re-attached. */
export async function syncErplainProducts(planIdx: Record<string, string>, onProgress: (read: number, total: number | null) => void) {
  const { variants, total } = await readErplainVariants(onProgress);
  const [stored, rules, disc] = await Promise.all([
    readAll<any>((f) => supabase.from('product_catalog' as any).select('variant_id,sku,label,model_code,category,subcategory,color,status,source,erplain_active,ean,ean_read_at').order('variant_id').range(f, f + 999) as any, 'Lecture du catalogue'),
    supabase.from('product_category_rules' as any).select('kind,pattern,value,priority,enabled').limit(1000),
    supabase.from('price_list_items' as any).select('variant_id').eq('discontinued', true).not('variant_id', 'is', null).limit(10000),
  ]);
  if (rules.error) throw rules.error;
  const cur = new Map((stored as CatalogRow[]).map((r) => [r.variant_id, r]));
  const discSet = new Set<string>(((disc.data as any[]) ?? []).map((d) => String(d.variant_id)));
  const diff = mergeCatalog(stored as CatalogRow[], ruleRows(variants, (rules.data as any[]) as CatalogRule[]), planIdx, discSet, true);
  const factsOf = new Map(variants.map((v) => [v.variant_id, { erplain_active: v.active, ean: v.ean, ean_read_at: new Date().toISOString() }]));
  const upd = new Map<string, any>(diff.map((d) => [d.variant_id, { ...d, ...factsOf.get(d.variant_id) }]));
  // Active/archived flag is refreshed on every row (manual rows included: it is an Erplain fact, not a classification).
  for (const v of variants) { const s = cur.get(v.variant_id); if (s && !upd.has(v.variant_id)) upd.set(v.variant_id, { ...s, ...factsOf.get(v.variant_id) }); }
  const rows = [...upd.values()];
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await supabase.from('product_catalog' as any).upsert(rows.slice(i, i + 500) as any);
    if (error) throw error;
  }
  const added = variants.filter((v) => !cur.has(v.variant_id)).length;
  const attached = await reattachPriceItems();
  return { read: variants.length, total, added, updated: rows.length - added, attached };
}
