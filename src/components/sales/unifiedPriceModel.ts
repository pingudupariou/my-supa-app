import { GRID_TIERS, resolveSkus, type ResolvedItem } from './priceListModel';
import type { CatalogRule } from './productCatalogModel';

export type UnifiedProduct = ResolvedItem & { sku_erplain: string | null; family: string | null; model_code: string | null; color: string | null; status_2027: string | null; ppc_ht: number | null; ean: string | null; prices: Record<string, number | null>; manual_match: boolean; matched_by: string };
export type CategoryMapping = { original_name: string; official_category: string; subcategory: string | null };
export type PriceCatalogProduct = { variant_id: string; sku: string | null; ean?: string | null; label?: string | null; category?: string | null; model_code?: string | null; color?: string | null; status?: string | null };
export const eanKey = (value: unknown) => String(value ?? '').replace(/\s/g, '').trim();
export function enrichProduct(product: UnifiedProduct, catalog: PriceCatalogProduct[], id: string): UnifiedProduct {
  const found = catalog.find((c) => c.variant_id === id);
  if (!found) return product;
  return { ...product, sku_erplain: found.sku, label: found.label || product.label, family: product.family || found.category || null,
    model_code: product.model_code || found.model_code || null, color: product.color || found.color || null,
    status_2027: product.status_2027 || found.status || null, ean: product.ean || found.ean || null };
}
export const OFFICIAL_CATEGORIES = ['CCD', 'PW', 'CBB', 'NRC', 'Plateaux', 'PLV', 'OEM-NRM', 'SPARE PART'];
const CONFIRMED_NEW_SKUS = new Set(['OSPWSH_EVO_105_O', 'OSPWSH_EVO_S_105_O', 'DISPLAY_27_NR03']);
const header = (x: unknown) => String(x ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
const text = (x: unknown) => x == null ? null : String(x).trim() || null;
const price = (x: unknown) => {
  const n = typeof x === 'number' ? x : typeof x === 'string' && x.trim() ? Number(x.replace(/[€\s]/g, '').replace(',', '.')) : NaN;
  return Number.isFinite(n) ? n : null;
};
export function parseUnified(sheets: Record<string, unknown[][]>) {
  const rows = sheets['Import grilles 2027'];
  if (!rows?.length) throw new Error('Onglet « Import grilles 2027 » absent');
  const idx = new Map(rows[0].map((h, i) => [header(h), i]));
  const required = ['SKU grille', 'SKU Erplain', 'Désignation', 'Onglet grille', 'Famille', 'Modèle', 'Couleur', 'Statut 2027', 'Prix Distri 1 HT', 'Prix Distri 2 HT', 'Prix Shop HT', 'PPC TTC', 'EAN'];
  for (const h of required) if (!idx.has(header(h))) throw new Error(`Colonne absente : ${h}`);
  const get = (r: unknown[], h: string) => { const i = idx.get(header(h)); return i == null ? null : r[i]; };
  const seen = new Set<string>();
  const products: UnifiedProduct[] = [];
  for (const row of rows.slice(1)) {
    const sku = text(get(row, 'SKU grille')); if (!sku) continue;
    if (seen.has(sku.toUpperCase())) throw new Error(`SKU grille en double : ${sku}`); seen.add(sku.toUpperCase());
    const suppliedHT = price(get(row, 'PPC HT'));
    const ppc = price(get(row, 'PPC TTC')) ?? (suppliedHT == null ? null : suppliedHT * 1.2);
    products.push({ sku, sku_erplain: text(get(row, 'SKU Erplain')), sheet: text(get(row, 'Onglet grille')) ?? '', label: text(get(row, 'Désignation')),
      family: text(get(row, 'Famille')), model_code: text(get(row, 'Modèle')), color: text(get(row, 'Couleur')), status_2027: text(get(row, 'Statut 2027')),
      prices: { DISTRI_1: price(get(row, 'Prix Distri 1 HT')), DISTRI_2: price(get(row, 'Prix Distri 2 HT')), SHOP: price(get(row, 'Prix Shop HT')) },
      price_ht: null, ppc_ttc: ppc, ppc_ht: suppliedHT ?? (ppc == null ? null : ppc / 1.2), ean: text(get(row, 'EAN')), discontinued: /^(arrete|discontinued)$/.test(header(get(row, 'Statut 2027'))),
      variant_id: null, match_status: 'non créé dans Erplain', suggestion: null, manual_match: false, matched_by: '' });
  }
  const kinds: Record<string, CatalogRule['kind']> = { remplacement: 'replace', couleur: 'color', categorie: 'category', statut: 'status', replace: 'replace', color: 'color', category: 'category', status: 'status' };
  const rules: CatalogRule[] = (sheets['Règles'] ?? []).slice(1).filter((r) => text(r[1])).map((r) => {
    const kind = kinds[header(r[0])]; if (!kind) throw new Error(`Type de règle inconnu : ${r[0]}`);
    const pattern = String(r[1]).trim(); if (pattern.startsWith('^')) new RegExp(pattern);
    return { kind, pattern, value: text(r[2]), priority: price(r[3]) ?? 100, enabled: true };
  });
  const mappings: CategoryMapping[] = (sheets['Correspondance catégories'] ?? []).slice(1).filter((r) => text(r[0])).map((r) => {
    const official = text(r[1]) ?? ''; if (!OFFICIAL_CATEGORIES.includes(official)) throw new Error(`Catégorie officielle inconnue : ${official}`);
    return { original_name: String(r[0]).trim(), official_category: official, subcategory: text(r[2]) };
  });
  return { products, rules, mappings };
}
export function resolveUnified(products: UnifiedProduct[], catalog: PriceCatalogProduct[], replaces: CatalogRule[], manual: { sku: string; variant_id: string | null; match_status: string; manual_match?: boolean }[] = [], priority: 'ean' | 'sku' = 'ean') {
  const clean = catalog.filter((c) => c.variant_id && /^\d+$/.test(c.variant_id));
  const overrides = new Map(manual.filter((m) => m.manual_match).map((m) => [m.sku.toUpperCase(), m]));
  const savedIds = new Map<string, Set<string>>();
  for (const m of manual) {
    if (!m.variant_id || !clean.some((c) => c.variant_id === m.variant_id)) continue;
    const key = m.sku.trim().toUpperCase();
    const ids = savedIds.get(key) ?? new Set<string>();
    ids.add(m.variant_id); savedIds.set(key, ids);
  }
  return products.map((product) => {
    const saved = overrides.get(product.sku.toUpperCase());
    if (saved && (!saved.variant_id || clean.some((c) => c.variant_id === saved.variant_id))) return { ...(saved.variant_id ? enrichProduct(product, clean, saved.variant_id) : product), variant_id: saved.variant_id, match_status: saved.match_status as UnifiedProduct['match_status'], manual_match: true, matched_by: 'manuel' };
    const persisted = savedIds.get(product.sku.trim().toUpperCase());
    if (persisted?.size === 1) {
      const id = [...persisted][0];
      return { ...enrichProduct(product, clean, id), variant_id: id, match_status: 'exact' as const, suggestion: null, matched_by: 'enregistré' };
    }
    const eanMatches = product.ean ? clean.filter((c) => eanKey(c.ean) === eanKey(product.ean)) : [];
    const eanIds = [...new Set(eanMatches.map((c) => c.variant_id))];
    const byEan = (): UnifiedProduct | null => eanIds.length === 1 ? { ...enrichProduct(product, clean, eanIds[0]), variant_id: eanIds[0], match_status: 'exact', suggestion: null, matched_by: 'EAN' }
      : eanIds.length > 1 ? { ...product, variant_id: null, match_status: 'anomalie', suggestion: `EAN ${product.ean} (${eanIds.length} variantes)`, matched_by: 'EAN ambigu' } : null;
    if (priority === 'ean') { const result = byEan(); if (result) return result; }
    const target = product.sku_erplain || product.sku;
    // Explicit Erplain SKU is exact-only; a missing explicit ID must never silently fall back to a different grid product.
    const exact = clean.filter((c) => c.sku?.trim().toUpperCase() === target.toUpperCase());
    const ids = [...new Set(exact.map((c) => c.variant_id))];
    if (ids.length === 1) return { ...enrichProduct(product, clean, ids[0]), variant_id: ids[0], match_status: 'exact' as const, suggestion: null, matched_by: product.sku_erplain ? 'SKU Erplain' : 'SKU grille' };
    if (ids.length > 1) return { ...product, variant_id: null, match_status: 'anomalie' as const, suggestion: `${target} (${ids.length} variantes)`, matched_by: 'ambigu' };
    if (priority === 'sku') { const result = byEan(); if (result) return result; }
    if (CONFIRMED_NEW_SKUS.has(product.sku.toUpperCase())) return { ...product, variant_id: null, match_status: 'non créé dans Erplain' as const, suggestion: null, manual_match: true, matched_by: 'nouveauté confirmée' };
    const resolved = resolveSkus([{ ...product, sku: target }], clean, product.sku_erplain ? [] : replaces)[0];
    return { ...(resolved.variant_id ? enrichProduct(product, clean, resolved.variant_id) : product), variant_id: resolved.variant_id, match_status: resolved.match_status, suggestion: resolved.suggestion, matched_by: resolved.match_status === 'normalized' ? 'normalisation' : '' };
  });
}
export function unifiedControls(products: UnifiedProduct[]) {
  return GRID_TIERS.map((tier) => ({ tier, read: products.length,
    erplain: products.filter((p) => p.matched_by === 'SKU Erplain').length,
    exact: products.filter((p) => p.match_status === 'exact').length,
    normalized: products.filter((p) => p.match_status === 'normalized').length,
    anomalies: products.filter((p) => p.match_status === 'anomalie').length,
    new: products.filter((p) => p.match_status === 'non créé dans Erplain').length,
    discontinued: products.filter((p) => p.discontinued).length,
    missing_price: products.filter((p) => p.prices[tier] == null).length,
    missing_ppc: products.filter((p) => p.ppc_ttc == null).length,
  }));
}
export function ruleProposal(existing: CatalogRule[], proposed: CatalogRule[]) {
  return proposed.map((r) => { const before = existing.find((e) => e.kind === r.kind && e.pattern.toUpperCase() === r.pattern.toUpperCase());
    return { rule: r, before, action: !before ? 'ajout' : before.value !== r.value || before.priority !== r.priority || before.enabled === false ? 'modification' : 'inchangée' };
  });
}