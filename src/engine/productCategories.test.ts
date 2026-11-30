import { describe, expect, it } from 'vitest';
import { defaultProducts } from './defaults';
import { calculateTotalRevenue, calculateProductRevenue } from './calculations';
import { harmonizeProductPlan, officialCategory, OFFICIAL_PRODUCT_CATEGORIES } from './productCategories';
import { byCategory, categoryIndex } from '@/components/sales/salesStatsModel';
import { catalogCategoryIndex, mappedCatalog, mergeCatalog, ruleRows, planSyncRows, type CatalogRow } from '@/components/sales/productCatalogModel';

const mappings = [
  { original_name: 'OSPW V1', official_category: 'CCD' },
  { original_name: 'CCD_EVO', official_category: 'CCD' },
  { original_name: 'PW EVO', official_category: 'PW' },
  { original_name: 'NRC UDH', official_category: 'NRC' },
  { original_name: 'NRC CHAIN KEEPER', official_category: 'NRC' },
];
describe('catégories officielles partagées', () => {
  it('uses exactly the eight official families', () => {
    expect(OFFICIAL_PRODUCT_CATEGORIES).toEqual(['CCD', 'PW', 'NRC', 'CBB', 'Plateaux', 'PLV', 'OEM-NRM', 'SPARE PART']);
  });
  for (const m of mappings) it(`retains ${m.original_name} under ${m.official_category}`, () => {
    const product = { ...defaultProducts[0], id: 'erplain-cat-group', name: m.original_name, erplainMembers: ['10'] };
    const plan = harmonizeProductPlan({ products: [product], productCategories: [{ id: 'c1', name: m.original_name, color: 'inherit', sortOrder: 0 }] }, mappings);
    expect(plan.products[0]).toMatchObject({ id: product.id, name: m.official_category, subcategory: m.original_name, erplainMembers: ['10'] });
    expect(plan.productCategories[0]).toMatchObject({ id: 'c1', name: m.official_category, subcategory: m.original_name });
    expect(officialCategory(` ${m.original_name.toLowerCase()} `, mappings)).toBe(m.official_category);
  });
  it('preserves prices, costs, volumes and revenue without merging rows', () => {
    const products = mappings.map((m, i) => ({ ...defaultProducts[0], id: `group-${i}`, name: m.original_name, erplainMembers: [`${i + 1}`], launchYear: 2026, priceHT: 100, priceHT_B2B: 80, unitCost: 20, volumesByYear: { 2026: 15 }, volumesByChannel: { B2C: { 2026: 10 }, B2B: { 2026: 5 }, OEM: {} } }));
    const plan = { products, productCategories: [] };
    const next = harmonizeProductPlan(plan, mappings);
    expect(next.products).toHaveLength(5);
    expect(calculateTotalRevenue(next.products, 2026)).toBe(7000);
    expect(calculateTotalRevenue(products, 2026)).toBe(7000);
    next.products.forEach((p, i) => {
      const { name, subcategory, ...rest } = p;
      const { name: oldName, ...before } = products[i];
      expect(rest).toEqual(before);
    });
    expect(harmonizeProductPlan(next, mappings)).toBe(next);
  });
  it('catalog and plan group the same sold members into identical signed totals', () => {
    const products = mappings.map((m, i) => ({ ...defaultProducts[0], id: `group-${i}`, name: m.original_name, erplainMembers: [`${i + 1}`], launchYear: 2026, priceHT: 100, volumesByChannel: { B2C: { 2026: i === 1 ? -2 : 10 }, B2B: {}, OEM: {} } }));
    const plan = harmonizeProductPlan({ products, productCategories: [] }, mappings);
    const catalog: CatalogRow[] = mappings.map((m, i) => ({ variant_id: `${i + 1}`, sku: null, label: null, model_code: null, category: m.original_name, color: null, status: null, source: 'manual' }));
    const rows = products.map((p, i) => ({ key: `${i + 1}`, label: p.name, ca_ht: calculateProductRevenue(p, 2026), qty: i === 1 ? -2 : 10 }));
    const planTotals = byCategory(rows, categoryIndex(plan.products, []));
    const statsTotals = byCategory(rows, catalogCategoryIndex(mappedCatalog(catalog, mappings), {}));
    expect(statsTotals).toEqual(planTotals);
    expect(Object.fromEntries(statsTotals.map((r) => [r.key, r.ca_ht]))).toEqual({ NRC: 2000, PW: 1000, CCD: 800 });
  });
  it('never renames an individual product or guesses an unmapped group', () => {
    const plan = { products: [{ ...defaultProducts[0], name: 'OSPW V1' }, { ...defaultProducts[0], name: 'Groupe personnalisé', erplainMembers: ['10'] }], productCategories: [] };
    expect(harmonizeProductPlan(plan, mappings)).toBe(plan);
  });
  it('retains the old subcategory through rule refresh and plan synchronization', () => {
    const rules = ruleRows([{ variant_id: '10', sku: 'CCD_TEST', label: 'Produit' }], [{ kind: 'category', pattern: 'CCD', value: 'CCD', priority: 1 }]);
    const stored = [{ ...rules[0], category: 'PW', subcategory: 'OSPW V1' }];
    expect(mergeCatalog(stored, rules, {})[0].subcategory).toBe('OSPW V1');
    expect(planSyncRows(stored, { '10': 'CCD' })[0].subcategory).toBe('OSPW V1');
  });
});