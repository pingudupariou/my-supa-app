/** Product catalog (product_catalog) rules: model code, color, category and status from the Erplain SKU. Pure, tested. */
export type CatalogRule = { kind: 'replace' | 'color' | 'category'; pattern: string; value: string | null; priority: number; enabled?: boolean };
export type CatalogSource = 'rule' | 'plan' | 'manual';
export const STATUSES = ['actif_2027', 'arrêté', 'OEM', 'PLV', 'pièce détachée'] as const;
export type CatalogRow = { variant_id: string; sku: string | null; label: string | null; model_code: string | null; category: string | null; color: string | null; status: string | null; source: CatalogSource };

const active = (rules: CatalogRule[], kind: CatalogRule['kind']) =>
  rules.filter((r) => r.kind === kind && r.enabled !== false).sort((a, b) => a.priority - b.priority);

export function normalizeSku(sku: string, rules: CatalogRule[]): string {
  let s = sku.trim();
  for (const r of active(rules, 'replace')) s = s.split(r.pattern).join(r.value ?? '');
  return s;
}

/** Strip one trailing color suffix (first matching rule by priority). */
export function splitColor(sku: string, rules: CatalogRule[]): { model: string; color: string | null } {
  for (const r of active(rules, 'color')) {
    if (sku.toUpperCase().endsWith(r.pattern.toUpperCase()) && sku.length > r.pattern.length)
      return { model: sku.slice(0, -r.pattern.length), color: r.value ?? r.pattern.replace(/^_/, '') };
  }
  return { model: sku, color: null };
}

export function categoryOf(sku: string, rules: CatalogRule[]): string | null {
  const u = sku.toUpperCase();
  for (const r of active(rules, 'category')) {
    const hit = r.pattern.startsWith('^') ? new RegExp(r.pattern, 'i').test(sku) : u.startsWith(r.pattern.toUpperCase());
    if (hit) return r.value;
  }
  return null;
}

export function statusOf(category: string | null): string | null {
  if (category === 'OEM-NRM') return 'OEM';
  if (category === 'PLV') return 'PLV';
  if (category === 'SPARE PART') return 'pièce détachée';
  return null;
}

/** Rule-based rows for a list of Erplain products. Colored CBB models without WT join the CBB_…_WT model when it exists. */
export function ruleRows(products: { variant_id: string; sku: string | null; label: string | null }[], rules: CatalogRule[]): CatalogRow[] {
  const base = products.map((p) => {
    const n = normalizeSku(p.sku ?? '', rules);
    const { model, color } = n ? splitColor(n, rules) : { model: '', color: null };
    const category = n ? categoryOf(n, rules) : null;
    return { p, model, color, category };
  });
  const models = new Set(base.map((b) => b.model.toUpperCase()));
  return base.map(({ p, model, color, category }) => {
    let m = model;
    if (category === 'CBB' && color && !/_WT(_|$)/i.test(m) && models.has(`${m}_WT`.toUpperCase())) m = `${m}_WT`;
    return { variant_id: p.variant_id, sku: p.sku, label: p.label, model_code: m || null, category, color, status: statusOf(category), source: 'rule' as const };
  });
}

/**
 * Merge target rows: manual rows are never changed; plan categories replace rule/plan rows; rules fill the rest.
 * Returns only rows that differ from the stored catalog (to upsert).
 */
export function mergeCatalog(stored: CatalogRow[], rules: CatalogRow[], plan: Record<string, string>): CatalogRow[] {
  const cur = new Map(stored.map((r) => [r.variant_id, r]));
  const out: CatalogRow[] = [];
  for (const r of rules) {
    const s = cur.get(r.variant_id);
    if (s?.source === 'manual') continue;
    const planCat = plan[r.variant_id];
    const next: CatalogRow = planCat ? { ...r, category: planCat, source: 'plan', status: s?.status ?? r.status } : { ...r, status: s?.status ?? r.status };
    if (!s || (['sku', 'label', 'model_code', 'category', 'color', 'status', 'source'] as const).some((k) => (s[k] ?? null) !== (next[k] ?? null))) out.push(next);
  }
  return out;
}

/** Category for each variant: product_catalog first, Product-plan JSON only as fallback. */
export function catalogCategoryIndex(catalog: { variant_id: string; category: string | null }[], fallback: Record<string, string>): Record<string, string> {
  const out = { ...fallback };
  for (const r of catalog) if (r.category) out[r.variant_id] = r.category;
  return out;
}
