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

export type MatchStatus = 'exact' | 'normalized' | 'non créé dans Erplain' | 'anomalie';
export type ResolvedItem = GridItem & { variant_id: string | null; match_status: MatchStatus; suggestion: string | null };

/** Comparison key: uppercase, then replace rules applied case-insensitively (same rules on grid and Erplain SKUs). */
export function matchKey(sku: string, replaces: { pattern: string; value: string | null }[]): string {
  let s = sku.trim().toUpperCase();
  for (const r of replaces) if (r.pattern) s = s.split(r.pattern.toUpperCase()).join((r.value ?? '').toUpperCase());
  return s;
}

function lev(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]; let best = i;
    for (let j = 1; j <= b.length; j++) { cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); best = Math.min(best, cur[j]); }
    if (best > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

/**
 * Exact SKU (case-insensitive) first, then both sides normalized with the replace rules. Unmatched SKUs close to an Erplain SKU
 * (≤ 2 edits, or ambiguous normalized match) are anomalies with a suggestion; the others are new products not created in Erplain.
 */
export function resolveSkus(items: GridItem[], catalog: { variant_id: string; sku: string | null }[], replaces: { pattern: string; value: string | null }[] = []): ResolvedItem[] {
  const exact = new Map<string, string>(); const norm = new Map<string, { id: string | null; sku: string }>();
  for (const c of catalog) {
    if (!c.sku?.trim()) continue;
    exact.set(c.sku.trim().toUpperCase(), c.variant_id);
    const n = matchKey(c.sku, replaces); const prev = norm.get(n);
    norm.set(n, prev && prev.id !== c.variant_id ? { id: null, sku: prev.sku } : { id: c.variant_id, sku: c.sku.trim() });
  }
  const keys = [...norm.entries()];
  return items.map((i) => {
    const e = exact.get(i.sku.trim().toUpperCase());
    if (e) return { ...i, variant_id: e, match_status: 'exact' as const, suggestion: null };
    const k = matchKey(i.sku, replaces); const n = norm.get(k);
    if (n?.id) return { ...i, variant_id: n.id, match_status: 'normalized' as const, suggestion: null };
    if (n) return { ...i, variant_id: null, match_status: 'anomalie' as const, suggestion: n.sku };
    let best: string | null = null; let bd = 3;
    if (k.length >= 6) for (const [ck, v] of keys) { const d = lev(k, ck, 2); if (d < bd) { bd = d; best = v.sku; if (d === 1) break; } }
    return best ? { ...i, variant_id: null, match_status: 'anomalie' as const, suggestion: best } : { ...i, variant_id: null, match_status: 'non créé dans Erplain' as const, suggestion: null };
  });
}

/** Per-grid control counts; the 1 % threshold applies to anomalies only. */
export function gridControl(items: { match_status: MatchStatus; discontinued: boolean }[]) {
  const c = (s: MatchStatus) => items.filter((x) => x.match_status === s).length;
  const anomalies = c('anomalie');
  return { read: items.length, exact: c('exact'), normalized: c('normalized'), toCreate: c('non créé dans Erplain'), anomalies, discontinued: items.filter((x) => x.discontinued).length, alert: anomalies / Math.max(items.length, 1) >= 0.01 };
}
