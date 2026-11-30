import { describe, expect, it } from 'vitest';
import { accountingComparison, PENNYLANE_REFERENCE, type AccountingAudit } from './salesAccountingModel';

const audit: AccountingAudit = { from: '2026-01-01', to: '2026-11-30', ca_ht: 934790.71, currency_pending: 1, neutralized_count: 184, neutralized_ht: 84304.3, pairs: [], currencies: [], last_read_at: null, monthly: [{ month: '2026-01', before_ht: 28779.14, ca_ht: 31952.47, neutralized_ht: 3173.33 }] };
describe('rapprochement Pennylane', () => {
  it('accepts a monthly gap of exactly 1% and rejects a gap exceeding 1%', () => {
    const comparison = accountingComparison({ ...audit, monthly: [
      { month: '2026-01', before_ht: 29378.25, ca_ht: 29378.25, neutralized_ht: 0 },
      { month: '2026-02', before_ht: 64743.02, ca_ht: 64743.02, neutralized_ht: 0 },
    ] });
    expect(comparison.rows[0].gap_pct).toBe(1);
    expect(comparison.rows[0].within_one_percent).toBe(true);
    expect(comparison.rows[1].within_one_percent).toBe(false);
  });
  it('uses the updated authoritative total 899445 rather than the rounded monthly sum', () => {
    expect(PENNYLANE_REFERENCE.total).toBe(899445);
    expect(accountingComparison(audit).gap_total).toBe(-35345.71);
  });
  it('subtracts corrected Erplain CA from the January reference 29675', () => {
    expect(accountingComparison(audit).rows[0].gap_ht).toBe(-2277.47);
  });
  it('does not compare a partial month to a complete monthly reference', () => {
    const result = accountingComparison({ ...audit, from: '2026-01-15' });
    expect(result.gap_total).toBeNull();
    expect(result.rows[0].gap_ht).toBeNull();
  });
  it('flags missing historical currency data as provisional', () => {
    expect(accountingComparison(audit).provisional).toBe(true);
    expect(accountingComparison({ ...audit, currency_pending: 0 }).provisional).toBe(false);
  });
});