import { useEffect, useState } from 'react';
import * as XLSX from 'xlsx';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Download } from 'lucide-react';
import { bounded, readAll } from './priceImportIO';

export function PlannedCatalogPanel({ canWrite, refreshKey }: { canWrite: boolean; refreshKey: unknown }) {
  const [planned, setPlanned] = useState<any[]>([]);
  const [anomalies, setAnomalies] = useState<any[]>([]);
  const [catalog, setCatalog] = useState<any[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState<any>(null);
  const load = async () => {
    try {
      const [p, a, c] = await Promise.all([
        readAll<any>((f) => supabase.from('planned_catalog_products' as any).select('*').is('variant_id', null).order('sku').range(f, f + 999) as any, 'Lecture des produits prévus'),
        readAll<any>((f) => supabase.from('price_list_items' as any).select('*').eq('match_status', 'anomalie').order('id').range(f, f + 999) as any, 'Lecture des anomalies'),
        readAll<any>((f) => supabase.from('product_catalog' as any).select('variant_id,sku').order('variant_id').range(f, f + 999) as any, 'Lecture du catalogue'),
      ]);
      setPlanned(p); setAnomalies([...new Map(a.map((i) => [i.sku.toUpperCase(), i])).values()]); setCatalog(c); setError('');
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  };
  useEffect(() => { void load(); }, [refreshKey]);
  const action = async (work: () => Promise<void>) => { setBusy(true); try { await work(); await load(); } catch (e) { setError(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); } };
  const attach = (row: any, id: string) => action(async () => {
    const r = await bounded(supabase.from('price_list_items' as any).update({ variant_id: id, match_status: 'exact', suggestion: null, manual_match: true } as any).eq('sku', row.sku), 'Validation du rattachement');
    if (r.error) throw new Error(r.error.message);
    const reconciled = await bounded(supabase.rpc('reattach_price_catalog' as any), 'Fusion du catalogue'); if (reconciled.error) throw new Error(reconciled.error.message);
  });
  const markNew = (row: any) => action(async () => {
    const r = await bounded(supabase.from('price_list_items' as any).update({ variant_id: null, match_status: 'non créé dans Erplain', suggestion: null, manual_match: true } as any).eq('sku', row.sku), 'Validation de la nouveauté');
    if (r.error) throw new Error(r.error.message);
    const [items, lists] = await Promise.all([
      bounded(supabase.from('price_list_items' as any).select('price_list_id,price_ht').eq('sku', row.sku), 'Lecture des prix'),
      bounded(supabase.from('price_lists' as any).select('id,tier').eq('year', 2027), 'Lecture des grilles'),
    ]);
    if (items.error || lists.error) throw new Error(items.error?.message ?? lists.error?.message);
    const tiers = new Map(((lists.data as any[]) ?? []).map((l) => [l.id, l.tier]));
    const prices = Object.fromEntries(((items.data as any[]) ?? []).map((i) => [tiers.get(i.price_list_id), i.price_ht]));
    const saved = await bounded(supabase.from('planned_catalog_products' as any).upsert({ sku: row.sku.toUpperCase(), label: row.label, family: row.family, model_code: row.model_code, color: row.color, status_2027: row.status_2027, ean: row.ean, prices, ppc_ttc: row.ppc_ttc, ppc_ht: row.ppc_ht } as any), 'Enregistrement du produit prévu');
    if (saved.error) throw new Error(saved.error.message);
  });
  const saveEdit = () => action(async () => {
    if (!edit) return;
    const r = await bounded(supabase.from('planned_catalog_products' as any).update({ label: edit.label, family: edit.family, model_code: edit.model_code, color: edit.color, status_2027: edit.status_2027, source: 'manual' } as any).eq('sku', edit.sku), 'Correction du produit prévu');
    if (r.error) throw new Error(r.error.message); setEdit(null);
  });
  const exportNew = () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['SKU', 'Désignation', 'Famille', 'Distri 1 HT', 'Distri 2 HT', 'Shop HT', 'PPC TTC', 'EAN'], ...planned.map((p) => [p.sku, p.label, p.family, p.prices?.DISTRI_1, p.prices?.DISTRI_2, p.prices?.SHOP, p.ppc_ttc, p.ean])]), 'Nouveautés Erplain');
    XLSX.writeFile(wb, 'NOVARIDE_Nouveautes_Erplain_2027.xlsx');
  };
  return <section className="space-y-2 border-t pt-3">
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <details className="rounded-md border p-2"><summary className="cursor-pointer text-sm font-medium">Produits prévus 2027 — nouveautés à créer dans Erplain ({planned.length}) · CA = 0 €</summary>
      <Button size="sm" variant="outline" className="my-2" onClick={exportNew}><Download className="mr-2 h-4 w-4" />Exporter Excel</Button>
      {edit && <div className="mb-2 flex flex-wrap gap-2"><span className="text-xs">{edit.sku}</span>{['label', 'family', 'model_code', 'color', 'status_2027'].map((k) => <Input key={k} className="w-40" aria-label={`Modifier ${k}`} value={edit[k] ?? ''} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} />)}<Button size="sm" disabled={busy} onClick={() => void saveEdit()}>Enregistrer</Button><Button size="sm" variant="outline" onClick={() => setEdit(null)}>Annuler</Button></div>}
      <div className="max-h-72 overflow-auto"><table className="w-full text-xs"><thead><tr className="text-left"><th>SKU</th><th>Désignation</th><th>Famille</th><th>Modèle</th><th>Statut</th><th>CA</th><th /></tr></thead><tbody>{planned.map((p) => <tr key={p.sku} className="border-t"><td className="py-1 font-mono">{p.sku}</td><td>{p.label}</td><td>{p.family}</td><td>{p.model_code}</td><td>À créer dans Erplain · {p.status_2027}</td><td>0 €</td><td>{canWrite && <Button size="sm" variant="outline" onClick={() => setEdit(p)}>Modifier</Button>}</td></tr>)}</tbody></table></div>
    </details>
    {anomalies.length > 0 && <details open className="rounded-md border p-2"><summary className="cursor-pointer text-sm font-medium text-destructive">Anomalies tarifaires — {anomalies.length}</summary>
      {anomalies.map((a) => { const target = (a.sku_erplain || a.suggestion || a.sku).replace(/ \(\d+ variantes\)$/, ''); return <div key={a.sku} className="flex flex-wrap gap-2 border-t py-2 text-xs"><span>{a.sku} → {a.suggestion}</span>{canWrite && <>{catalog.filter((c) => c.sku?.toUpperCase() === target.toUpperCase()).map((c) => <Button key={c.variant_id} size="sm" variant="outline" disabled={busy} onClick={() => void attach(a, c.variant_id)}>Valider la suggestion {c.variant_id}</Button>)}<Button size="sm" variant="outline" disabled={busy} onClick={() => void markNew(a)}>Marquer comme nouveauté</Button></>}</div>; })}
    </details>}
  </section>;
}