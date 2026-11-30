export type RuleKind = 'replace' | 'color' | 'category' | 'status';
export const RULE_KINDS: { kind: RuleKind; label: string }[] = [{ kind: 'replace', label: 'Remplacement' }, { kind: 'color', label: 'Couleur' }, { kind: 'category', label: 'Catégorie' }, { kind: 'status', label: 'Statut' }];
/** Product catalog (product_catalog) rules: model code, color, category and status from the Erplain SKU. Pure, tested. */
export type CatalogRule = { kind: RuleKind; pattern: string; value: string | null; priority: number; enabled?: boolean };
export type CatalogSource = 'rule' | 'plan' | 'manual';
export const STATUSES = ['actif_2027', 'arrêté', 'OEM', 'PLV', 'pièce détachée'] as const;
export type CatalogRow = { variant_id: string; sku: string | null; label: string | null; model_code: string | null; category: string | null; subcategory?: string | null; color: string | null; status: string | null; source: CatalogSource };

export function mappedCatalog(rows: CatalogRow[], mappings: { original_name: string; official_category: string }[]): CatalogRow[] {
  const byName = new Map(mappings.map((m) => [m.original_name, m.official_category]));
  return rows.map((r) => !r.category || !byName.has(r.category) || byName.get(r.category) === r.category ? r : { ...r, subcategory: r.subcategory || r.category, category: byName.get(r.category) ?? r.category });
}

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

/** A pattern starting with ^ is a regular expression; otherwise a case-insensitive prefix. */
export const isRegex = (pattern: string) => pattern.startsWith('^');
const prefixOf = (kind: 'category' | 'status') => (sku: string, rules: CatalogRule[]): string | null => {
  const u = sku.toUpperCase();
  for (const r of active(rules, kind)) {
    const hit = r.pattern.startsWith('^') ? new RegExp(r.pattern, 'i').test(sku) : u.startsWith(r.pattern.toUpperCase());
    if (hit) return r.value;
  }
  return null;
};
export const categoryOf = prefixOf('category');
export const statusRuleOf = prefixOf('status');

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
    return { variant_id: p.variant_id, sku: p.sku, label: p.label, model_code: m || null, category, color, status: (p.sku ? statusRuleOf(normalizeSku(p.sku, rules), rules) : null) ?? statusOf(category), source: 'rule' as const };
  });
}

/**
 * Merge target rows: manual rows are never changed; plan categories replace rule/plan rows; rules fill the rest.
 * Returns only rows that differ from the stored catalog (to upsert).
 */
export function mergeCatalog(stored: CatalogRow[], rules: CatalogRow[], plan: Record<string, string>, discontinued: Set<string> = new Set(), preserveStored = false): CatalogRow[] {
  const cur = new Map(stored.map((r) => [r.variant_id, r]));
  const out: CatalogRow[] = [];
  for (const r of rules) {
    const s = cur.get(r.variant_id);
    if (s?.source === 'manual') continue;
    const planCat = plan[r.variant_id];
    let next: CatalogRow = planCat ? { ...r, category: planCat, source: 'plan' } : r;
    if (s?.subcategory) next = { ...next, subcategory: s.subcategory };
    // Routine reads fill missing classifications; only an explicit rule/plan change replaces saved values.
    if (preserveStored && s) next = { ...s, sku: r.sku ?? s.sku, label: r.label ?? s.label,
      model_code: s.model_code ?? next.model_code, category: s.category ?? next.category,
      color: s.color ?? next.color, status: s.status ?? next.status,
      source: s.category ? s.source : next.source };
    // Price-grid « Discontinued » tab wins over rules (manual rows already skipped).
    if (discontinued.has(r.variant_id) || s?.status === 'arrêté') next = { ...next, status: 'arrêté' };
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

/** Catalog rows a Product-plan save changes: non-manual rows whose plan category differs (source becomes 'plan'). */
export function planSyncRows(stored: CatalogRow[], plan: Record<string, string>): CatalogRow[] {
  return stored.filter((r) => r.source !== 'manual' && plan[r.variant_id] && plan[r.variant_id] !== r.category)
    .map((r) => ({ ...r, category: plan[r.variant_id], source: 'plan' as const }));
}

/** Rule-edit preview: rows whose category, model or status would change, and their CA. Manual rows are excluded. */
export function previewRules(products: { variant_id: string; sku: string | null; label: string | null }[], stored: CatalogRow[], next: CatalogRule[], plan: Record<string, string>, ca: Record<string, number>, discontinued: Set<string> = new Set()) {
  const cur = new Map(stored.map((r) => [r.variant_id, r]));
  const target = new Map(ruleRows(products, next).map((r) => [r.variant_id, r]));
  const changes: { before: CatalogRow | undefined; after: CatalogRow; ca: number }[] = [];
  for (const after of mergeCatalog(stored, [...target.values()], plan, discontinued)) {
    const b = cur.get(after.variant_id);
    if (b && b.category === after.category && b.model_code === after.model_code && b.status === after.status) continue;
    changes.push({ before: b, after, ca: ca[after.variant_id] ?? 0 });
  }
  return { changes: changes.sort((a, b) => b.ca - a.ca), ca: changes.reduce((s, c) => s + c.ca, 0) };
}

/** CA without category / without model (signed amounts: credit notes negative). */
export function missingCa(rows: CatalogRow[], ca: Record<string, number>) {
  const by = new Map(rows.map((r) => [r.variant_id, r]));
  let total = 0, noCat = 0, noModel = 0;
  for (const [k, v] of Object.entries(ca)) { total += v; const r = by.get(k); if (!r?.category) noCat += v; if (!r?.model_code) noModel += v; }
  return { total, noCat, noModel };
}
