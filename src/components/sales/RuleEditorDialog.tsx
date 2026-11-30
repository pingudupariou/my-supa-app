import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { isRegex, previewRules, RULE_KINDS, STATUSES, type CatalogRow, type CatalogRule, type RuleKind } from './productCatalogModel';

type Rule = CatalogRule & { id?: string; _new?: boolean };
const eur = (v: number) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(v);
const same = (a: Rule, b: Rule) => a.kind === b.kind && a.pattern === b.pattern && (a.value ?? null) === (b.value ?? null) && a.priority === b.priority && (a.enabled !== false) === (b.enabled !== false);

/** Editor for product_category_rules with a before-save preview; saving re-applies rules (manual rows untouched). */
export function RuleEditorDialog({ open, onOpenChange, canWrite, products, stored, planIdx, ca, discontinued, onSaved }: {
  open: boolean; onOpenChange: (o: boolean) => void; canWrite: boolean;
  products: { variant_id: string; sku: string | null; label: string | null }[]; stored: CatalogRow[]; planIdx: Record<string, string>; ca: Record<string, number>; discontinued?: Set<string>; onSaved: () => void;
}) {
  const [orig, setOrig] = useState<Rule[]>([]);
  const [draft, setDraft] = useState<Rule[]>([]);
  const [kind, setKind] = useState<RuleKind>('category');
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!open) return;
    supabase.from('product_category_rules' as any).select('id,kind,pattern,value,priority,enabled').limit(1000).then(({ data, error }) => {
      if (error) { toast.error('Lecture des règles impossible.'); return; }
      setOrig((data as any[]) ?? []); setDraft((data as any[]) ?? []);
    });
  }, [open]);
  const live = draft.filter((r) => r.pattern.trim());
  const preview = useMemo(() => previewRules(products, stored, live, planIdx, ca, discontinued), [products, stored, live, planIdx, ca, discontinued]);
  const deleted = orig.filter((o) => !draft.some((d) => d.id === o.id));
  const changed = draft.filter((d) => d.pattern.trim() && (d._new || !same(d, orig.find((o) => o.id === d.id)!)));
  const dirty = deleted.length + changed.length > 0;
  const shown = draft.map((r, i) => ({ r, i })).filter(({ r }) => r.kind === kind).sort((a, b) => a.r.priority - b.r.priority);
  const set = (i: number, patch: Partial<Rule>) => setDraft(draft.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  const save = async () => {
    setSaving(true);
    const tbl = () => supabase.from('product_category_rules' as any);
    const pick = (r: Rule) => ({ kind: r.kind, pattern: r.pattern.trim(), value: r.value?.toString().trim() || null, priority: Number(r.priority) || 0, enabled: r.enabled !== false });
    let err: string | null = null;
    if (deleted.length) { const { error } = await tbl().delete().in('id', deleted.map((d) => d.id!)); if (error) err = error.message; }
    const ins = changed.filter((c) => c._new).map(pick);
    if (!err && ins.length) { const { error } = await tbl().insert(ins as any); if (error) err = error.message; }
    for (const u of changed.filter((c) => !c._new)) { if (err) break; const { error } = await tbl().update(pick(u) as any).eq('id', u.id!); if (error) err = error.message; }
    setSaving(false);
    if (err) { toast.error('Enregistrement impossible : ' + err); return; }
    toast.success(`Règles enregistrées · ${preview.changes.length} produit(s) mis à jour (corrections manuelles conservées).`);
    onOpenChange(false); onSaved();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl max-h-[90vh] overflow-auto">
        <DialogHeader><DialogTitle>Règles du catalogue produits</DialogTitle></DialogHeader>
        <p className="rounded-md bg-muted p-2 text-xs">Le motif est cherché au début de la référence, sans tenir compte des majuscules ; la règle de priorité la plus basse gagne. Un motif qui commence par <code>^</code> est une <b>expression régulière</b>. Couleur : motif cherché en fin de référence. Remplacement : texte remplacé partout dans la référence.</p>
        <div className="flex flex-wrap gap-1">{RULE_KINDS.map((k) => <Button key={k.kind} size="sm" variant={kind === k.kind ? 'default' : 'outline'} onClick={() => setKind(k.kind)}>{k.label} ({draft.filter((r) => r.kind === k.kind).length})</Button>)}</div>
        <table className="w-full text-xs">
          <thead><tr className="text-left"><th className="p-1">Motif</th><th className="p-1">Valeur</th><th className="p-1 w-20">Priorité</th><th className="p-1">Active</th><th /></tr></thead>
          <tbody>{shown.map(({ r, i }) => (
            <tr key={r.id ?? `n${i}`} className="border-t">
              <td className="p-1"><Input className="h-7 font-mono" value={r.pattern} disabled={!canWrite} onChange={(e) => set(i, { pattern: e.target.value })} aria-label="Motif" />{isRegex(r.pattern) && <span className="text-[10px] font-semibold text-amber-600">expression régulière</span>}</td>
              <td className="p-1">{kind === 'status'
                ? <select className="h-7 rounded-md border bg-background px-2" value={r.value ?? ''} disabled={!canWrite} onChange={(e) => set(i, { value: e.target.value })} aria-label="Valeur">{STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
                : <Input className="h-7" value={r.value ?? ''} disabled={!canWrite} onChange={(e) => set(i, { value: e.target.value })} aria-label="Valeur" />}</td>
              <td className="p-1"><Input className="h-7" type="number" value={r.priority} disabled={!canWrite} onChange={(e) => set(i, { priority: Number(e.target.value) })} aria-label="Priorité" /></td>
              <td className="p-1"><Switch checked={r.enabled !== false} disabled={!canWrite} onCheckedChange={(v) => set(i, { enabled: v })} aria-label="Active" /></td>
              <td className="p-1">{canWrite && <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setDraft(draft.filter((_, j) => j !== i))} aria-label="Supprimer la règle"><Trash2 className="h-3.5 w-3.5" /></Button>}</td>
            </tr>))}</tbody>
        </table>
        {canWrite && <Button size="sm" variant="outline" onClick={() => setDraft([...draft, { kind, pattern: '', value: kind === 'status' ? 'arrêté' : '', priority: 100, enabled: true, _new: true }])}><Plus className="h-4 w-4 mr-1" />Ajouter une règle</Button>}
        {dirty && <div className="rounded-md border p-2 text-xs">
          <p className="font-medium">Aperçu avant enregistrement : {preview.changes.length} produit(s) touché(s) · CA {new Date().getFullYear()} {eur(preview.ca)}</p>
          <div className="mt-1 max-h-56 overflow-auto"><table className="w-full"><thead><tr className="text-left"><th>SKU</th><th>Catégorie</th><th>Modèle</th><th>Statut</th><th className="text-right">CA</th></tr></thead>
            <tbody>{preview.changes.slice(0, 300).map(({ before: b, after: a, ca: v }) => <tr key={a.variant_id} className="border-t">
              <td className="font-mono">{a.sku}</td>
              {(['category', 'model_code', 'status'] as const).map((k) => <td key={k}>{(b?.[k] ?? null) !== (a[k] ?? null) ? <><span className="text-muted-foreground line-through">{b?.[k] ?? '—'}</span> → <b>{a[k] ?? '—'}</b></> : (a[k] ?? '—')}</td>)}
              <td className="text-right tabular-nums">{eur(v)}</td></tr>)}</tbody></table></div>
        </div>}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Fermer</Button>
          {canWrite && <Button onClick={() => void save()} disabled={!dirty || saving}>{saving && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}Valider et réappliquer</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
