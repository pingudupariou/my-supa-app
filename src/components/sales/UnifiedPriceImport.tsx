import { useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Loader2, Upload, Download } from 'lucide-react';
import { bounded, readAll, realSheetRows } from './priceImportIO';
import { parseUnified, resolveUnified, ruleProposal, unifiedControls, type UnifiedProduct, type CategoryMapping } from './unifiedPriceModel';
import type { CatalogRule } from './productCatalogModel';
import asset from '@/assets/novaride-grids-2027.asset.json';

type Preview = { file: string; products: UnifiedProduct[]; rules: CatalogRule[]; mappings: CategoryMapping[]; proposed: ReturnType<typeof ruleProposal>; catalog: { variant_id: string; sku: string | null }[]; baseline: number };
const money = (n: number) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(n);
export function UnifiedPriceImport({ canWrite, onImported }: { canWrite: boolean; onImported: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState<any>(null);
  const [includeRules, setIncludeRules] = useState(true);
  const [includeMappings, setIncludeMappings] = useState(true);
  const [session, setSession] = useState<string | null>(null);
  const prepare = async (file: string, source: () => Promise<ArrayBuffer>) => {
    setProgress('Lecture du fichier'); setError(''); setPreview(null); setResult(null); setSession(null);
    try {
      const wb = XLSX.read(await bounded(source(), 'Lecture du fichier'), { cellFormula: false, cellHTML: false, cellStyles: false, sheetRows: 20000 });
      const parsed = parseUnified(Object.fromEntries(wb.SheetNames.map((n) => [n, realSheetRows(wb.Sheets[n])])));
      setProgress('Lecture du catalogue (0 produits)');
      const [catalog, rules, manual, baseline] = await Promise.all([
        readAll<any>((f) => supabase.from('product_catalog' as any).select('variant_id,sku').order('variant_id').range(f, f + 999) as any, 'Lecture du catalogue', (n) => setProgress(`Lecture du catalogue (${n} produits)`)),
        readAll<any>((f) => supabase.from('product_category_rules' as any).select('kind,pattern,value,priority,enabled').order('id').range(f, f + 999) as any, 'Lecture des règles'),
        readAll<any>((f) => supabase.from('price_list_items' as any).select('sku,variant_id,match_status,manual_match').eq('manual_match', true).order('id').range(f, f + 999) as any, 'Lecture des rattachements manuels'),
        bounded(supabase.rpc('price_import_baseline' as any), 'Lecture du CA produits'),
      ]);
      if (baseline.error) throw new Error(baseline.error.message);
      setProgress('Rattachement');
      const merged = [...rules.filter((r) => !parsed.rules.some((p) => p.kind === r.kind && p.pattern.toUpperCase() === r.pattern.toUpperCase())), ...parsed.rules];
      const products = resolveUnified(parsed.products, catalog, merged.filter((r) => r.kind === 'replace' && r.enabled !== false), manual);
      setPreview({ file, products, rules: parsed.rules, mappings: parsed.mappings, proposed: ruleProposal(rules, parsed.rules), catalog, baseline: Number(baseline.data) });
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setProgress(''); }
  };
  const supplied = () => prepare('NOVARIDE_Import_grilles_2027.xlsx', async () => {
    const response = await fetch(asset.url); if (!response.ok) throw new Error(`Lecture du fichier : HTTP ${response.status}`); return response.arrayBuffer();
  });
  const changeMatch = (sku: string, id: string | null) => {
    if (!preview) return;
    setPreview({ ...preview, products: preview.products.map((p) => p.sku !== sku ? p : { ...p, variant_id: id, match_status: id ? 'exact' : 'non créé dans Erplain', manual_match: true, suggestion: null, matched_by: 'manuel' }) });
    setSession(null);
  };
  const commit = async () => {
    if (!preview || !canWrite) return;
    setError(''); setProgress(`Enregistrement (0 / ${preview.products.length * 3} lignes)`);
    try {
      let id = session;
      if (!id) {
        const auth = await bounded(supabase.auth.getUser(), 'Vérification du compte');
        if (auth.error) throw new Error(auth.error.message);
        if (!auth.data.user) throw new Error('401 : connexion requise');
        const created = await bounded(supabase.from('price_import_sessions' as any).insert({ user_id: auth.data.user.id, file_name: preview.file, expected_products: preview.products.length, rules: includeRules ? preview.rules : [], mappings: includeMappings ? preview.mappings : [] } as any).select('id').single(), 'Préparation de l’import');
        if (created.error) throw new Error(created.error.message);
        id = String((created.data as any).id); setSession(id);
        for (let k = 0; k < preview.products.length; k += 500) {
          const rows = preview.products.slice(k, k + 500).map((p) => ({ session_id: id, sku: p.sku.toUpperCase(), product: p }));
          const saved = await bounded(supabase.from('price_import_staging' as any).upsert(rows as any), 'Enregistrement de la préparation');
          if (saved.error) { setSession(null); throw new Error(saved.error.message); }
          setProgress(`Enregistrement (${Math.min(k + 500, preview.products.length) * 3} / ${preview.products.length * 3} lignes préparées)`);
        }
      }
      setProgress('Validation des trois grilles — bascule unique');
      const committed = await bounded(supabase.rpc('price_import_commit' as any, { _session: id }), 'Validation de l’import');
      if (committed.error) throw new Error(committed.error.message);
      setResult(committed.data); setPreview(null); setSession(null); onImported();
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setProgress(''); }
  };
  const exportNew = () => {
    if (!preview) return;
    const rows = preview.products.filter((p) => p.match_status === 'non créé dans Erplain');
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['SKU', 'Désignation', 'Famille', 'Distri 1 HT', 'Distri 2 HT', 'Shop HT', 'PPC TTC', 'EAN'], ...rows.map((p) => [p.sku, p.label, p.family, p.prices.DISTRI_1, p.prices.DISTRI_2, p.prices.SHOP, p.ppc_ttc, p.ean])]), 'Nouveautés Erplain');
    XLSX.writeFile(wb, 'NOVARIDE_Nouveautes_Erplain_2027.xlsx');
  };
  const controls = preview ? unifiedControls(preview.products) : [];
  return <section className="space-y-3 border-b pb-4">
    <h3 className="font-semibold">Import principal — fichier unique 2027</h3>
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="outline" size="sm" onClick={() => input.current?.click()} disabled={!!progress || !canWrite}><Upload className="mr-2 h-4 w-4" />Choisir le fichier unique</Button>
      <Button variant="outline" size="sm" onClick={() => void supplied()} disabled={!!progress}>Aperçu du fichier fourni (314 produits)</Button>
      <input ref={input} type="file" accept=".xlsx,.xls" className="hidden" aria-label="Fichier unique des grilles 2027" onChange={(e) => { const f = e.target.files?.[0]; if (f) void prepare(f.name, () => f.arrayBuffer()); e.target.value = ''; }} />
      {progress && <p role="status" className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" />{progress}</p>}
    </div>
    {error && <p role="alert" className="text-destructive">{error}</p>}
    {result && <div className="space-y-1 text-sm"><p className="font-semibold text-primary">Import terminé — {result.items} lignes · {result.planned} produits prévus</p><p>{result.grids?.map((g: any) => `${g.tier} : ${g.count}`).join(' · ')}</p><p>CA produits 2026 : avant {money(result.ca_before)} · après {money(result.ca_after)} · inchangé {result.ca_before === result.ca_after ? '✓' : ''}</p></div>}
    {preview && <div className="space-y-3">
      <h4 className="font-semibold">Aperçu avant validation — {preview.file}</h4>
      <div className="overflow-x-auto"><table className="w-full text-xs"><thead><tr className="text-left"><th>Grille</th><th>Lignes</th><th>SKU Erplain</th><th>Exactes</th><th>Normalisées</th><th>Anomalies</th><th>Nouveautés</th><th>Arrêtés</th><th>Prix HT absents</th><th>PPC absents</th></tr></thead><tbody>{controls.map((c) => <tr key={c.tier} className="border-t"><td className="py-2 font-medium">{c.tier}</td><td>{c.read}</td><td>{c.erplain}</td><td>{c.exact}</td><td>{c.normalized}</td><td className={c.anomalies / Math.max(c.read, 1) >= .01 ? 'font-bold text-destructive' : ''}>{c.anomalies}</td><td>{c.new}</td><td>{c.discontinued}</td><td>{c.missing_price}</td><td>{c.missing_ppc}</td></tr>)}</tbody></table></div>
      <p className="text-xs text-muted-foreground">CA produits 2026 avant import : {money(preview.baseline)} · aucune vente ni aucun prix du Plan produit modifié.</p>
      <details className="rounded-md border p-2"><summary className="cursor-pointer font-medium">Règles proposées — {preview.proposed.filter((p) => p.action === 'ajout').length} ajouts · {preview.proposed.filter((p) => p.action === 'modification').length} modifications</summary>
        <label className="my-2 flex items-center gap-2"><Checkbox checked={includeRules} disabled={!!progress || !!session} onCheckedChange={(v) => setIncludeRules(v === true)} />Appliquer les règles proposées</label>
        <div className="max-h-56 overflow-auto text-xs">{preview.proposed.map((p) => <p key={`${p.rule.kind}-${p.rule.pattern}`} className="py-1">{p.action} · {p.rule.kind} · {p.rule.pattern} : {p.before?.value ?? '—'} → {p.rule.value} · priorité {p.before?.priority ?? '—'} → {p.rule.priority}</p>)}</div>
      </details>
      <details className="rounded-md border p-2"><summary className="cursor-pointer font-medium">Correspondances catégories — {preview.mappings.length}</summary>
        <label className="my-2 flex items-center gap-2"><Checkbox checked={includeMappings} disabled={!!progress || !!session} onCheckedChange={(v) => setIncludeMappings(v === true)} />Appliquer au catalogue non corrigé manuellement</label>
        {preview.mappings.map((m) => <p key={m.original_name} className="text-xs">{m.original_name} → {m.official_category} · sous-catégorie conservée : {m.original_name}</p>)}
      </details>
      <details open className="rounded-md border p-2"><summary className="cursor-pointer font-medium">Anomalies — {controls[0]?.anomalies ?? 0}</summary>
        <div className="max-h-80 space-y-2 overflow-auto">{preview.products.filter((p) => p.match_status === 'anomalie').map((p) => {
          const target = (p.sku_erplain || p.suggestion || p.sku).replace(/ \(\d+ variantes\)$/, '');
          const candidates = preview.catalog.filter((c) => c.sku?.toUpperCase() === target.toUpperCase());
          return <div key={p.sku} className="flex flex-wrap items-center gap-2 border-t py-2 text-xs"><span className="font-mono">{p.sku}</span><span>→ {p.suggestion}</span>
            {candidates.map((c) => <Button key={c.variant_id} size="sm" variant="outline" disabled={!!progress} onClick={() => changeMatch(p.sku, c.variant_id)}>Valider la suggestion {c.variant_id}</Button>)}
            <Button size="sm" variant="outline" disabled={!!progress} onClick={() => changeMatch(p.sku, null)}>Marquer comme nouveauté</Button>
          </div>;
        })}</div>
      </details>
      <details className="rounded-md border p-2"><summary className="cursor-pointer font-medium">Nouveautés à créer dans Erplain — {controls[0]?.new ?? 0}</summary>
        <Button size="sm" variant="outline" className="my-2" onClick={exportNew}><Download className="mr-2 h-4 w-4" />Exporter Excel</Button>
        <div className="max-h-56 overflow-auto text-xs">{preview.products.filter((p) => p.match_status === 'non créé dans Erplain').map((p) => <p key={p.sku} className="py-1">{p.sku} · {p.label} · {p.family}</p>)}</div>
      </details>
      <div className="flex gap-2"><Button size="sm" disabled={!canWrite || !!progress} onClick={() => void commit()}>{session ? 'Vérifier / reprendre la validation' : 'Valider l’import des trois grilles'}</Button><Button size="sm" variant="outline" disabled={!!progress} onClick={() => { setPreview(null); setSession(null); }}>Annuler</Button></div>
    </div>}
  </section>;
}