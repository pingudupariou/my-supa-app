import { NO_CATEGORY } from './salesStatsModel';
import type { AccountingAudit } from './salesAccountingModel';
import { accountingComparison } from './salesAccountingModel';

export type QualityLine = { month: string; channel: string; customer: string; customer_label?: string; key: string; label?: string; ca_ht: number; qty: number; cogs?: number; cov_ht?: number; missing_amount?: number };
export type QualityChannel = { key: string; ca_ht: number; shipping_ht: number; product_ht: number; residual_ht: number; absolute_residual_ht: number; docs: number; no_lines: number; missing_total: number; no_customer: number; missing_amount: number };
export type QualityDoc = { id: string; label: string; date: string; customer_label: string; channel: string; ca_ht: number | null; residual_ht: number; no_lines: boolean; missing_total: boolean; missing_amount: number };
export type QualityData = { channels: QualityChannel[]; lines: QualityLine[]; documents: QualityDoc[]; undated_documents: number; from: string; to: string; read_at: string; accounting?: AccountingAudit };

const r2 = (v: number) => Math.round(v * 100) / 100;
const add = (m: Map<string, any>, k: string, label: string, ca: number, qty: number) => { const o = m.get(k) ?? { key: k, label, ca_ht: 0, qty: 0 }; o.ca_ht += ca; o.qty += qty; m.set(k, o); };

/** Every invoiced euro lands in exactly one bucket: product categories + shipping + unexplained document residual = Erplain document total. */
export function auditSales(data: QualityData, catIdx: Record<string, string>) {
  const ca = r2(data.channels.reduce((s, c) => s + c.ca_ht, 0));
  const shipping = r2(data.channels.reduce((s, c) => s + c.shipping_ht, 0));
  const residual = r2(data.channels.reduce((s, c) => s + c.residual_ht, 0));
  const products = r2(data.lines.reduce((s, l) => s + l.ca_ht, 0));
  const unclassified = r2(data.lines.filter((l) => l.channel === 'A_CLASSER').reduce((s, l) => s + l.ca_ht, 0));
  const uncategorized = r2(data.lines.filter((l) => !catIdx[l.key]).reduce((s, l) => s + l.ca_ht, 0));
  const unknownProduct = r2(data.lines.filter((l) => l.key === '?').reduce((s, l) => s + l.ca_ht, 0));
  const top = (pred: (l: QualityLine) => boolean, by: 'customer' | 'key') => {
    const m = new Map<string, any>();
    for (const l of data.lines) if (pred(l)) add(m, by === 'customer' ? l.customer : l.key, (by === 'customer' ? l.customer_label : l.label) || (by === 'customer' ? l.customer : l.key), l.ca_ht, l.qty);
    return [...m.values()].map((x) => ({ ...x, ca_ht: r2(x.ca_ht) })).sort((a, b) => Math.abs(b.ca_ht) - Math.abs(a.ca_ht));
  };
  const alerts: { level: 'error' | 'warning'; text: string }[] = [];
  const docsNoLines = data.channels.reduce((s, c) => s + c.no_lines, 0);
  const missingTotal = data.channels.reduce((s, c) => s + c.missing_total, 0);
  if (Math.abs(unclassified) > 0.5) alerts.push({ level: 'error', text: `${unclassified.toFixed(2)} € HT de clients « À classer » (canal inconnu).` });
  if (Math.abs(uncategorized) > 0.5) alerts.push({ level: 'warning', text: `${uncategorized.toFixed(2)} € HT de produits sans catégorie du Plan produit.` });
  if (Math.abs(unknownProduct) > 0.5) alerts.push({ level: 'error', text: `${unknownProduct.toFixed(2)} € HT de lignes sans produit identifiable.` });
  if (Math.abs(residual) > 1) alerts.push({ level: 'error', text: `${residual.toFixed(2)} € HT d'écart entre totaux des factures/avoirs et leurs lignes produit + livraison.` });
  if (docsNoLines) alerts.push({ level: 'error', text: `${docsNoLines} document(s) sans ligne : CA non ventilé par produit.` });
  if (missingTotal) alerts.push({ level: 'error', text: `${missingTotal} document(s) sans total HT.` });
  if (data.undated_documents) alerts.push({ level: 'error', text: `${data.undated_documents} document(s) Erplain sans date : hors de toute période.` });
  if (data.accounting?.currency_pending) alerts.push({ level: 'error', text: `${data.accounting.currency_pending} document(s) : devise/taux non vérifiés, CA provisoire.` });
  return { ca, shipping, products, residual, unclassified, uncategorized, unknownProduct, check: r2(products + shipping + residual - ca), alerts,
    unclassifiedCustomers: top((l) => l.channel === 'A_CLASSER', 'customer'), uncategorizedProducts: top((l) => !catIdx[l.key], 'key') };
}

/** Structured export for an AI assistant: long-format facts plus controls, so totals can be re-derived. */
export function claudeExport(data: QualityData, catIdx: Record<string, string>, labels: Record<string, string>) {
  const a = auditSales(data, catIdx);
  return {
    source: 'Erplain — factures moins avoirs hors paires d’annulation neutralisées, HT converti en EUR lorsque la devise est vérifiée',
    period: { from: data.from, to: data.to }, read_at: data.read_at,
    rules: ['ca_ht_total = product_ht + shipping_ht + unexplained_residual_ht', 'Chaque ligne produit est comptée une fois (mois × canal × client × produit)', 'Coût vendu seulement si coût validé ; ne jamais remplacer un coût absent par 0'],
    controls: { ca_ht_total: a.ca, product_ht: a.products, shipping_ht: a.shipping, unexplained_residual_ht: a.residual, unclassified_channel_ht: a.unclassified, uncategorized_product_ht: a.uncategorized, alerts: a.alerts.map((x) => x.text), ready_for_forecast: !a.alerts.some((x) => x.level === 'error') && Math.abs(a.uncategorized) <= 0.5 },
    channels: data.channels.map((c) => ({ channel: labels[c.key] ?? c.key, ca_ht: c.ca_ht, product_ht: c.product_ht, shipping_ht: c.shipping_ht, residual_ht: c.residual_ht, documents: c.docs })),
    facts: data.lines.map((l) => ({ month: l.month, channel: labels[l.channel] ?? l.channel, customer_id: l.customer, customer: l.customer_label ?? l.customer, product_id: l.key, product: l.label ?? l.key, category: catIdx[l.key] ?? NO_CATEGORY, ca_ht: l.ca_ht, qty: l.qty, cogs_validated: l.cov_ht ? l.cogs ?? null : null, costed_ht: l.cov_ht ?? 0 })),
    accounting: data.accounting ? { ...data.accounting, comparison: accountingComparison(data.accounting) } : null,
  };
}

export function claudePrompt(exp: ReturnType<typeof claudeExport>) {
  return `Analyse ces ventes réelles Erplain pour un suivi et un prévisionnel fiables. Vérifie d'abord les contrôles (ready_for_forecast) ; signale toute alerte avant de projeter. Utilise les faits par mois, canal, client, produit et catégorie, sans recompter la livraison.\n\n\`\`\`json\n${JSON.stringify(exp)}\n\`\`\``;
}
