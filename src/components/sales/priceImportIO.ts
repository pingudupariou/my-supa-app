import * as XLSX from 'xlsx';

export async function bounded<T>(query: PromiseLike<T>, label: string, ms = 30000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([Promise.resolve(query), new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${label} : délai maximum de ${ms / 1000} s atteint`)), ms);
    })]);
  } finally { if (timer) clearTimeout(timer); }
}
export async function readAll<T>(query: (offset: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>, label: string, progress?: (n: number) => void): Promise<T[]> {
  const rows: T[] = [];
  for (let page = 0; page < 50; page++) {
    const result = await bounded(query(page * 1000), label);
    if (result.error) throw new Error(result.error.message);
    rows.push(...(result.data ?? [])); progress?.(rows.length);
    if ((result.data ?? []).length < 1000) return rows;
  }
  throw new Error(`${label} : limite de 50 pages atteinte ; lecture incomplète`);
}
/** Bound the range by actual cells, not worksheet formatting. Excel error cells become absent prices. */
export function realSheetRows(sheet: XLSX.WorkSheet): unknown[][] {
  let lastRow = 0, lastColumn = 0;
  for (const key of Object.keys(sheet)) {
    if (key.startsWith('!') || sheet[key]?.v == null || sheet[key].v === '') continue;
    const pos = XLSX.utils.decode_cell(key);
    if (pos.r >= 20000 || pos.c >= 100) throw new Error('Feuille trop grande : 20 000 lignes et 100 colonnes maximum');
    lastRow = Math.max(lastRow, pos.r + 1); lastColumn = Math.max(lastColumn, pos.c + 1);
  }
  if (!lastRow) return [];
  const rows: unknown[][] = [];
  for (let r = 0; r < lastRow; r++) {
    const row: unknown[] = [];
    for (let c = 0; c < lastColumn; c++) {
      const cell = sheet[XLSX.utils.encode_cell({ r, c })];
      row.push(cell?.t === 'e' ? null : cell?.v ?? null);
    }
    rows.push(row);
  }
  return rows;
}