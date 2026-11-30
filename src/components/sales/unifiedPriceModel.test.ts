import { describe, expect, it } from 'vitest';
import fixture from './fixtures/unified2027.json';
import { parseUnified, resolveUnified, ruleProposal, unifiedControls } from './unifiedPriceModel';

const parsed = () => parseUnified(fixture);
describe('fichier unique 2027', () => {
  for (const [sku, suggested] of [['OSPWSH_EVO_105_O', 'OSPWSH_EVO_105_B'], ['OSPWSH_EVO_S_105_O', 'OSPWSH_EVO_S_105_B'], ['DISPLAY_27_NR03', 'DISPLAY_27_NR01']]) {
    it(`keeps user-confirmed ${sku} as new instead of attaching ${suggested}`, () => {
      const product = parsed().products.find((p) => p.sku === sku);
      if (!product) throw new Error('Produit absent du fichier');
      const result = resolveUnified([product], [{ variant_id: '10', sku: suggested }], [])[0];
      expect(result.match_status).toBe('non créé dans Erplain'); expect(result.variant_id).toBeNull();
    });
  }
  it('reads the 314 filled product rows from the supplied workbook', () => { expect(parsed().products).toHaveLength(314); });
  it('keeps all 127 discontinued products even when a price is absent', () => { expect(parsed().products.filter((p) => p.discontinued)).toHaveLength(127); });
  it('derives PPC HT from TTC / 1.2 despite the empty cached PPC HT column', () => { expect(parsed().products[0].ppc_ht).toBeCloseTo(329 / 1.2); });
  it('preserves 13 absent PPC values without blocking the 942 grid rows', () => {
    const p = parsed().products; expect(p.filter((p) => p.ppc_ttc == null)).toHaveLength(13);
    expect(unifiedControls(p).map((c) => [c.read, c.missing_price])).toEqual([[314, 0], [314, 0], [314, 0]]);
  });
  it('maps columns by header instead of position', () => {
    const sheet = fixture['Import grilles 2027'].map((row) => [...row].reverse());
    expect(parseUnified({ ...fixture, 'Import grilles 2027': sheet }).products).toEqual(parsed().products);
  });
  it('treats an Excel price error as absent, not as a blocked product', () => {
    const sheet = fixture['Import grilles 2027'].map((r) => [...r]); sheet[1][9] = '#VALUE!' as any;
    const products = parseUnified({ ...fixture, 'Import grilles 2027': sheet }).products;
    expect(products).toHaveLength(314); expect(products[0].prices.DISTRI_1).toBeNull();
  });
  it('prioritizes the explicit Erplain SKU over the grid SKU', () => {
    const p = { ...parsed().products[0], sku: 'GRID', sku_erplain: 'Exact' };
    expect(resolveUnified([p], [{ variant_id: '10', sku: 'GRID' }, { variant_id: '20', sku: 'EXACT' }], [])[0].variant_id).toBe('20');
  });
  it('flags multiple exact Erplain variants as an anomaly rather than choosing the last', () => {
    const p = { ...parsed().products[0], sku_erplain: 'EXACT' };
    expect(resolveUnified([p], [{ variant_id: '10', sku: 'EXACT' }, { variant_id: '20', sku: 'exact' }], [])[0].match_status).toBe('anomalie');
  });
  it('normalizes both sides using the workbook replacement rules', () => {
    const p = { ...parsed().products[0], sku: 'CBB_TEST_WT_BLK', sku_erplain: null };
    expect(resolveUnified([p], [{ variant_id: '10', sku: 'CBB_TEST_WT-BLK' }], parsed().rules.filter((r) => r.kind === 'replace'))[0].match_status).toBe('normalized');
  });
  it('preserves the manual attachment on reimport', () => {
    const p = parsed().products[0];
    expect(resolveUnified([p], [{ variant_id: '10', sku: 'MANUAL' }], [], [{ sku: p.sku, variant_id: '10', match_status: 'exact', manual_match: true }])[0].variant_id).toBe('10');
  });
  it('reuses a unique saved grid attachment even after the Erplain SKU changes', () => {
    const p = { ...parsed().products[0], sku: 'GRID', sku_erplain: null };
    const catalog = [{ variant_id: '10', sku: 'RENAMED', category: 'CCD' }, { variant_id: '20', sku: 'GRID' }];
    const saved = ['DISTRI_1', 'DISTRI_2', 'SHOP'].map(() => ({ sku: 'GRID', variant_id: '10', match_status: 'normalized', manual_match: false }));
    expect(resolveUnified([p], catalog, [], saved)[0]).toMatchObject({ variant_id: '10', family: 'CCD', matched_by: 'enregistré', prices: p.prices });
  });
  it('does not choose arbitrarily between conflicting saved grid attachments', () => {
    const p = { ...parsed().products[0], sku: 'GRID', sku_erplain: null };
    const catalog = [{ variant_id: '10', sku: 'GRID' }, { variant_id: '20', sku: 'GRID' }];
    const saved = catalog.map((c) => ({ sku: 'GRID', variant_id: c.variant_id, match_status: 'exact', manual_match: false }));
    expect(resolveUnified([p], catalog, [], saved)[0].match_status).toBe('anomalie');
  });
  it('retains unrelated existing rules and previews updates by kind and pattern', () => {
    const proposed = ruleProposal([{ kind: 'category', pattern: 'SPARE_CR', value: 'SPARE PART', priority: 30 }], parsed().rules);
    expect(proposed.find((p) => p.rule.pattern === 'SPARE_CR')?.action).toBe('modification');
    expect(proposed.find((p) => p.rule.pattern === 'SPARE_CR')?.rule.value).toBe('Plateaux');
    expect(parsed().mappings).toHaveLength(13);
  });
});