import { supabase } from '@/integrations/supabase/client';
import { mergeCatalog, ruleRows, type CatalogRow, type CatalogRule } from './productCatalogModel';
import { resolveSkus } from './priceListModel';

async function readAll<T>(q: (from: number) => PromiseLike<{ data: T[] | null; error: any }>) {
  const out: T[] = [];
  for (let p = 0; ; p++) { const { data, error } = await q(p * 1000); if (error) throw error; out.push(...(data ?? [])); if ((data ?? []).length < 1000) return out; }
}

/** Grid items without variant: re-resolve against the current catalog (same matching as the import) and attach the found ones. */
export async function reattachPriceItems(): Promise<number> {
  const [items, cat, rules] = await Promise.all([
    readAll<any>((f) => supabase.from('price_list_items' as any).select('id,sku,discontinued,sheet,label,price_ht,ppc_ttc').is('variant_id', null).range(f, f + 999) as any),
    readAll<any>((f) => supabase.from('product_catalog' as any).select('variant_id,sku').range(f, f + 999) as any),
    supabase.from('product_category_rules' as any).select('kind,pattern,value,enabled').eq('kind', 'replace').limit(1000),
  ]);
  if (!items.length) return 0;
  const R = (((rules.data as any[]) ?? []) as CatalogRule[]).filter((r) => r.enabled !== false);
  const res = resolveSkus(items, cat, R);
  let n = 0;
  for (let k = 0; k < res.length; k++) {
    const r = res[k];
    const { error } = await supabase.from('price_list_items' as any).update({ variant_id: r.variant_id, match_status: r.match_status, suggestion: r.suggestion } as any).eq('id', items[k].id);
    if (error) throw error;
    if (r.variant_id) n++;
  }
  // Newly attached Discontinued products → arrêté (manual rows untouched).
  const disc = [...new Set(res.filter((r) => r.variant_id && r.discontinued).map((r) => r.variant_id!))];
  if (disc.length) await supabase.from('product_catalog' as any).update({ status: 'arrêté' } as any).in('variant_id', disc).neq('source', 'manual');
  return n;
}

/** Read-only read of every Erplain variant, added to the catalog with the usual rules (manual rows untouched), then grid items re-attached. */
export async function syncErplainProducts(planIdx: Record<string, string>, onProgress: (read: number, total: number | null) => void) {
  const variants: { variant_id: string; sku: string | null; label: string | null; active: boolean | null }[] = [];
  let page: number | null = 1; let total: number | null = null;
  while (page) {
    const { data, error } = await supabase.functions.invoke('erplain-sync', { body: { action: 'catalog_variants', page } });
    if (error) throw new Error(error.message);
    if (data?.status !== 'success' && data?.status !== 'partial') throw new Error(data?.message ?? data?.error ?? 'Lecture Erplain impossible');
    variants.push(...(data.variants ?? []));
    total = data.total ?? total;
    onProgress(variants.length, total);
    if (data.status === 'partial' && data.next === page && !(data.variants ?? []).length) throw new Error('Lecture Erplain bloquée');
    page = data.next ?? null;
  }
  const [stored, rules, disc] = await Promise.all([
    readAll<any>((f) => supabase.from('product_catalog' as any).select('variant_id,sku,label,model_code,category,color,status,source,erplain_active').range(f, f + 999) as any),
    supabase.from('product_category_rules' as any).select('kind,pattern,value,priority,enabled').limit(1000),
    supabase.from('price_list_items' as any).select('variant_id').eq('discontinued', true).not('variant_id', 'is', null).limit(10000),
  ]);
  if (rules.error) throw rules.error;
  const cur = new Map((stored as CatalogRow[]).map((r) => [r.variant_id, r]));
  const discSet = new Set<string>(((disc.data as any[]) ?? []).map((d) => String(d.variant_id)));
  const diff = mergeCatalog(stored as CatalogRow[], ruleRows(variants, (rules.data as any[]) as CatalogRule[]), planIdx, discSet);
  const activeOf = new Map(variants.map((v) => [v.variant_id, v.active]));
  const upd = new Map<string, any>(diff.map((d) => [d.variant_id, { ...d, erplain_active: activeOf.get(d.variant_id) ?? null }]));
  // Active/archived flag is refreshed on every row (manual rows included: it is an Erplain fact, not a classification).
  for (const v of variants) { const s = cur.get(v.variant_id); if (s && !upd.has(v.variant_id) && (s as any).erplain_active !== v.active) upd.set(v.variant_id, { ...s, erplain_active: v.active }); }
  const rows = [...upd.values()];
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await supabase.from('product_catalog' as any).upsert(rows.slice(i, i + 500) as any);
    if (error) throw error;
  }
  const added = variants.filter((v) => !cur.has(v.variant_id)).length;
  const attached = await reattachPriceItems();
  return { read: variants.length, total, added, updated: rows.length - added, attached };
}
