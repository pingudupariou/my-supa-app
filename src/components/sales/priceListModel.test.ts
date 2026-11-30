import { describe, expect, it } from 'vitest';
import { gridControl, parseGrid, resolveSkus, tierFromFileName } from './priceListModel';
import { mappedCatalog, mergeCatalog, ruleRows } from './productCatalogModel';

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
  it('keeps an imported arrêté status when reapplying rules without a discontinued list', () => {
    const row = ruleRows([{ variant_id: '1', sku: 'TEST', label: null }], [])[0];
    expect(mergeCatalog([{ ...row, status: 'arrêté' }], [row], {})).toEqual([]);
  });
  it('maps official labels including manual assignments while retaining their old subcategory', () => {
    const row = ruleRows([{ variant_id: '1', sku: 'TEST', label: null }], [])[0];
    const rows = mappedCatalog([{ ...row, category: 'PW EVO' }, { ...row, variant_id: '2', category: 'PW EVO', source: 'manual' }], [{ original_name: 'PW EVO', official_category: 'PW' }]);
    expect(rows.map((r) => [r.category, r.subcategory])).toEqual([['PW', 'PW EVO'], ['PW', 'PW EVO']]);
    expect(rows[1].source).toBe('manual');
  });
  const R = [{ pattern: '_WT-', value: '_WT_' }, { pattern: '855__', value: '855_' }];
  it('normalizes grid and Erplain SKUs both ways, case-insensitive', () => {
    const cat = [{ variant_id: '9', sku: 'CBB_BSA_24SH_WT-BLK' }, { variant_id: '8', sku: 'cbb_t47_855_24sh_s' }];
    const r = resolveSkus(parseGrid({ A: [['', 'CBB_BSA_24SH_WT_BLK', '', 1], ['', 'CBB_T47_855__24SH_S', '', 1], ['', 'cbb_bsa_24sh_wt-blk', '', 1]] }), cat, R);
    expect(r.map((x) => [x.variant_id, x.match_status])).toEqual([['9', 'normalized'], ['8', 'normalized'], ['9', 'exact']]);
  });
  it('separates new products from probable typos (with suggestion); 1 % alert on anomalies only', () => {
    const r = resolveSkus(parseGrid({ A: [['', 'CBB_BSA_24HS_BLK', '', 1], ['', 'CCD_GRX_XPLR_NEW', '', 1]] }), [{ variant_id: '1', sku: 'CBB_BSA_24SH_BLK' }], R);
    expect(r.map((x) => [x.match_status, x.suggestion])).toEqual([['anomalie', 'CBB_BSA_24SH_BLK'], ['non créé dans Erplain', null]]);
    const items = [...Array(199)].map(() => ({ match_status: 'non créé dans Erplain' as const, discontinued: false }));
    expect(gridControl([...items, { match_status: 'exact', discontinued: true }]).alert).toBe(false);
    expect(gridControl([...items, { match_status: 'anomalie', discontinued: false }, { match_status: 'anomalie', discontinued: false }, { match_status: 'anomalie', discontinued: false }]).alert).toBe(true);
  });
});
