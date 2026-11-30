import { parseUnified } from './unifiedPriceModel';
import { GRID_TIERS } from './priceListModel';

export const PRICE_FIELDS = [
  { key: 'ean', label: 'EAN / code-barres', header: 'EAN', aliases: ['ean', 'ean13', 'code barre', 'code barres', 'barcode', 'gtin'] },
  { key: 'sku', label: 'SKU / référence', header: 'SKU grille', aliases: ['sku grille', 'sku', 'reference', 'ref', 'code produit'] },
  { key: 'sku_erplain', label: 'SKU Erplain (facultatif)', header: 'SKU Erplain', aliases: ['sku erplain'] },
  { key: 'label', label: 'Désignation', header: 'Désignation', aliases: ['designation', 'nom', 'produit', 'description'] },
  { key: 'DISTRI_1', label: 'Distri 1 — HT', header: 'Prix Distri 1 HT', aliases: ['prix distri 1 ht', 'distri 1', 'distrib 1', 'distributeur 1'] },
  { key: 'DISTRI_2', label: 'Distri 2 — HT', header: 'Prix Distri 2 HT', aliases: ['prix distri 2 ht', 'distri 2', 'distrib 2', 'distributeur 2'] },
  { key: 'SHOP', label: 'Shop — HT', header: 'Prix Shop HT', aliases: ['prix shop ht', 'shop', 'shop ht', 'prix shop'] },
  { key: 'ppc_ht', label: 'PPC — HT', header: 'PPC HT', aliases: ['ppc ht', 'prix public ht'] },
  { key: 'ppc_ttc', label: 'PPC — TTC', header: 'PPC TTC', aliases: ['ppc ttc', 'ppc', 'prix public ttc'] },
  { key: 'family', label: 'Famille', header: 'Famille', aliases: ['famille', 'categorie'] },
  { key: 'model_code', label: 'Modèle', header: 'Modèle', aliases: ['modele', 'model'] },
  { key: 'color', label: 'Couleur', header: 'Couleur', aliases: ['couleur', 'color'] },
  { key: 'status_2027', label: 'Statut', header: 'Statut 2027', aliases: ['statut 2027', 'statut', 'status'] },
  { key: 'sheet', label: 'Onglet d’origine', header: 'Onglet grille', aliases: ['onglet grille'] },
] as const;
export type PriceField = typeof PRICE_FIELDS[number]['key'];
export type ColumnMapping = Record<PriceField, number | null>;
export type MappingChoice = { sheet: string; headerRow: number; columns: ColumnMapping; priority: 'ean' | 'sku' };
const key = (v: unknown) => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[_\-]/g, ' ').replace(/\s+/g, ' ').trim();
export function inferColumns(row: unknown[]): ColumnMapping {
  return Object.fromEntries(PRICE_FIELDS.map((field) => {
    const i = row.findIndex((value) => field.aliases.some((alias) => key(alias) === key(value)));
    return [field.key, i < 0 ? null : i];
  })) as ColumnMapping;
}
export function inferMapping(sheets: Record<string, unknown[][]>): MappingChoice {
  let best: MappingChoice | null = null, score = -1;
  for (const [sheet, rows] of Object.entries(sheets)) {
    if (/shipping|règles|correspondance/i.test(sheet)) continue;
    rows.slice(0, 30).forEach((row, headerRow) => {
      const columns = inferColumns(row);
      const n = Object.values(columns).filter((c) => c != null).length;
      if (n > score) { best = { sheet, headerRow, columns, priority: 'ean' }; score = n; }
    });
  }
  if (!best) throw new Error('Aucune feuille de produits lisible dans ce fichier.');
  return best;
}
export function parseMapped(sheets: Record<string, unknown[][]>, choice: MappingChoice) {
  const rows = sheets[choice.sheet];
  if (!rows?.[choice.headerRow]) throw new Error('Ligne d’en-têtes absente.');
  if (choice.columns.sku == null) throw new Error('Choisissez la colonne SKU / référence pour identifier les produits et les nouveautés.');
  const tiers = GRID_TIERS.filter((tier) => choice.columns[tier] != null);
  if (!tiers.length) throw new Error('Choisissez au moins une colonne tarifaire : Distri 1, Distri 2 ou Shop.');
  const assigned = Object.values(choice.columns).filter((i): i is number => i != null);
  if (new Set(assigned).size !== assigned.length) throw new Error('Une colonne ne peut pas être associée à deux champs.');
  if (assigned.some((i) => i < 0 || i >= rows[choice.headerRow].length || !Number.isInteger(i))) throw new Error('Colonne choisie invalide.');
  const converted = [PRICE_FIELDS.map((f) => f.header), ...rows.slice(choice.headerRow + 1).map((r) => PRICE_FIELDS.map((f) => {
    const i = choice.columns[f.key];
    return i == null ? null : r[i] ?? null;
  }))];
  const parsed = parseUnified({ ...sheets, 'Import grilles 2027': converted });
  if (!parsed.products.length) throw new Error('Aucun produit trouvé : vérifiez la feuille et la colonne SKU.');
  return { ...parsed, tiers };
}