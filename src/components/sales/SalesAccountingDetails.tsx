import type { AccountingAudit } from './salesAccountingModel';
import { accountingComparison } from './salesAccountingModel';
import { Button } from '@/components/ui/button';
import { Download } from 'lucide-react';
import { copyTable, toTSV } from '@/lib/clipboard';
import { toast } from 'sonner';

const eur = (n: number | null) => n == null ? '—' : new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(n);
export function SalesAccountingDetails({ audit }: { audit: AccountingAudit }) {
  const comparison = accountingComparison(audit);
  const exportPairs = () => {
    const tsv = toTSV(['Facture', 'Date facture', 'Avoir', 'Date avoir', 'Client', 'Montant neutralisé EUR', 'Appariement'], audit.pairs.map((p) => [p.invoice, p.invoice_date, p.credit, p.credit_date, p.customer, p.amount_ht, p.method]));
    const url = URL.createObjectURL(new Blob(['\ufeff' + tsv], { type: 'text/tab-separated-values;charset=utf-8' }));
    const a = document.createElement('a'); a.href = url; a.download = `annulations_${audit.from}_${audit.to}.tsv`; a.click(); URL.revokeObjectURL(url);
  };
  const copyMonths = async () => {
    const copied = await copyTable(['Mois', 'CA avant', 'Annulations neutralisées', 'CA corrigé', 'Pennylane comptes 70', 'Écart Pennylane − app', 'Écart absolu %', 'Dans la tolérance 1 %'], comparison.rows.map((r) => [r.month, r.before_ht, r.neutralized_ht, r.ca_ht, r.pennylane_ht ?? '', r.gap_ht ?? '', r.gap_pct ?? '', r.within_one_percent == null ? '' : r.within_one_percent ? 'Oui' : 'Non']));
    if (copied) toast.success('Tableau mensuel copié'); else toast.error('Copie refusée par le navigateur');
  };
  return <div className="space-y-3">
    <p className="font-medium">Annulations neutralisées : {audit.neutralized_count} · {eur(audit.neutralized_ht)}</p>
    {comparison.provisional && <p className="text-destructive">CA provisoire : devises et taux de {audit.currency_pending} documents à vérifier. Une relecture complète des ventes est nécessaire ; les anciennes valeurs ne sont pas encore certifiées en EUR.</p>}
    <details className="rounded-md border p-2">
      <summary className="cursor-pointer font-medium">Factures annulées et avoirs neutralisés — {audit.pairs.length} paires</summary>
      <Button size="sm" variant="outline" className="my-2" onClick={exportPairs}><Download className="mr-2 h-4 w-4" />Exporter les paires</Button>
      <div className="max-h-72 overflow-auto"><table className="w-full text-xs"><thead><tr className="text-left"><th>Facture · date</th><th>Avoir · date</th><th>Client</th><th>Appariement</th><th className="text-right">Montant neutralisé</th></tr></thead>
        <tbody>{audit.pairs.map((p) => <tr key={p.credit_id} className="border-t"><td className="py-1">{p.invoice} · {p.invoice_date}</td><td>{p.credit} · {p.credit_date}</td><td>{p.customer}</td><td>{p.method}</td><td className="text-right tabular-nums">{eur(p.amount_ht)}</td></tr>)}</tbody></table></div>
    </details>
    <details className="rounded-md border p-2">
      <summary className="cursor-pointer font-medium">Documents en devises — {audit.currencies.length}{comparison.provisional ? ' · lecture incomplète' : ''}</summary>
      <div className="max-h-72 overflow-auto"><table className="mt-2 w-full text-xs"><thead><tr className="text-left"><th>Document · date</th><th>Devise</th><th className="text-right">HT d’origine</th><th className="text-right">1 EUR =</th><th className="text-right">HT converti EUR</th><th>État</th></tr></thead>
        <tbody>{audit.currencies.map((d) => <tr key={d.id} className="border-t"><td className="py-1">{d.label} · {d.date}</td><td>{d.currency ?? 'Non lue'}</td><td className="text-right tabular-nums">{d.original_ht}</td><td className="text-right tabular-nums">{d.exchange_rate ?? '—'}</td><td className="text-right tabular-nums">{d.status === 'vérifié' ? eur(d.converted_ht) : 'À vérifier'}</td><td>{d.status}{!d.counted ? ' · exclu du CA' : ''}</td></tr>)}</tbody></table></div>
    </details>
    <details open className="rounded-md border p-2">
      <summary className="cursor-pointer font-medium">Rapprochement mensuel — Pennylane comptes 70{comparison.provisional ? ' · provisoire' : ''}</summary>
      <Button size="sm" variant="outline" className="my-2" onClick={copyMonths}>Copier pour Excel</Button>
      <div className="overflow-x-auto"><table className="w-full text-xs"><thead><tr className="text-left"><th>Mois</th><th className="text-right">Avant correction</th><th className="text-right">Annulations neutralisées</th><th className="text-right">CA corrigé</th><th className="text-right">Pennylane HT</th><th className="text-right">Écart Pennylane − app</th><th className="text-right">Écart % · seuil 1 %</th></tr></thead>
        <tbody>{comparison.rows.map((r) => <tr key={r.month} className="border-t"><td className="py-1">{r.month}</td><td className="text-right tabular-nums">{eur(r.before_ht)}</td><td className="text-right tabular-nums">{eur(r.neutralized_ht)}</td><td className="text-right tabular-nums">{eur(r.ca_ht)}</td><td className="text-right tabular-nums">{eur(r.pennylane_ht)}</td><td className="text-right tabular-nums">{eur(r.gap_ht)}</td><td className={`text-right tabular-nums ${r.within_one_percent === false ? 'font-semibold text-destructive' : ''}`}>{r.gap_pct == null ? '—' : `${r.gap_pct.toLocaleString('fr-FR')} % · ${r.within_one_percent ? '≤ 1 %' : '> 1 %'}`}</td></tr>)}</tbody>
        <tfoot><tr className="border-t font-semibold"><td>Total</td><td /><td className="text-right tabular-nums">{eur(audit.neutralized_ht)}</td><td className="text-right tabular-nums">{eur(audit.ca_ht)}</td><td className="text-right tabular-nums">{eur(comparison.reference_total)}</td><td className="text-right tabular-nums">{eur(comparison.gap_total)}</td></tr></tfoot></table></div>
      <p className="mt-2 text-xs text-muted-foreground">Référence Pennylane fournie le 30/11/2026 : 899 445 € HT. Les mois arrondis totalisent 899 447 € (écart d’arrondi de 2 €). Comparaison disponible sur la période complète du 01/01 au 30/11/2026.</p>
    </details>
  </div>;
}