import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { AlertTriangle, Bot, CheckCircle2, Download, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { auditSales, claudeExport, claudePrompt, type QualityData } from './salesQualityModel';
import { CHANNELS, salesChannelLabel } from './salesStatsModel';
import { SalesAccountingDetails } from './SalesAccountingDetails';

const eur = (v: number) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 2 }).format(v);

/** Read-only check that every invoiced euro is classified by channel and product category, plus an AI-ready export. */
type Unref = { id: string; date: string; document: string; customer: string; label: string | null; amount_ht: number | null };
export function SalesQualityPanel({ from, to, catIdx, refreshKey, catalog = [] }: { from: string; to: string; catIdx: Record<string, string>; refreshKey: unknown; catalog?: { variant_id: string; model_code: string | null }[] }) {
  const [unref, setUnref] = useState<Unref[]>([]);
  useEffect(() => {
    let live = true;
    supabase.rpc('sales_unreferenced_lines' as any, { _from: from, _to: to }).then(({ data: d }) => { if (live) setUnref((d as any) ?? []); });
    return () => { live = false; };
  }, [from, to, refreshKey]);
  const models = useMemo(() => new Set(catalog.filter((r) => r.model_code).map((r) => r.variant_id)), [catalog]);
  const [data, setData] = useState<QualityData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    let live = true; setLoading(true);
    supabase.rpc('sales_quality' as any, { _from: from, _to: to }).then(({ data: d, error: e }) => {
      if (!live) return; setLoading(false);
      if (e) setError(e.message); else { setError(null); setData(d as any); }
    });
    return () => { live = false; };
  }, [from, to, refreshKey]);
  const audit = useMemo(() => data && auditSales(data, catIdx), [data, catIdx]);
  const labels = Object.fromEntries(CHANNELS.map((c) => [c, salesChannelLabel(c)]));
  const exp = () => data ? claudeExport(data, catIdx, labels) : null;
  const copyClaude = async () => {
    const exported = exp();
    if (!exported) return;
    try { await navigator.clipboard.writeText(claudePrompt(exported)); toast.success('Données copiées : collez-les dans Claude.'); }
    catch { toast.error('Le navigateur a refusé la copie : utilisez le téléchargement.'); }
  };
  const download = () => {
    const exported = exp();
    if (!exported) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(exported, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = `ventes-erplain-claude_${from}_${to}.json`; a.click(); URL.revokeObjectURL(url);
  };
  const ok = audit && !audit.alerts.length;
  return (
    <Card className={ok ? 'border-primary/30' : 'border-destructive/40'}>
      <CardHeader className="pb-2 flex flex-row flex-wrap items-center justify-between gap-2 space-y-0">
        <CardTitle className="text-base flex items-center gap-2">{loading ? <Loader2 className="h-4 w-4 animate-spin" /> : ok ? <CheckCircle2 className="h-4 w-4 text-primary" /> : <AlertTriangle className="h-4 w-4 text-destructive" />}Contrôle du classement (canaux et catégories)</CardTitle>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={copyClaude} disabled={!data}><Bot className="h-4 w-4 mr-2" />Copier pour Claude</Button>
          <Button size="sm" variant="outline" onClick={download} disabled={!data}><Download className="h-4 w-4 mr-2" />Télécharger les données (JSON)</Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {error && <p className="text-destructive">Contrôle indisponible : {error}</p>}
        {audit && <>
          <div className="grid gap-2 md:grid-cols-5">
            {[['CA HT Erplain', audit.ca], ['Lignes produit', audit.products], ['Livraison', audit.shipping], ['Canal « À classer »', audit.unclassified], ['Sans catégorie', audit.uncategorized]].map(([l, v]) => (
              <div key={l as string} className="rounded-md border p-2"><p className="text-xs text-muted-foreground">{l}</p><p className={`font-semibold tabular-nums ${(l === 'Canal « À classer »' || l === 'Sans catégorie') && Math.abs(v as number) > 0.5 ? 'text-destructive' : ''}`}>{eur(v as number)}</p></div>))}
          </div>
          {(() => { const noModel = (data?.lines ?? []).filter((l) => !models.has(l.key)).reduce((t, l) => t + l.ca_ht, 0);
            return <p className="text-xs">CA produits (avoirs déduits) <b className="tabular-nums">{eur(audit.products)}</b> · sans catégorie <b className="tabular-nums">{eur(audit.uncategorized)}</b> · sans modèle <b className="tabular-nums">{eur(noModel)}</b></p>; })()}
          <p className="text-xs text-muted-foreground">Produits + livraison {Math.abs(audit.residual) > 0.01 ? `+ écart non ventilé ${eur(audit.residual)} ` : ''}= CA HT Erplain {Math.abs(audit.check) < 0.02 ? '✓' : `(différence ${eur(audit.check)})`}.</p>
          {data?.accounting && <SalesAccountingDetails audit={data.accounting} />}
          {ok ? <p className="text-primary">Tout le CA de la période est classé par canal et catégorie : données prêtes pour le suivi et le prévisionnel.</p>
            : <ul className="space-y-1">{audit.alerts.map((a) => <li key={a.text} className={a.level === 'error' ? 'text-destructive' : 'text-amber-600'}>• {a.text}</li>)}</ul>}
          <div className="grid gap-3 md:grid-cols-2">
            {[['Clients à classer (Classement clients)', audit.unclassifiedCustomers], ['Produits sans catégorie', audit.uncategorizedProducts]].map(([t, rows]: any) => rows.length > 0 && (
              <details key={t} className="rounded-md border p-2"><summary className="cursor-pointer font-medium">{t} — {rows.length}</summary>
                {t === 'Produits sans catégorie' && <a href="#catalogue-produits" className="mt-1 block text-xs text-primary underline">Corriger dans l’écran Produits</a>}
                <ul className="mt-2 max-h-56 overflow-auto text-xs">{rows.slice(0, 100).map((r: any) => <li key={r.key} className="flex justify-between gap-2 py-0.5"><span className="truncate">{r.label}</span><span className="tabular-nums">{eur(r.ca_ht)}</span></li>)}</ul></details>))}
            {unref.length > 0 && <details className="rounded-md border p-2 md:col-span-2"><summary className="cursor-pointer font-medium">Lignes sans référence (à corriger dans Erplain) — {unref.length} · {eur(unref.reduce((t, u) => t + (Number(u.amount_ht) || 0), 0))}</summary>
              <table className="mt-2 w-full text-xs"><thead><tr className="text-left"><th>Date</th><th>Document</th><th>Client</th><th>Libellé</th><th className="text-right">Montant HT</th></tr></thead>
                <tbody>{unref.map((u) => <tr key={u.id} className="border-t"><td>{u.date}</td><td>{u.document}</td><td>{u.customer}</td><td className="max-w-[320px] truncate">{u.label}</td><td className="text-right tabular-nums">{eur(Number(u.amount_ht) || 0)}</td></tr>)}</tbody></table></details>}
            {!!data?.documents.length && <details className="rounded-md border p-2 md:col-span-2"><summary className="cursor-pointer font-medium">Documents Erplain à vérifier — {data.documents.length}</summary>
              <ul className="mt-2 max-h-56 overflow-auto text-xs">{data.documents.slice(0, 100).map((d) => <li key={d.id} className="flex justify-between gap-2 py-0.5"><span className="truncate">{d.label} · {d.date} · {d.customer_label}{d.no_lines ? ' · sans ligne' : ''}{d.missing_total ? ' · sans total' : ''}</span><span className="tabular-nums">écart {eur(d.residual_ht)}</span></li>)}</ul></details>}
          </div>
        </>}
      </CardContent>
    </Card>
  );
}
