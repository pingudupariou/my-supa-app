import { describe, expect, it } from 'vitest';
import { auditSales, claudeExport } from './salesQualityModel';
const data = { from: '2026-01-01', to: '2026-01-31', read_at: 'now', undated_documents: 0,
  channels: [{ key: 'B2B', ca_ht: 1100, shipping_ht: 50, product_ht: 1000, residual_ht: 50, absolute_residual_ht: 50, docs: 2, no_lines: 0, missing_total: 0, no_customer: 0, missing_amount: 0 }],
  lines: [{ month: '2026-01', channel: 'B2B', customer: 'c1', key: 'v1', ca_ht: 700, qty: 7 }, { month: '2026-01', channel: 'A_CLASSER', customer: 'c2', key: 'v2', ca_ht: 300, qty: 3 }], documents: [] };
describe('contrôle du CA classé', () => {
  it('rapproche produits + livraison + écart au total Erplain', () => { const a = auditSales(data, { v1: 'Kits' }); expect(a.check).toBe(0); expect(a.residual).toBe(50); });
  it('alerte sur le CA à classer et sans catégorie', () => { const a = auditSales(data, { v1: 'Kits' }); expect(a.unclassified).toBe(300); expect(a.uncategorized).toBe(300); expect(a.alerts.length).toBeGreaterThanOrEqual(3); });
  it('export non prêt tant que des erreurs subsistent, faits complets', () => { const e = claudeExport(data, { v1: 'Kits' }, {}); expect(e.controls.ready_for_forecast).toBe(false); expect(e.facts.reduce((s, f) => s + f.ca_ht, 0)).toBe(1000); });
  it('never declares unverified currencies ready for a forecast', () => {
    const verifiedData = { ...data, channels: [{ ...data.channels[0], ca_ht: 1050, residual_ht: 0 }], lines: data.lines.map((l) => ({ ...l, channel: 'B2B' })) };
    const accounting = { from: data.from, to: data.to, ca_ht: 1050, monthly: [], neutralized_count: 0, neutralized_ht: 0, pairs: [], currencies: [], currency_pending: 3, last_read_at: null };
    const exportData = claudeExport({ ...verifiedData, accounting }, { v1: 'Kits', v2: 'Kits' }, {});
    expect(exportData.controls.ready_for_forecast).toBe(false);
    expect(exportData.accounting?.currency_pending).toBe(3);
  });
});
