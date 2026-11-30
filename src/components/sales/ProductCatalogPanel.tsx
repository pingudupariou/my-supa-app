import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Loader2, Package, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { RuleEditorDialog } from './RuleEditorDialog';
import { syncErplainProducts } from './catalogErplainSync';
import { mappedCatalog, mergeCatalog, ruleRows, STATUSES, type CatalogRow, type CatalogRule } from './productCatalogModel';
import { PlannedCatalogPanel } from './PlannedCatalogPanel';
import { bounded, readAll } from './priceImportIO';

const eur = (v: number) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(v);
const NONE = '__none__';

/**
 * « Produits » : product_catalog list (one row per Erplain variant) with current-year CA and bulk correction.
 * On load it fills/refreshes rule and Product-plan rows; manual rows are never touched.
 */
export function ProductCatalogPanel({ planIdx, canWrite, refreshKey, onCatalog }: {
  planIdx: Record<string, string>; canWrite: boolean; refreshKey: unknown; onCatalog: (rows: CatalogRow[]) => void;
}) {
  const year = new Date().getFullYear();
  const [rows, setRows] = useState<CatalogRow[]>([]);
  const [ca, setCa] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(false);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [edit, setEdit] = useState({ category: '', model_code: '', status: '' });
  const [open, setOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [discontinued, setDiscontinued] = useState<Set<string>>(new Set());
  const [products, setProducts] = useState<{ variant_id: string; sku: string | null; label: string | null }[]>([]);
  useEffect(() => {
    const h = () => { if (location.hash === '#catalogue-produits') setOpen(true); };
    h(); window.addEventListener('hashchange', h); return () => window.removeEventListener('hashchange', h);
  }, []);

  const load = async (reapplyRules = false) => {
    setLoading(true);
    try {
    const [cat0, rules0, sales, mappings] = await Promise.all([
      readAll<any>((f) => supabase.from('product_catalog' as any).select('variant_id,sku,label,model_code,category,subcategory,color,status,source').order('variant_id').range(f, f + 999) as any, 'Lecture du catalogue').then((data) => ({ data, error: null })),
      bounded(supabase.from('product_category_rules' as any).select('kind,pattern,value,priority,enabled').limit(1000), 'Lecture des règles'),
      bounded(supabase.rpc('sales_customer_product' as any, { _from: `${year - 1}-01-01`, _to: `${year}-12-31` }), 'Lecture des ventes'),
      bounded(supabase.from('category_mapping' as any).select('original_name,official_category'), 'Lecture des catégories'),
    ]);
    if (mappings.error) throw new Error(mappings.error.message);
    const discRes = await bounded(supabase.from('price_list_items' as any).select('variant_id').eq('discontinued', true).not('variant_id', 'is', null).limit(10000), 'Lecture des arrêtés');
    if (discRes.error) throw new Error(discRes.error.message);
    const disc = new Set<string>(((discRes.data as any[]) ?? []).map((d) => String(d.variant_id)));
    setDiscontinued(disc);
    if (cat0.error || rules0.error) { toast.error('Lecture du catalogue produits impossible : ' + (cat0.error ?? rules0.error)?.message); return; }
    // The 2-year sales read can time out: keep the stored catalog and current-year CA instead of blocking the screen.
    if (sales.error) toast.warning('Ventes 2 ans non lues (' + sales.error.message + ') : catalogue affiché sans mise à jour des nouveaux produits.');
    const storedById = new Map(((cat0.data as any[]) ?? []).map((r: any) => [String(r.variant_id), r as CatalogRow]));
    const products = new Map<string, { variant_id: string; sku: string | null; label: string | null }>();
    const caY: Record<string, number> = {};
    for (const l of (sales.data as any[]) ?? []) {
      if (!l.key) continue;
      const lab = String(l.label ?? '');
      const sku = lab.split(' ')[0] || null;
      // Keep the stored SKU/label (Erplain product read) so sales labels never flip them back.
      const st = storedById.get(String(l.key));
      if (!products.has(l.key)) products.set(l.key, st ? { variant_id: st.variant_id, sku: st.sku, label: st.label } : { variant_id: String(l.key), sku, label: lab.slice((sku ?? '').length).trim() || null });
    }
    // Current-year CA per variant (same RPC as the stats tabs).
    const cur = await bounded(supabase.rpc('sales_customer_product' as any, { _from: `${year}-01-01`, _to: `${year}-12-31` }), 'Lecture du CA produits');
    for (const l of (cur.data as any[]) ?? []) if (l.key) caY[l.key] = (caY[l.key] ?? 0) + (Number(l.ca_ht) || 0);
    let stored = (cat0.data as any[]) as CatalogRow[];
    if (canWrite && !sales.error) {
      const diff = mappedCatalog(mergeCatalog(stored, ruleRows([...products.values()], (rules0.data as any[]) as CatalogRule[]), planIdx, disc, !reapplyRules), (mappings.data as any[]) ?? []);
      for (let i = 0; i < diff.length; i += 500) {
        const { error } = await bounded(supabase.from('product_catalog' as any).upsert(diff.slice(i, i + 500) as any), 'Mise à jour du catalogue');
        if (error) { toast.error('Mise à jour du catalogue impossible : ' + error.message); break; }
      }
      if (diff.length) {
        const m = new Map(stored.map((r) => [r.variant_id, r]));
        for (const d of diff) m.set(d.variant_id, d);
        stored = [...m.values()];
      }
    }
    stored = mappedCatalog(stored, (mappings.data as any[]) ?? []);
    setRows(stored); setCa(caY); setProducts([...products.values()]); onCatalog(stored);
    } catch (e) { toast.error('Lecture du catalogue produits impossible : ' + (e instanceof Error ? e.message : String(e))); }
    finally { setLoading(false); }
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void load(); }, [refreshKey, canWrite, JSON.stringify(planIdx)]);

  const cats = useMemo(() => [...new Set(rows.map((r) => r.category).filter(Boolean) as string[])].sort(), [rows]);
  const shown = useMemo(() => rows
    .filter((r) => !onlyMissing || !r.category || !r.model_code)
    .filter((r) => !cat || (cat === NONE ? !r.category : r.category === cat))
    .filter((r) => !q || `${r.sku} ${r.label} ${r.model_code}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (ca[b.variant_id] ?? 0) - (ca[a.variant_id] ?? 0)), [rows, onlyMissing, cat, q, ca]);
  const missingCa = rows.filter((r) => !r.category).reduce((s, r) => s + (ca[r.variant_id] ?? 0), 0);
  const totalCa = Object.values(ca).reduce((s, v) => s + v, 0);

  const [erp, setErp] = useState<string | null>(null);
  const readErplain = async () => {
    setErp('Lecture des produits Erplain…');
    try {
      const r = await syncErplainProducts(planIdx, (n, t) => setErp(`Lecture des produits Erplain : ${n}${t ? ' / ' + t : ''}`));
      toast.success(`${r.read} variantes Erplain lues · ${r.added} ajoutées au catalogue · ${r.updated} mises à jour · ${r.attached} ligne(s) de grille rattachée(s). Aucune écriture dans Erplain.`);
      await load();
    } catch (e: any) { toast.error('Lecture des produits Erplain interrompue : ' + (e?.message ?? e)); }
    setErp(null);
  };

  const apply = async () => {
    const patch: Partial<CatalogRow> = {};
    if (edit.category.trim()) patch.category = edit.category.trim();
    if (edit.model_code.trim()) patch.model_code = edit.model_code.trim();
    if (edit.status) patch.status = edit.status === NONE ? null : edit.status;
    if (!Object.keys(patch).length || !sel.size) return;
    const up = rows.filter((r) => sel.has(r.variant_id)).map((r) => ({ ...r, ...patch, source: 'manual' as const }));
    const { error } = await supabase.from('product_catalog' as any).upsert(up as any);
    if (error) { toast.error(error.message); return; }
    const m = new Map(rows.map((r) => [r.variant_id, r])); for (const u of up) m.set(u.variant_id, u);
    const next = [...m.values()]; setRows(next); onCatalog(next); setSel(new Set());
    toast.success(`${up.length} produit(s) corrigé(s) — saisie manuelle, jamais écrasée par les règles.`);
  };

  return (
    <Card id="catalogue-produits">
      <CardHeader className="cursor-pointer" onClick={() => setOpen((o) => !o)}>
        <CardTitle className="flex flex-wrap items-center gap-2 text-base"><Package className="h-4 w-4" /> Produits — catégorie, modèle et statut
          <span className="text-sm font-normal text-muted-foreground">{rows.length} produits · CA {year} {eur(totalCa)} · sans catégorie <span className={missingCa > 0.5 ? 'text-destructive' : ''}>{eur(missingCa)}</span></span>
          <span className="ml-auto text-xs font-normal text-muted-foreground">{open ? 'Replier' : 'Ouvrir'}</span>
        </CardTitle>
      </CardHeader>
      {open && <CardContent className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Input placeholder="Rechercher SKU, nom, modèle" value={q} onChange={(e) => setQ(e.target.value)} className="w-64" />
          <select className="h-9 rounded-md border bg-background px-2 text-sm" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Filtrer par catégorie">
            <option value="">Toutes les catégories</option><option value={NONE}>Sans catégorie</option>{cats.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <label className="flex items-center gap-1 text-sm"><Checkbox checked={onlyMissing} onCheckedChange={(v) => setOnlyMissing(!!v)} /> À compléter seulement</label>
          {canWrite && <Button size="sm" variant="outline" onClick={() => void load(true)} disabled={loading}>{loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} Réappliquer les règles</Button>}
          <Button size="sm" variant="outline" onClick={() => setRulesOpen(true)}>Règles</Button>
          {canWrite && <Button size="sm" variant="outline" onClick={() => void readErplain()} disabled={!!erp}>{erp ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} {erp ?? 'Lire tous les produits Erplain'}</Button>}
        </div>
        {canWrite && <div className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/40 p-2 text-sm">
          <span className="font-medium">{sel.size} sélectionné(s) :</span>
          <Input placeholder="Catégorie" list="pc-cats" value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value })} className="h-8 w-40" />
          <datalist id="pc-cats">{cats.map((c) => <option key={c} value={c} />)}</datalist>
          <Input placeholder="Modèle (model_code)" value={edit.model_code} onChange={(e) => setEdit({ ...edit, model_code: e.target.value })} className="h-8 w-48" />
          <select className="h-8 rounded-md border bg-background px-2" value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value })} aria-label="Statut">
            <option value="">Statut inchangé</option><option value={NONE}>Aucun statut</option>{STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <Button size="sm" onClick={() => void apply()} disabled={!sel.size}>Appliquer à la sélection</Button>
        </div>}
        <div className="max-h-[520px] overflow-auto rounded-md border">
          <table className="w-full text-xs">
            <thead className="sticky top-0 bg-background"><tr className="text-left">
              {canWrite && <th className="p-1"><Checkbox checked={shown.length > 0 && shown.every((r) => sel.has(r.variant_id))} onCheckedChange={(v) => setSel(v ? new Set(shown.map((r) => r.variant_id)) : new Set())} aria-label="Tout sélectionner" /></th>}
              <th className="p-1">SKU</th><th className="p-1">Nom</th><th className="p-1">Modèle</th><th className="p-1">Couleur</th><th className="p-1">Catégorie</th><th className="p-1">Statut</th><th className="p-1">Origine</th><th className="p-1 text-right">CA {year}</th>
            </tr></thead>
            <tbody>{shown.slice(0, 1000).map((r) => (
              <tr key={r.variant_id} className="border-t">
                {canWrite && <td className="p-1"><Checkbox checked={sel.has(r.variant_id)} onCheckedChange={(v) => { const s = new Set(sel); v ? s.add(r.variant_id) : s.delete(r.variant_id); setSel(s); }} /></td>}
                <td className="p-1 font-mono">{r.sku}</td><td className="max-w-[260px] truncate p-1">{r.label}</td><td className="p-1 font-mono">{r.model_code ?? <span className="text-destructive">—</span>}</td>
                <td className="p-1">{r.color}</td><td className="p-1">{r.category ?? <span className="text-destructive">Sans catégorie</span>}{r.subcategory && r.subcategory !== r.category && <span className="block text-muted-foreground">{r.subcategory}</span>}</td><td className="p-1">{r.status}</td>
                <td className="p-1 text-muted-foreground">{r.source === 'manual' ? 'manuel' : r.source === 'plan' ? 'plan produit' : 'règle'}</td>
                <td className="p-1 text-right tabular-nums">{eur(ca[r.variant_id] ?? 0)}</td>
              </tr>))}</tbody>
          </table>
        </div>
        <PlannedCatalogPanel canWrite={canWrite} refreshKey={refreshKey} />
      </CardContent>}
      <RuleEditorDialog open={rulesOpen} onOpenChange={setRulesOpen} canWrite={canWrite} products={products} stored={rows} planIdx={planIdx} ca={ca} discontinued={discontinued} onSaved={() => void load()} />
    </Card>
  );
}
