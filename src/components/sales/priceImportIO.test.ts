import { afterEach, describe, expect, it, vi } from 'vitest';
import { bounded, readAll, realSheetRows } from './priceImportIO';
afterEach(() => vi.useRealTimers());
describe('import borné', () => {
  it('rejects a pending Supabase request after exactly 30 seconds', async () => {
    vi.useFakeTimers(); const p = bounded(new Promise(() => {}), 'Catalogue');
    const check = expect(p).rejects.toThrow('30 s');
    await vi.advanceTimersByTimeAsync(30000); await check;
  });
  it('reads at most 50 pages, then refuses incomplete data', async () => {
    const q = vi.fn(async () => ({ data: Array(1000).fill(1), error: null }));
    await expect(readAll(q, 'Catalogue')).rejects.toThrow('50 pages'); expect(q).toHaveBeenCalledTimes(50);
  });
  it('propagates the exact RLS error and stops reading', async () => {
    const q = vi.fn(async () => ({ data: null, error: { message: 'permission denied for table product_catalog' } }));
    await expect(readAll(q, 'Catalogue')).rejects.toThrow('permission denied for table product_catalog'); expect(q).toHaveBeenCalledTimes(1);
  });
  it('ignores a million-row formatting range and Excel error cells', () => {
    expect(realSheetRows({ '!ref': 'A1:O1048576', A1: { t: 's', v: 'SKU' }, A2: { t: 's', v: 'TEST' }, B2: { t: 'e', v: 15 } })).toEqual([['SKU', null], ['TEST', null]]);
  });
});