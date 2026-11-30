import * as XLSX from 'xlsx';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ArrowRight } from 'lucide-react';
import { inferColumns, PRICE_FIELDS, type MappingChoice } from './priceColumnMapping';

export function PriceColumnMapping({ file, sheets, choice, onChange, onPreview, onCancel, busy }: {
  file: string; sheets: Record<string, unknown[][]>; choice: MappingChoice;
  onChange: (choice: MappingChoice) => void; onPreview: () => void; onCancel: () => void; busy: boolean;
}) {
  const rows = sheets[choice.sheet] ?? [];
  const headers = rows[choice.headerRow] ?? [];
  const samples = rows.slice(choice.headerRow + 1).filter((r) => r.some((v) => v != null && v !== '')).slice(0, 3);
  const setRow = (sheet: string, headerRow: number) => onChange({ ...choice, sheet, headerRow, columns: inferColumns(sheets[sheet]?.[headerRow] ?? []) });
  const columnName = (i: number) => `${XLSX.utils.encode_col(i)} · ${String(headers[i] ?? 'Sans titre')}`;
  return <div className="space-y-4 border-t pt-4">
    <h4 className="font-semibold">1. Colonnes de votre fichier — {file}</h4>
    <div className="grid gap-3 sm:grid-cols-3">
      <label className="space-y-1 text-xs">Feuille
        <Select value={choice.sheet} onValueChange={(sheet) => setRow(sheet, 0)} disabled={busy}><SelectTrigger aria-label="Feuille de produits"><SelectValue /></SelectTrigger><SelectContent>{Object.keys(sheets).map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select>
      </label>
      <label className="space-y-1 text-xs">Ligne des en-têtes
        <Input aria-label="Ligne des en-têtes" type="number" min={1} max={rows.length} value={choice.headerRow + 1} disabled={busy} onChange={(e) => { const n = Number(e.target.value); if (n >= 1 && n <= rows.length) setRow(choice.sheet, n - 1); }} />
      </label>
      <label className="space-y-1 text-xs">Priorité de rapprochement
        <Select value={choice.priority} onValueChange={(priority: 'ean' | 'sku') => onChange({ ...choice, priority })} disabled={busy}><SelectTrigger aria-label="Priorité de rapprochement"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="ean">EAN, puis SKU</SelectItem><SelectItem value="sku">SKU, puis EAN</SelectItem></SelectContent></Select>
      </label>
    </div>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{PRICE_FIELDS.map((field) => {
      const current = choice.columns[field.key];
      return <div key={field.key} className="min-w-0 space-y-1">
        <label className="text-xs font-medium" id={`mapping-${field.key}`}>{field.label}{field.key === 'sku' ? ' *' : ''}</label>
        <Select value={current == null ? 'none' : String(current)} disabled={busy} onValueChange={(v) => onChange({ ...choice, columns: { ...choice.columns, [field.key]: v === 'none' ? null : Number(v) } })}>
          <SelectTrigger aria-label={`Colonne ${field.label}`} aria-labelledby={`mapping-${field.key}`}><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="none">Non présente / ne pas importer</SelectItem>{headers.map((_, i) => <SelectItem key={i} value={String(i)}>{columnName(i)}</SelectItem>)}</SelectContent>
        </Select>
        <p className="min-h-4 truncate text-xs text-muted-foreground" title={current == null ? '' : samples.map((r) => String(r[current] ?? '—')).join(' · ')}>{current == null ? '—' : samples.map((r) => String(r[current] ?? '—')).join(' · ')}</p>
      </div>;
    })}</div>
    <div className="flex flex-wrap gap-2"><Button size="sm" disabled={busy} onClick={onPreview}>Vérifier les correspondances<ArrowRight className="ml-2 h-4 w-4" /></Button><Button size="sm" variant="outline" disabled={busy} onClick={onCancel}>Annuler</Button></div>
  </div>;
}