import { useEffect, useState } from 'react';
import * as XLSX from 'xlsx';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { FileSpreadsheet, Loader2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { GRID_TIERS, parseGrid, resolveSkus, tierFromFileName, type GridItem } from './priceListModel';
import { normalizeSku, type CatalogRule } from './productCatalogModel';

const YEAR = 2027;
type Pending = { file: string; tier: string; items: (GridItem & { variant_id: string | null })[] };
type Stored = { id: string; tier: string; year: number; file_name: string | null; updated_at: string; n: number; unresolved: number; disc: number };

async function readAll<T>(q: (from: number) => PromiseLike<{ data: T[] | null; error: any }>) {
  const out: T[] = [];
  for (let p = 0; ; p++) { const { data, error } = await q(p * 1000); if (error) throw error; out.push(...(data ?? [])); if ((data ?? []).length < 1000) return out; }
}

/** Import of the 2027 price grids with a preview of SKUs not found in Erplain before validation. Never touches Product-plan prices. */
export function PriceListPanel({ canWrite, onImported }: { canWrite: boolean; onImported: () => void }) {
  const [pending, setPending] = useState<Pending[]>([]);
  const [stored, setStored] = useState<Stored[]>([]);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);

  const loadStored = async () => {
    const { data: lists } = await supabase.from('price_lists' as any).select('id,tier,year,file_name,updated_at').eq('year', YEAR);
    const items = await readAll<any>((f) => supabase.from('price_list_items' as any).select('price_list_id,variant_id,discontinued').range(f, f + 999) as any).catch(() => []);
    setStored(((lists as any[]) ?? []).map((l) => { const its = items.filter((i) => i.price_list_id === l.id); return { ...l, n: its.length, unresolved: its.filter((i) => !i.variant_id).length, disc: its.filter((i) => i.discontinued).length }; }));
  };
  useEffect(() => { void loadStored(); }, []);

  const pick = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    try {
      const [cat, stock, rules] = await Promise.all([
        readAll<any>((f) => supabase.from('product_catalog' as any).select('variant_id,sku').range(f, f + 999) as any),
        readAll<any>((f) => supabase.from('erplain_stock_levels').select('variant_id,sku').range(f, f + 999) as any),
        supabase.from('product_category_rules' as any).select('kind,pattern,value,priority,enabled').limit(1000),
      ]);
      const R = ((rules.data as any[]) ?? []) as CatalogRule[];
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
        next.push({ file: f.name, tier: tierFromFileName(f.name) ?? '', items: resolveSkus(parseGrid(sheets), known, (s) => normalizeSku(s, R)) });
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
      for (const p of pending) {
        const { data: list, error } = await supabase.from('price_lists' as any).upsert({ tier: p.tier, year: YEAR, file_name: p.file } as any, { onConflict: 'tier,year' }).select('id').single();
        if (error) throw error;
        const id = (list as any).id;
        const del = await supabase.from('price_list_items' as any).delete().eq('price_list_id', id); if (del.error) throw del.error;
        const rows = p.items.map((i) => ({ price_list_id: id, sku: i.sku, variant_id: i.variant_id, sheet: i.sheet, label: i.label, price_ht: i.price_ht, ppc_ttc: i.ppc_ttc, discontinued: i.discontinued }));
        for (let k = 0; k < rows.length; k += 500) { const r = await supabase.from('price_list_items' as any).insert(rows.slice(k, k + 500) as any); if (r.error) throw r.error; }
      }
      // Discontinued → arrêté on existing non-manual catalog rows (catalog refresh applies it to the rest).
      const disc = [...new Set(pending.flatMap((p) => p.items.filter((i) => i.discontinued && i.variant_id).map((i) => i.variant_id!)))];
      for (let k = 0; k < disc.length; k += 300) {
        const r = await supabase.from('product_catalog' as any).update({ status: 'arrêté' } as any).in('variant_id', disc.slice(k, k + 300)).neq('source', 'manual');
        if (r.error) throw r.error;
      }
      toast.success('Grilles importées.'); setPending([]); await loadStored(); onImported();
    } catch (e: any) { toast.error('Import interrompu : ' + (e?.message ?? e)); }
    setBusy(false);
  };

  const fmt = (n: number, t: number) => `${n} / ${t} (${t ? ((n / t) * 100).toFixed(1).replace('.', ',') : '0'} %)`;
  return (
    <Card id="grilles-tarifaires">
      <CardHeader className="cursor-pointer" onClick={() => setOpen((o) => !o)}>
        <CardTitle className="flex flex-wrap items-center gap-2 text-base"><FileSpreadsheet className="h-4 w-4" /> Grilles tarifaires {YEAR}
          <span className="text-sm font-normal text-muted-foreground">{stored.length ? stored.map((s) => `${s.tier} ${s.n} lignes`).join(' · ') : 'aucune grille importée'}</span>
          <span className="ml-auto text-xs font-normal text-muted-foreground">{open ? 'Replier' : 'Ouvrir'}</span>
        </CardTitle>
      </CardHeader>
      {open && <CardContent className="space-y-3 text-sm">
        <p className="text-xs text-muted-foreground">Fichiers DISTRIB_1, DISTRIB_2, SHOP : colonne B = SKU, D = prix HT de la grille, E = PPC TTC. L'onglet « Shipping Costs » est ignoré ; les produits de l'onglet « Discontinued » passent en « arrêté » dans le catalogue, sauf correction manuelle. Les prix du Plan produit ne changent pas.</p>
        {stored.length > 0 && <table className="w-full text-xs"><thead><tr className="text-left"><th>Grille</th><th>Fichier</th><th>Lignes importées</th><th>SKU non trouvés</th><th>Discontinued</th><th>Importée le</th></tr></thead>
          <tbody>{stored.map((s) => <tr key={s.id} className="border-t"><td className="font-medium">{s.tier}</td><td>{s.file_name}</td><td>{s.n}</td><td className={s.unresolved / Math.max(s.n, 1) >= 0.01 ? 'text-destructive' : ''}>{fmt(s.unresolved, s.n)}</td><td>{s.disc}</td><td>{new Date(s.updated_at).toLocaleString('fr-FR')}</td></tr>)}</tbody></table>}
        {canWrite && <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 hover:bg-muted">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} Choisir les fichiers Excel
          <input type="file" accept=".xlsx,.xls" multiple className="hidden" onChange={(e) => { void pick(e.target.files); e.target.value = ''; }} aria-label="Fichiers des grilles tarifaires" />
        </label>}
        {pending.length > 0 && <div className="space-y-2 rounded-md border bg-muted/30 p-2">
          <p className="font-medium">Aperçu avant validation</p>
          {pending.map((p, i) => { const un = p.items.filter((x) => !x.variant_id); return (
            <details key={p.file} className="rounded border bg-background p-2" open={un.length > 0}>
              <summary className="cursor-pointer"><span className="font-mono">{p.file}</span> →{' '}
                <select className="h-7 rounded border bg-background px-1" value={p.tier} onClick={(e) => e.stopPropagation()} onChange={(e) => setPending(pending.map((q, j) => (j === i ? { ...q, tier: e.target.value } : q)))} aria-label={`Grille de ${p.file}`}>
                  <option value="">Choisir…</option>{GRID_TIERS.map((t) => <option key={t}>{t}</option>)}</select>
                {' '}· {p.items.length} lignes · {p.items.filter((x) => x.discontinued).length} discontinued · non trouvés dans Erplain : <b className={un.length / Math.max(p.items.length, 1) >= 0.01 ? 'text-destructive' : 'text-primary'}>{fmt(un.length, p.items.length)}</b></summary>
              {un.length > 0 && <ul className="mt-1 max-h-48 overflow-auto text-xs">{un.map((x) => <li key={x.sku} className="font-mono">{x.sku} <span className="font-sans text-muted-foreground">· {x.sheet} · {x.label}</span></li>)}</ul>}
            </details>); })}
          <div className="flex gap-2"><Button size="sm" onClick={() => void validate()} disabled={busy}>Valider l'import</Button><Button size="sm" variant="outline" onClick={() => setPending([])}>Annuler</Button></div>
        </div>}
      </CardContent>}
    </Card>
  );
}
