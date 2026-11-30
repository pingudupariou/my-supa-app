import { useEffect, useMemo } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/context/AuthContext';
import { categoryIndex } from './salesStatsModel';
import { planSyncRows, type CatalogRow } from './productCatalogModel';
import { officialCategory } from '@/engine/productCategories';

/** Push Product-plan groups/categories to product_catalog (source 'plan') when they change; manual rows untouched. */
export function usePlanCatalogSync(products: any[], categories: { id: string; name: string }[]) {
  const { getTabPermission } = useAuth();
  const canWrite = getTabPermission('sales-stats') === 'write';
  const idx = useMemo(() => categoryIndex(products ?? [], categories ?? []), [products, categories]);
  const sig = JSON.stringify(idx);
  useEffect(() => {
    if (!canWrite || !Object.keys(idx).length) return;
    const t = setTimeout(async () => {
      const mappings = await supabase.from('category_mapping').select('original_name,official_category');
      if (mappings.error) return;
      const officialIdx = Object.fromEntries(Object.entries(idx).map(([id, name]) => [id, officialCategory(name, mappings.data ?? [])]));
      const { data, error } = await supabase.from('product_catalog' as any).select('variant_id,sku,label,model_code,category,subcategory,color,status,source').in('variant_id', Object.keys(idx)).limit(10000);
      if (error) return;
      const diff = planSyncRows((data as any[]) as CatalogRow[], officialIdx);
      for (let i = 0; i < diff.length; i += 500) await supabase.from('product_catalog' as any).upsert(diff.slice(i, i + 500) as any);
    }, 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, canWrite]);
}
