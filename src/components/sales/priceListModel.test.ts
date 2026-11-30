import { describe, expect, it } from 'vitest';
import { parseGrid, resolveSkus, tierFromFileName } from './priceListModel';
import { mergeCatalog, ruleRows } from './productCatalogModel';

describe('price grids', () => {
  it('detects the tier from the file name', () => {
    expect(tierFromFileName('Tarifs DISTRIB_1 2027.xlsx')).toBe('DISTRI_1');
    expect(tierFromFileName('DISTRIB 2 - 2027.xlsx')).toBe('DISTRI_2');
    expect(tierFromFileName('SHOP 2027.xlsx')).toBe('SHOP');
  });
  it('reads B = SKU, D = price HT, E = PPC TTC and ignores Shipping Costs', () => {
    const items = parseGrid({
      CBB: [['Nom', 'SKU', 'EAN', 'Prix', 'PPC'], ['Boîtier', 'CBB_BSA_24SH_BLK', 376, 42.5, '89,90 €']],
      'Shipping Costs': [['', 'FR', '', 10, 12]],
      Discontinued: [['Galet', 'PW11T_BLK', 377, null, null]],
    });
    expect(items).toEqual([
      { sku: 'CBB_BSA_24SH_BLK', sheet: 'CBB', label: 'Boîtier', price_ht: 42.5, ppc_ttc: 89.9, discontinued: false },
      { sku: 'PW11T_BLK', sheet: 'Discontinued', label: 'Galet', price_ht: null, ppc_ttc: null, discontinued: true },
    ]);
  });
  it('resolves SKUs case-insensitively and reports unresolved ones', () => {
    const r = resolveSkus(parseGrid({ A: [['', 'cbb_x', '', 1], ['', 'UNKNOWN', '', 2]] }), [{ variant_id: '7', sku: 'CBB_X' }]);
    expect(r.map((x) => x.variant_id)).toEqual(['7', null]);
  });
  it('Discontinued products become arrêté unless manually corrected', () => {
    const rows = ruleRows([{ variant_id: '1', sku: 'A', label: null }, { variant_id: '2', sku: 'B', label: null }], []);
    const stored = [{ ...rows[1], status: 'actif_2027', source: 'manual' as const }];
    const out = mergeCatalog(stored, rows, {}, new Set(['1', '2']));
    expect(out).toEqual([{ ...rows[0], status: 'arrêté' }]);
  });
});
