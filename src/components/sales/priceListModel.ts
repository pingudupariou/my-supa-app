/** 2027 price grids (DISTRI_1, DISTRI_2, SHOP): parse sheets (col B = SKU, D = price HT, E = PPC TTC), resolve SKUs to Erplain variants. Pure, tested. */
export const GRID_TIERS = ['DISTRI_1', 'DISTRI_2', 'SHOP'] as const;
export type GridItem = { sku: string; sheet: string; label: string | null; price_ht: number | null; ppc_ttc: number | null; discontinued: boolean };

export function tierFromFileName(name: string): string | null {
  const u = name.toUpperCase();
  if (/DISTRI(B)?[ _-]?1/.test(u)) return 'DISTRI_1';
  if (/DISTRI(B)?[ _-]?2/.test(u)) return 'DISTRI_2';
  if (u.includes('SHOP')) return 'SHOP';
  return null;
}

const num = (v: unknown): number | null => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  const t = v.replace(/[€\s\u00a0]/g, '').replace(',', '.');
  return t && Number.isFinite(Number(t)) ? Number(t) : null;
};

/** sheets: name → rows (arrays, index 0 = column A). Shipping Costs ignored; one item per SKU (first occurrence wins, Discontinued flag kept). */
export function parseGrid(sheets: Record<string, unknown[][]>): GridItem[] {
  const out = new Map<string, GridItem>();
  for (const [sheet, rows] of Object.entries(sheets)) {
    if (/shipping\s*costs?/i.test(sheet)) continue;
    const disc = /discontinued/i.test(sheet);
    for (const r of rows) {
      const sku = String(r[1] ?? '').trim();
      if (!sku || /\s/.test(sku) || /^(sku|ref|référence|reference)$/i.test(sku)) continue;
      const price = num(r[3]);
      if (price === null && !disc) continue;
      const k = sku.toUpperCase();
      const prev = out.get(k);
      if (prev) { if (disc) prev.discontinued = true; continue; }
      out.set(k, { sku, sheet, label: r[0] != null ? String(r[0]).trim() || null : null, price_ht: price, ppc_ttc: num(r[4]), discontinued: disc });
    }
  }
  return [...out.values()];
}

/** Exact SKU match (case-insensitive) first, then normalized SKU (rules) match. Ambiguous normalized matches stay unresolved. */
export function resolveSkus(items: GridItem[], catalog: { variant_id: string; sku: string | null }[], normalize: (s: string) => string = (s) => s) {
  const exact = new Map<string, string>(); const norm = new Map<string, string | null>();
  for (const c of catalog) {
    if (!c.sku) continue;
    exact.set(c.sku.trim().toUpperCase(), c.variant_id);
    const n = normalize(c.sku.trim()).toUpperCase();
    norm.set(n, norm.has(n) && norm.get(n) !== c.variant_id ? null : c.variant_id);
  }
  return items.map((i) => ({ ...i, variant_id: exact.get(i.sku.toUpperCase()) ?? norm.get(normalize(i.sku).toUpperCase()) ?? null }));
}
