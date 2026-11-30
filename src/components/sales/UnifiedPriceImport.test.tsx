import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as XLSX from 'xlsx';
import fixture from './fixtures/unified2027.json';

const state = vi.hoisted(() => ({ writes: [] as { table: string; payload: any }[], order: [] as string[], failStage: false, rpc: vi.fn(), getUser: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {
  auth: { getUser: state.getUser },
  rpc: state.rpc,
  from: (table: string) => {
    let op = 'read', payload: any;
    const q: any = {
      select: () => q, eq: () => q, order: () => q, range: () => q, single: () => q,
      insert: (p: any) => { op = 'insert'; payload = p; return q; },
      upsert: (p: any) => { op = 'upsert'; payload = p; return q; },
      then: (resolve: any) => {
        if (op !== 'read') {
          state.writes.push({ table, payload }); state.order.push(table);
          const failed = table === 'price_import_staging' && state.failStage;
          return Promise.resolve({ data: table === 'price_import_sessions' ? { id: 'session' } : null, error: failed ? { message: 'RLS: préparation refusée' } : null }).then(resolve);
        }
        return Promise.resolve({ data: [], error: null }).then(resolve);
      },
    };
    return q;
  },
} }));
import { UnifiedPriceImport } from './UnifiedPriceImport';

beforeEach(() => {
  state.writes = []; state.order = []; state.failStage = false;
  state.getUser.mockResolvedValue({ data: { user: { id: 'test-user' } }, error: null });
  state.rpc.mockImplementation(async (name: string) => {
    if (name === 'price_import_baseline') return { data: 802489.6, error: null };
    state.order.push(name);
    return { data: { items: 942, planned: 314, ca_before: 802489.6, ca_after: 802489.6, grids: [] }, error: null };
  });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });
const upload = async () => {
  const wb = XLSX.utils.book_new();
  for (const [name, rows] of Object.entries(fixture)) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), name);
  const bytes = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const file = new File([], 'NOVARIDE_Import_grilles_2027.xlsx');
  Object.defineProperty(file, 'arrayBuffer', { value: async () => bytes });
  fireEvent.change(screen.getByLabelText('Fichier unique des grilles 2027'), { target: { files: [file] } });
  await screen.findByRole('button', { name: 'Valider l’import des trois grilles' });
};
describe('préparation puis validation explicite', () => {
  it('reads the actual workbook without writing anything before user approval', async () => {
    render(<UnifiedPriceImport canWrite onImported={() => {}} />); await upload();
    expect(state.writes).toEqual([]);
    expect(state.rpc).not.toHaveBeenCalledWith('price_import_commit', expect.anything());
  });
  it('stages all 314 products before the single publish call for 942 lines', async () => {
    render(<UnifiedPriceImport canWrite onImported={() => {}} />); await upload();
    fireEvent.click(screen.getByRole('button', { name: 'Valider l’import des trois grilles' }));
    await waitFor(() => expect(state.rpc).toHaveBeenCalledWith('price_import_commit', { _session: 'session' }));
    expect(state.order).toEqual(['price_import_sessions', 'price_import_staging', 'price_import_commit']);
    expect(state.writes[0].payload.expected_products).toBe(314);
    expect(state.writes[1].payload).toHaveLength(314);
    expect(state.writes[1].payload[0].product.prices).toEqual({ DISTRI_1: 109.7, DISTRI_2: 119.4, SHOP: 151.7 });
  });
  it('never publishes after a staging failure and exposes the exact error', async () => {
    state.failStage = true;
    render(<UnifiedPriceImport canWrite onImported={() => {}} />); await upload();
    fireEvent.click(screen.getByRole('button', { name: 'Valider l’import des trois grilles' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('RLS: préparation refusée'));
    expect(state.rpc).not.toHaveBeenCalledWith('price_import_commit', expect.anything());
  });
});