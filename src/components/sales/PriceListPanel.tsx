import { useEffect, useState } from 'react';
import * as XLSX from 'xlsx';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { FileSpreadsheet, Loader2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { GRID_TIERS, gridControl, parseGrid, resolveSkus, tierFromFileName, type MatchStatus, type ResolvedItem } from './priceListModel';
import { type CatalogRule } from './productCatalogModel';
import { UnifiedPriceImport } from './UnifiedPriceImport';
import { bounded, readAll } from './priceImportIO';

const YEAR = 2027;
type Pending = { file: string; tier: string; items: ResolvedItem[] };
type Stored = { id: string; tier: string; year: number; file_name: string | null; updated_at: string; items: { sku: string; label: string | null; sheet: string | null; match_status: MatchStatus; suggestion: string | null; discontinued: boolean }[] };

/** Import of the 2027 price grids with a preview of SKUs not found in Erplain before validation. Never touches Product-plan prices. */
export function PriceListPanel({ canWrite, onImported }: { canWrite: boolean; onImported: () => void }) {
  const [pending, setPending] = useState<Pending[]>([]);
  const [stored, setStored] = useState<Stored[]>([]);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);

  const loadStored = async () => {
    const { data: lists, error } = await bounded(supabase.from('price_lists' as any).select('id,tier,year,file_name,updated_at').eq('year', YEAR), 'Lecture des grilles');
    if (error) throw new Error(error.message);
    const items = await readAll<any>((f) => supabase.from('price_list_items' as any).select('price_list_id,sku,label,sheet,variant_id,discontinued,match_status,suggestion').order('id').range(f, f + 999) as any, 'Lecture des lignes tarifaires');
    setStored(((lists as any[]) ?? []).map((l) => ({ ...l, items: items.filter((i) => i.price_list_id === l.id) })));
  };
  useEffect(() => { void loadStored().catch((e) => toast.error(e.message)); }, []);

  const pick = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    try {
      const [cat, stock, rules] = await Promise.all([
        readAll<any>((f) => supabase.from('product_catalog' as any).select('variant_id,sku').order('variant_id').range(f, f + 999) as any, 'Lecture du catalogue'),
        readAll<any>((f) => supabase.from('erplain_stock_levels').select('variant_id,sku').order('id').range(f, f + 999) as any, 'Lecture du stock'),
        bounded(supabase.from('product_category_rules' as any).select('kind,pattern,value,priority,enabled').limit(1000), 'Lecture des règles'),
      ]);
      if (rules.error) throw new Error(rules.error.message);
      const R = (((rules.data as any[]) ?? []) as CatalogRule[]).filter((r) => r.kind === 'replace' && r.enabled !== false);
      const known = [...cat, ...stock].filter((r) => r.variant_id).map((r) => ({ variant_id: String(r.variant_id), sku: r.sku }));
      const next: Pending[] = [];
      for (const f of Array.from(files)) {
        // Only columns A–E and real cells: formatted sheets can declare ~1M empty rows, which froze the import.
        const wb = XLSX.read(await f.arrayBuffer(), { cellFormula: false, cellHTML: false, cellStyles: false, sheetRows: 20000 });
        const sheets: Record<string, unknown[][]> = {};
        for (const n of wb.SheetNames) {
          if (/shipping\s*costs?/i.test(n)) continue;
          const ws = wb.Sheets[n];
          let last = 0;
          for (const k of Object.keys(ws)) { const m = /^[A-E](\d+)$/.exec(k); if (m && ws[k]?.v != null && ws[k].v !== '') last = Math.max(last, Number(m[1])); }
          if (!last) continue;
          sheets[n] = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: true, defval: null, range: `A1:E${last}` });
        }
        next.push({ file: f.name, tier: tierFromFileName(f.name) ?? '', items: resolveSkus(parseGrid(sheets), known, R) });
      }
      setPending(next); setOpen(true);
    } catch (e: any) { toast.error('Lecture impossible : ' + (e?.message ?? e)); }
    finally { setBusy(false); }
  };

  const validate = async () => {
    if (pending.some((p) => !p.tier)) { toast.error('Choisissez la grille de chaque fichier.'); return; }
    if (new Set(pending.map((p) => p.tier)).size !== pending.length) { toast.error('Deux fichiers pour la même grille.'); return; }
    setBusy(true);
    try {
      const bySku = new Map<string, any>();
      for (const p of pending) for (const i of p.items) {
        const k = i.sku.toUpperCase(); const existing = bySku.get(k);
        bySku.set(k, { ...i, prices: { ...(existing?.prices ?? {}), [p.tier]: i.price_ht }, sku_erplain: null, manual_match: false });
      }
      const user = await bounded(supabase.auth.getUser(), 'Vérification du compte');
      if (user.error) throw user.error;
      if (!user.data.user) throw new Error('401 : connexion requise');
      const created = await bounded(supabase.from('price_import_sessions' as any).insert({ user_id: user.data.user.id, file_name: pending.map((p) => p.file).join(' · '), expected_products: bySku.size, tiers: pending.map((p) => p.tier) } as any).select('id').single(), 'Préparation de l’import');
      if (created.error) throw created.error;
      const id = String((created.data as any).id);
      const staged = [...bySku.values()].map((product) => ({ session_id: id, sku: product.sku.toUpperCase(), product }));
      for (let k = 0; k < staged.length; k += 500) {
        const saved = await bounded(supabase.from('price_import_staging' as any).insert(staged.slice(k, k + 500) as any), 'Enregistrement de la préparation');
        if (saved.error) throw saved.error;
      }
      const committed = await bounded(supabase.rpc('price_import_commit' as any, { _session: id }), 'Validation des grilles');
      if (committed.error) throw committed.error;
      toast.success('Grilles importées.'); setPending([]); await loadStored(); onImported();
    } catch (e: any) { toast.error('Import interrompu : ' + (e?.message ?? e)); }
    setBusy(false);
  };

  return (
    <Card id="grilles-tarifaires">
      <CardHeader className="cursor-pointer" onClick={() => setOpen((o) => !o)}>
        <CardTitle className="flex flex-wrap items-center gap-2 text-base"><FileSpreadsheet className="h-4 w-4" /> Grilles tarifaires {YEAR}
          <span className="text-sm font-normal text-muted-foreground">{stored.length ? stored.map((s) => `${s.tier} ${s.items.length} lignes`).join(' · ') : 'aucune grille importée'}</span>
          <span className="ml-auto text-xs font-normal text-muted-foreground">{open ? 'Replier' : 'Ouvrir'}</span>
        </CardTitle>
      </CardHeader>
      {open && <CardContent className="space-y-3 text-sm">
        <UnifiedPriceImport canWrite={canWrite} onImported={() => { void loadStored().catch((e) => toast.error(e.message)); onImported(); }} />
        {stored.length > 0 && <><p className="font-medium">Grilles importées</p><ControlTable rows={stored.map((s) => ({ key: s.id, tier: s.tier, file: s.file_name, items: s.items, at: s.updated_at }))} /></>}
        <details className="border-t pt-3"><summary className="cursor-pointer font-medium text-muted-foreground">Ancien import — trois fichiers séparés</summary>
        <p className="my-2 text-xs text-muted-foreground">Fichiers DISTRIB_1, DISTRIB_2, SHOP : colonne B = SKU, D = prix HT de la grille, E = PPC TTC. L'onglet « Shipping Costs » est ignoré ; les produits de l'onglet « Discontinued » passent en « arrêté » dans le catalogue, sauf correction manuelle. Les prix du Plan produit ne changent pas.</p>
        {canWrite && <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 hover:bg-muted">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} Choisir les fichiers Excel
          <input type="file" accept=".xlsx,.xls" multiple className="hidden" onChange={(e) => { void pick(e.target.files); e.target.value = ''; }} aria-label="Fichiers des grilles tarifaires" />
        </label>}
        {pending.length > 0 && <div className="space-y-2 rounded-md border bg-muted/30 p-2">
          <p className="font-medium">Aperçu avant validation (contrôle par grille)</p>
          <div className="flex flex-wrap gap-2">{pending.map((p, i) => <label key={p.file} className="text-xs"><span className="font-mono">{p.file}</span> →{' '}
            <select className="h-7 rounded border bg-background px-1" value={p.tier} onChange={(e) => setPending(pending.map((q, j) => (j === i ? { ...q, tier: e.target.value } : q)))} aria-label={`Grille de ${p.file}`}>
              <option value="">Choisir…</option>{GRID_TIERS.map((t) => <option key={t}>{t}</option>)}</select></label>)}</div>
          <ControlTable rows={pending.map((p) => ({ key: p.file, tier: p.tier || '?', file: p.file, items: p.items }))} />
          <p className="text-xs text-muted-foreground">Les SKU « non créés dans Erplain » sont importés sans variante et se rattachent automatiquement dès qu'ils apparaissent dans Erplain. Le seuil rouge de 1 % ne porte que sur les anomalies.</p>
          <div className="flex gap-2"><Button size="sm" onClick={() => void validate()} disabled={busy}>Valider l'import</Button><Button size="sm" variant="outline" onClick={() => setPending([])}>Annuler</Button></div>
        </div>}
        </details>
      </CardContent>}
    </Card>
  );
}

type CItem = { sku: string; label: string | null; sheet: string | null; match_status: MatchStatus; suggestion: string | null; discontinued: boolean };
const pct = (n: number, t: number) => `${n} (${t ? ((n / t) * 100).toFixed(1).replace('.', ',') : '0'} %)`;

/** Per-grid control: read, exact, normalized, new (to create in Erplain), anomalies (typo + suggestion), Discontinued. */
function ControlTable({ rows }: { rows: { key: string; tier: string; file: string | null; items: CItem[]; at?: string }[] }) {
  const toCreate = new Map<string, CItem>();
  for (const r of rows) for (const i of r.items) if (i.match_status === 'non créé dans Erplain' && !toCreate.has(i.sku.toUpperCase())) toCreate.set(i.sku.toUpperCase(), i);
  const anomalies = new Map<string, CItem>();
  for (const r of rows) for (const i of r.items) if (i.match_status === 'anomalie') anomalies.set(i.sku.toUpperCase(), i);
  const list = [...toCreate.values()].sort((a, b) => a.sku.localeCompare(b.sku));
  const tsv = () => ['SKU\tNom\tOnglet', ...list.map((i) => `${i.sku}\t${i.label ?? ''}\t${i.sheet ?? ''}`)].join('\n');
  const download = () => {
    const ws = XLSX.utils.aoa_to_sheet([['SKU', 'Nom', 'Onglet', 'Grilles'], ...list.map((i) => [i.sku, i.label ?? '', i.sheet ?? '', rows.filter((r) => r.items.some((x) => x.sku.toUpperCase() === i.sku.toUpperCase())).map((r) => r.tier).join(', ')])]);
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'SKU à créer'); XLSX.writeFile(wb, 'SKU_a_creer_dans_Erplain.xlsx');
  };
  return (
    <div className="space-y-2">
      <table className="w-full text-xs"><thead><tr className="text-left"><th>Grille</th><th>Fichier</th><th>Lignes lues</th><th>Trouvées directement</th><th>Après normalisation</th><th>Nouveautés non créées</th><th>Anomalies</th><th>Discontinued</th>{rows.some((r) => r.at) && <th>Importée le</th>}</tr></thead>
        <tbody>{rows.map((r) => { const c = gridControl(r.items); return (
          <tr key={r.key} className="border-t"><td className="font-medium">{r.tier}</td><td className="font-mono">{r.file}</td><td>{c.read}</td><td>{c.exact}</td><td>{c.normalized}</td><td>{pct(c.toCreate, c.read)}</td>
            <td className={c.alert ? 'font-semibold text-destructive' : 'text-primary'}>{pct(c.anomalies, c.read)}</td><td>{c.discontinued}</td>{r.at && <td>{new Date(r.at).toLocaleString('fr-FR')}</td>}</tr>); })}</tbody></table>
      {anomalies.size > 0 && <details className="rounded border bg-background p-2" open><summary className="cursor-pointer text-xs font-medium text-destructive">Anomalies — faute de frappe probable ({anomalies.size})</summary>
        <ul className="mt-1 max-h-48 overflow-auto text-xs">{[...anomalies.values()].map((x) => <li key={x.sku}><span className="font-mono">{x.sku}</span> → suggestion Erplain <span className="font-mono font-medium">{x.suggestion}</span> <span className="text-muted-foreground">· {x.sheet}</span></li>)}</ul></details>}
      {list.length > 0 && <details className="rounded border bg-background p-2"><summary className="cursor-pointer text-xs font-medium">Nouveautés à créer dans Erplain ({list.length})</summary>
        <div className="my-1 flex gap-2"><Button size="sm" variant="outline" onClick={download}>Exporter Excel</Button>
          <Button size="sm" variant="outline" onClick={() => void navigator.clipboard.writeText(tsv()).then(() => toast.success('Liste copiée pour Excel.'))}>Copier pour Excel</Button></div>
        <ul className="max-h-48 overflow-auto text-xs">{list.map((x) => <li key={x.sku}><span className="font-mono">{x.sku}</span> <span className="text-muted-foreground">· {x.sheet} · {x.label}</span></li>)}</ul></details>}
    </div>
  );
}
