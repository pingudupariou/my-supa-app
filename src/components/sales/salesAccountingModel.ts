export type CancellationPair = { credit_id: string; credit: string; credit_date: string; invoice_id: string; invoice: string; invoice_date: string; customer: string; amount_ht: number; method: string };
export type CurrencyDocument = { id: string; label: string; date: string; customer: string; currency: string | null; original_ht: number; exchange_rate: number | null; converted_ht: number | null; status: string; counted: boolean };
export type AccountingAudit = { neutralized_count: number; neutralized_ht: number; pairs: CancellationPair[]; currencies: CurrencyDocument[]; currency_pending: number; monthly: { month: string; before_ht: number; ca_ht: number; neutralized_ht: number }[]; ca_ht: number; from: string; to: string; last_read_at: string | null };

// User-supplied accounting reference, read on 30 November 2026; rounded monthly
// figures sum to 899447, while the authoritative supplied total is 899445.
export const PENNYLANE_REFERENCE = {
  from: '2026-01-01', to: '2026-11-30', total: 899445,
  months: Object.fromEntries([29675, 65397, 81457, 72426, 110706, 126639, 107797, 61460, 71520, 72600, 99770].map((amount, i) => [`2026-${String(i + 1).padStart(2, '0')}`, amount])),
};
const round = (n: number) => Math.round(n * 100) / 100;
export function accountingComparison(audit: AccountingAudit) {
  const complete = audit.from === PENNYLANE_REFERENCE.from && audit.to === PENNYLANE_REFERENCE.to;
  return {
    rows: audit.monthly.map((m) => {
      const reference = complete ? PENNYLANE_REFERENCE.months[m.month] ?? null : null;
      const gap = reference == null ? null : round(reference - m.ca_ht);
      const gapPct = reference == null || reference === 0 || gap == null ? null : Math.abs(gap) / Math.abs(reference) * 100;
      return { ...m, pennylane_ht: reference, gap_ht: gap, gap_pct: gapPct == null ? null : round(gapPct), within_one_percent: gapPct == null ? null : gapPct <= 1 };
    }),
    reference_total: complete ? PENNYLANE_REFERENCE.total : null,
    gap_total: complete ? round(PENNYLANE_REFERENCE.total - audit.ca_ht) : null,
    provisional: audit.currency_pending > 0,
  };
}