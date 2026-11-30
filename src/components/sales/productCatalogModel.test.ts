import { describe, expect, it } from 'vitest';
import { catalogCategoryIndex, categoryOf, mergeCatalog, missingCa, planSyncRows, previewRules, ruleRows, type CatalogRule } from './productCatalogModel';

const R: CatalogRule[] = [
  { kind: 'replace', pattern: '_WT-', value: '_WT_', priority: 10 }, { kind: 'replace', pattern: '855__', value: '855_', priority: 11 },
  ...['BLK', 'GLD', 'GR', 'S', 'R', 'B', 'P', 'O'].map((c, i) => ({ kind: 'color' as const, pattern: `_${c}`, value: c, priority: 20 + i })),
  { kind: 'category', pattern: 'SPARE_CR', value: 'Plateaux', priority: 30 }, { kind: 'category', pattern: '^NRC20[0-9]{2}', value: 'OEM-NRM', priority: 31 },
  { kind: 'category', pattern: 'NRM', value: 'OEM-NRM', priority: 32 }, { kind: 'category', pattern: 'OSPWSH', value: 'CCD', priority: 40 },
  { kind: 'category', pattern: 'OSPWSR', value: 'CCD', priority: 41 }, { kind: 'category', pattern: 'PW_EVO', value: 'PW', priority: 43 },
  { kind: 'category', pattern: 'CBB', value: 'CBB', priority: 44 }, { kind: 'category', pattern: 'NRC', value: 'NRC', priority: 50 },
  { kind: 'category', pattern: 'CR', value: 'Plateaux', priority: 54 }, { kind: 'category', pattern: 'SPARE', value: 'SPARE PART', priority: 60 },
  { kind: 'category', pattern: 'DISPLAY', value: 'PLV', priority: 61 },
];
const p = (variant_id: string, sku: string) => ({ variant_id, sku, label: null });

describe('product catalog rules', () => {
  it('derives model code and color', () => {
    const [a, b] = ruleRows([p('1', 'OSPWSH_EVO_S_BLK'), p('2', 'CBB_BSA_24SH_WT-BLK')], R);
    expect([a.model_code, a.color, a.category]).toEqual(['OSPWSH_EVO_S', 'BLK', 'CCD']);
    expect([b.model_code, b.color]).toEqual(['CBB_BSA_24SH_WT', 'BLK']);
  });
  it('joins colored CBB without WT to the WT model when it exists', () => {
    const rows = ruleRows([p('1', 'CBB_BB86_24SH_BLK'), p('2', 'CBB_BB86_24SH_WT_BLK'), p('3', 'CBB_BSA_29SR_R')], R);
    expect(rows.map((r) => r.model_code)).toEqual(['CBB_BB86_24SH_WT', 'CBB_BB86_24SH_WT', 'CBB_BSA_29SR']);
  });
  it('normalizes 855__', () => expect(ruleRows([p('1', 'CBB_T47_855__24SH_S')], R)[0].model_code).toBe('CBB_T47_855_24SH'));
  it('applies category prefixes in priority order', () => {
    expect(categoryOf('NRC2022051', R)).toBe('OEM-NRM');
    expect(categoryOf('NRC_UDH_SHIM_BLK', R)).toBe('NRC');
    expect(categoryOf('SPARE_CR_40T', R)).toBe('Plateaux');
    expect(categoryOf('SPARE_SCREW', R)).toBe('SPARE PART');
    expect(categoryOf('DISPLAY_A', R)).toBe('PLV');
    expect(categoryOf('XYZ', R)).toBeNull();
  });
  it('never overwrites manual rows; plan categories win over rules', () => {
    const rules = ruleRows([p('1', 'NRC_A_BLK'), p('2', 'NRC_B_BLK')], R);
    const stored = [{ ...rules[0], category: 'Perso', source: 'manual' as const }];
    const out = mergeCatalog(stored, rules, { '1': 'Plan X', '2': 'Plan Y' });
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ variant_id: '2', category: 'Plan Y', source: 'plan' });
  });
  it('returns nothing when the catalog is already up to date', () => {
    const rules = ruleRows([p('1', 'NRC_A_BLK')], R);
    expect(mergeCatalog(rules, rules, {})).toEqual([]);
  });
  it('routine Erplain reads retain the saved category, model and plan link', () => {
    const rules = ruleRows([p('1', 'NRC_A_BLK')], R);
    const stored = [{ ...rules[0], category: 'Groupe enregistré', model_code: 'Modèle enregistré', source: 'plan' as const }];
    expect(mergeCatalog(stored, rules, {}, new Set(), true)).toEqual([]);
    expect(mergeCatalog(stored, rules, { '1': 'Autre plan ouvert' }, new Set(), true)).toEqual([]);
  });
  it('routine reads fill a missing category without replacing saved product information', () => {
    const rules = ruleRows([p('1', 'NRC_A_BLK')], R);
    const stored = [{ ...rules[0], category: null, model_code: 'Modèle enregistré' }];
    expect(mergeCatalog(stored, rules, {}, new Set(), true)[0]).toMatchObject({ category: 'NRC', model_code: 'Modèle enregistré' });
  });
  it('explicit rule reapplication remains available after preserving a saved category', () => {
    const rules = ruleRows([p('1', 'NRC_A_BLK')], R);
    const stored = [{ ...rules[0], category: 'Ancienne catégorie' }];
    expect(mergeCatalog(stored, rules, {})[0].category).toBe('NRC');
  });
  it('category index reads catalog first, JSON as fallback', () => {
    expect(catalogCategoryIndex([{ variant_id: '1', category: 'CCD' }, { variant_id: '2', category: null }], { '1': 'Old', '2': 'Plan', '3': 'P3' }))
      .toEqual({ '1': 'CCD', '2': 'Plan', '3': 'P3' });
  });
  it('status rules mark families as arrêté, case-insensitive prefix', () => {
    const rules: CatalogRule[] = [...R, { kind: 'status', pattern: 'pw11t', value: 'arrêté', priority: 10 }, { kind: 'category', pattern: 'PW11T', value: 'PW', priority: 45 }];
    const [a, b] = ruleRows([p('1', 'PW11T_X_BLK'), p('2', 'PW_EVO_S_BLK')], rules);
    expect(a).toMatchObject({ category: 'PW', status: 'arrêté' });
    expect(b.status).toBeNull();
  });
  it('rule preview lists changed rows with their CA, never manual rows', () => {
    const prods = [p('1', 'OSPWCA_A'), p('2', 'OSPWCA_B')];
    const stored = ruleRows(prods, R).map((r, i) => (i === 1 ? { ...r, source: 'manual' as const } : r));
    const next = [...R, { kind: 'category' as const, pattern: 'OSPWCA', value: 'CCD', priority: 39 }];
    const pv = previewRules(prods, stored, next, {}, { '1': 100, '2': 50 });
    expect(pv.changes.map((c) => c.after.variant_id)).toEqual(['1']);
    expect(pv.ca).toBe(100);
  });
  it('plan grouping save updates non-manual catalog rows only', () => {
    const stored = ruleRows([p('1', 'NRC_A'), p('2', 'NRC_B')], R).map((r, i) => (i ? { ...r, source: 'manual' as const } : r));
    expect(planSyncRows(stored, { '1': 'G', '2': 'G' })).toEqual([{ ...stored[0], category: 'G', source: 'plan' }]);
  });
  it('credit notes subtract: signed CA, never absolute values', () => {
    const stored = ruleRows([p('1', 'NRC_A'), p('2', 'ZZZ')], R);
    // invoice 1000 + credit note -200 on product 1; product 2 uncategorized with a -50 credit note
    const m = missingCa(stored, { '1': 1000 - 200, '2': -50 });
    expect(m.total).toBe(750);
    expect(m.noCat).toBe(-50);
  });
});
