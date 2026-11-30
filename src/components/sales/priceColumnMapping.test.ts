import { describe, expect, it } from 'vitest';
import { inferMapping, parseMapped } from './priceColumnMapping';
import { resolveUnified } from './unifiedPriceModel';

const sheets = { Tarifs: [['Catalogue 2027'], ['Code-barres', 'Référence', 'Shop', 'PPC HT', 'PPC TTC', 'Nom'], ['3700000000012', 'NEW_SKU', 80, 100, 120, 'Mon produit']] };
describe('colonnes au choix', () => {
  it('detects the real header row and maps EAN, SKU, Shop and both PPC columns', () => {
    const choice = inferMapping(sheets);
    expect(choice.headerRow).toBe(1);
    expect(choice.columns).toMatchObject({ ean: 0, sku: 1, SHOP: 2, ppc_ht: 3, ppc_ttc: 4 });
    const parsed = parseMapped(sheets, choice);
    expect(parsed.tiers).toEqual(['SHOP']);
    expect(parsed.products[0]).toMatchObject({ sku: 'NEW_SKU', ean: '3700000000012', prices: { SHOP: 80, DISTRI_1: null, DISTRI_2: null }, ppc_ht: 100, ppc_ttc: 120 });
  });
  it('uses user-selected columns instead of guessed headers', () => {
    const input = { Prix: [['A', 'B', 'C'], ['REFERENCE_1', '3700000000012', 45]] };
    const choice = inferMapping(input);
    choice.columns = { ...choice.columns, sku: 0, ean: 1, DISTRI_2: 2 };
    expect(parseMapped(input, choice).products[0]).toMatchObject({ sku: 'REFERENCE_1', ean: '3700000000012', prices: { DISTRI_2: 45 } });
  });
  it('never replaces unmapped grids when importing only Shop', () => {
    expect(parseMapped(sheets, inferMapping(sheets)).tiers).toEqual(['SHOP']);
  });
  it('keeps an explicit PPC HT even when it differs from TTC divided by 1.2', () => {
    const input = { Tarifs: [['SKU', 'Shop', 'PPC HT', 'PPC TTC'], ['TEST', 80, 95, 120]] };
    expect(parseMapped(input, inferMapping(input)).products[0]).toMatchObject({ ppc_ht: 95, ppc_ttc: 120 });
  });
  it('derives TTC from a mapped PPC HT when TTC is absent', () => {
    const input = { Tarifs: [['SKU', 'Shop', 'PPC HT'], ['TEST', 80, 100]] };
    expect(parseMapped(input, inferMapping(input)).products[0].ppc_ttc).toBe(120);
  });
  it('rejects duplicate column assignments before any catalog lookup', () => {
    const choice = inferMapping(sheets); choice.columns.DISTRI_1 = choice.columns.SHOP;
    expect(() => parseMapped(sheets, choice)).toThrow('deux champs');
  });
  it('requires SKU to persist local products without inventing an Erplain ID', () => {
    const choice = inferMapping(sheets); choice.columns.sku = null;
    expect(() => parseMapped(sheets, choice)).toThrow('SKU');
  });
});
describe('EAN prioritaire puis SKU et nouveautés locales', () => {
  const product = () => parseMapped(sheets, inferMapping(sheets)).products[0];
  const catalog = [{ variant_id: '10', sku: 'OTHER_SKU', ean: '3700000000012', label: 'Nom Erplain', category: 'PW', model_code: 'PW11', color: 'Rouge' }, { variant_id: '20', sku: 'NEW_SKU', ean: '3700000000098' }];
  it('prioritizes the unique Erplain EAN over a conflicting SKU and enriches the identity', () => {
    expect(resolveUnified([product()], catalog, [])[0]).toMatchObject({ variant_id: '10', sku: 'NEW_SKU', sku_erplain: 'OTHER_SKU', matched_by: 'EAN', label: 'Nom Erplain', family: 'PW', model_code: 'PW11', color: 'Rouge' });
  });
  it('honors the alternative SKU-first priority', () => {
    expect(resolveUnified([product()], catalog, [], [], 'sku')[0].variant_id).toBe('20');
  });
  it('falls back to SKU when the EAN is absent or not found', () => {
    for (const ean of [null, '3709999999999']) expect(resolveUnified([{ ...product(), ean }], catalog, [])[0].variant_id).toBe('20');
  });
  it('never chooses one of multiple Erplain variants with the same EAN', () => {
    expect(resolveUnified([product()], [...catalog, { variant_id: '30', sku: 'DUP', ean: '3700000000012' }], [])[0]).toMatchObject({ variant_id: null, match_status: 'anomalie', matched_by: 'EAN ambigu' });
  });
  it('preserves leading zeroes in EAN instead of turning distinct barcodes into one', () => {
    expect(resolveUnified([{ ...product(), ean: '03700000000012' }], catalog, [])[0].variant_id).toBe('20');
  });
  it('keeps new SKU products without an EAN locally pending, with no variant ID', () => {
    expect(resolveUnified([{ ...product(), ean: null }], [], [])[0]).toMatchObject({ variant_id: null, match_status: 'non créé dans Erplain', sku: 'NEW_SKU', prices: { SHOP: 80 } });
  });
  it('keeps explicit manual decisions above the automatic EAN match', () => {
    expect(resolveUnified([product()], catalog, [], [{ sku: 'NEW_SKU', variant_id: '20', match_status: 'exact', manual_match: true }])[0].variant_id).toBe('20');
  });
});