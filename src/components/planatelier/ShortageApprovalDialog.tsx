import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AlertTriangle } from 'lucide-react';

export function ShortageApprovalDialog({ products, real, busy, onCancel, onApprove }: {
  products: any[];
  real: boolean;
  busy: boolean;
  onCancel: () => void;
  onApprove: (products: any[]) => void;
}) {
  const [approved, setApproved] = useState<string[]>([]);
  const [acknowledged, setAcknowledged] = useState(false);
  const shortageProducts = products.filter((p) => p.status === 'shortage');
  const approvedCount = shortageProducts.filter((p) => approved.includes(p.key)).length;
  const selected = products.filter((p) => p.status === 'ready' || approved.includes(p.key));
  const hasShortage = approvedCount > 0;
  return <Dialog open onOpenChange={(open) => { if (!open && !busy) onCancel(); }}>
    <DialogContent className="max-w-3xl max-h-[90dvh] overflow-y-auto w-[calc(100%-2rem)]" data-readonly-allow="true">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2"><AlertTriangle className="h-5 w-5 shrink-0 text-destructive" />Validation des ordres de fabrication</DialogTitle>
        <DialogDescription>{real ? 'Envoi réel dans Erplain après actualisation et contrôle.' : 'Simulation uniquement : aucun OF ne sera créé dans Erplain.'}</DialogDescription>
      </DialogHeader>
      <div className="space-y-4">
        {shortageProducts.length > 1 && <div className="rounded-md border bg-muted/30 p-3">
          <label className="flex items-center gap-2 text-sm font-medium">
            <Checkbox
              aria-label="Sélectionner tous les OF en manque de pièces"
              checked={approvedCount === shortageProducts.length ? true : approvedCount > 0 ? 'indeterminate' : false}
              disabled={busy}
              onCheckedChange={(checked) => {
                setApproved(checked === true ? shortageProducts.map((p) => p.key) : []);
                setAcknowledged(false);
              }}
            />
            Sélectionner tous les OF en manque de pièces
            <span className="ml-auto text-xs font-normal text-muted-foreground">{approvedCount} / {shortageProducts.length}</span>
          </label>
        </div>}
        {products.map((p) => <section key={p.key} className="border-b pb-4 space-y-2">
          <div className="flex flex-wrap items-start gap-3 justify-between">
            <div className="min-w-0"><p className="font-semibold break-words">{p.sku ?? p.variant_label}</p><p className="text-sm text-muted-foreground">{p.location_label ?? 'Emplacement non renseigné'} · {p.to_build} à fabriquer</p></div>
            <Badge variant={p.status === 'shortage' ? 'destructive' : 'secondary'}>{p.status === 'shortage' ? 'Stock composants insuffisant' : 'Composants disponibles'}</Badge>
          </div>
          {p.status === 'shortage' && <>
            <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-muted-foreground text-left"><th className="py-2">Composant</th><th className="p-2 text-right whitespace-nowrap">Requis</th><th className="p-2 text-right whitespace-nowrap">Disponible restant</th><th className="p-2 text-right">Manquant</th></tr></thead>
              <tbody>{(p.components ?? []).filter((c: any) => c.missing > 0).map((c: any) => <tr key={c.component_id} className="border-t"><td className="py-2"><p className="font-medium">{c.sku ?? c.component_id}</p><p className="text-xs text-muted-foreground">{c.label}</p></td><td className="p-2 text-right tabular-nums">{c.required ?? '—'}</td><td className="p-2 text-right tabular-nums">{c.pool_before ?? '—'}</td><td className="p-2 text-right tabular-nums text-destructive">{c.missing}</td></tr>)}</tbody>
            </table></div>
            <label className="flex items-start gap-2 text-sm"><Checkbox className="mt-0.5" checked={approved.includes(p.key)} onCheckedChange={(checked) => { setApproved((prev) => checked ? [...prev, p.key] : prev.filter((key) => key !== p.key)); setAcknowledged(false); }} aria-label={`Autoriser malgré le stock insuffisant : ${p.sku ?? p.variant_label}`} />Autoriser cet OF malgré le stock composants insuffisant</label>
          </>}
        </section>)}
        {hasShortage && <div className="space-y-3 text-sm">
          <p className="text-destructive">La création de l’OF ne corrige pas le stock et ne garantit pas la disponibilité physique des pièces. Erplain peut encore refuser l’opération selon ses propres règles.</p>
          <label className="flex items-start gap-2"><Checkbox className="mt-0.5" checked={acknowledged} onCheckedChange={(checked) => setAcknowledged(checked === true)} />Je confirme les insuffisances affichées et autorise les OF cochés</label>
        </div>}
      </div>
      <DialogFooter className="gap-2">
        <Button variant="outline" onClick={onCancel} disabled={busy}>Annuler</Button>
        <Button onClick={() => onApprove(selected)} disabled={busy || !selected.length || (hasShortage && !acknowledged)}>{real ? `Valider et créer ${selected.length} OF` : `Valider la simulation (${selected.length} OF)`}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}