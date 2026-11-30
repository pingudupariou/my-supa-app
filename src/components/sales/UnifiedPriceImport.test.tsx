import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as XLSX from 'xlsx';
import fixture from './fixtures/unified2027.json';

const state = vi.hoisted(() => ({ writes: [] as { table: string; payload: any }[], order: [] as string[], erplainReads: 0, failStage: false, rpc: vi.fn(), getUser: vi.fn(), catalog: [] as any[], variants: [] as any[] }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {
  auth: { getUser: state.getUser },
  functions: { invoke: async () => { state.erplainReads++; return { data: { status: 'success', variants: state.variants, total: state.variants.length, next: null }, error: null }; } },
  rpc: state.rpc,
  from: (table: string) => {
    let op = 'read', payload: any;
    const q: any = {
      select: () => q, eq: () => q, order: () => q, range: () => q, single: () => q,
      insert: (p: any) => { op = 'insert'; payload = p; return q; },
      upsert: (p: any) => { op = 'upsert'; payload = p; return q; },
      update: (p: any) => { op = 'update'; payload = p; return q; },
      then: (resolve: any) => {
        if (op !== 'read') {
          state.writes.push({ table, payload }); state.order.push(table);
          const failed = table === 'price_import_staging' && state.failStage;
          return Promise.resolve({ data: table === 'price_import_sessions' ? { id: 'session' } : null, error: failed ? { message: 'RLS: préparation refusée' } : null }).then(resolve);
        }
        return Promise.resolve({ data: table === 'product_catalog' ? state.catalog : [], error: null }).then(resolve);
      },
    };
    return q;
  },
} }));
import { UnifiedPriceImport } from './UnifiedPriceImport';

beforeEach(() => {
  state.writes = []; state.order = []; state.failStage = false; state.erplainReads = 0;
  state.catalog = []; state.variants = [];
  state.getUser.mockResolvedValue({ data: { user: { id: 'test-user' } }, error: null });
  state.rpc.mockImplementation(async (name: string) => {
    if (name === 'price_import_baseline') return { data: 802489.6, error: null };
    state.order.push(name);
    return { data: { items: 942, planned: 314, ca_before: 802489.6, ca_after: 802489.6, grids: [] }, error: null };
  });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });
const upload = async (refreshErplain = false) => {
  const wb = XLSX.utils.book_new();
  for (const [name, rows] of Object.entries(fixture)) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), name);
  const bytes = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const file = new File([], 'NOVARIDE_Import_grilles_2027.xlsx');
  Object.defineProperty(file, 'arrayBuffer', { value: async () => bytes });
  fireEvent.change(screen.getByLabelText('Fichier unique des grilles 2027'), { target: { files: [file] } });
  const previewButton = await screen.findByRole('button', { name: 'Vérifier les correspondances' });
  if (refreshErplain) fireEvent.click(screen.getByRole('checkbox', { name: 'Relire les produits et EAN dans Erplain (lecture seule)' }));
  fireEvent.click(previewButton);
  await screen.findByRole('button', { name: 'Valider l’import et créer les nouveautés locales' });
};
describe('préparation puis validation explicite', () => {
  it('updates only EAN facts for an existing manually classified product after explicit validation', async () => {
    state.catalog = [{ variant_id: '10', sku: 'MANUAL', label: 'Label corrigé', source: 'manual', category: 'PW' }];
    state.variants = [{ variant_id: '10', sku: 'MANUAL', label: 'Label Erplain', ean: '3700000000012', active: true }];
    render(<UnifiedPriceImport canWrite onImported={() => {}} />); await upload(true);
    expect(state.writes).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Valider l’import et créer les nouveautés locales' }));
    await waitFor(() => expect(state.rpc).toHaveBeenCalledWith('price_import_commit', { _session: 'session' }));
    const facts = state.writes.filter((w) => w.table === 'product_catalog');
    expect(facts).toHaveLength(1);
    expect(Object.keys(facts[0].payload).sort()).toEqual(['ean', 'ean_read_at']);
    expect(facts[0].payload.ean).toBe('3700000000012');
  });
  it('reads the actual workbook without writing anything before user approval', async () => {
    render(<UnifiedPriceImport canWrite onImported={() => {}} />); await upload();
    expect(state.writes).toEqual([]);
    expect(state.erplainReads).toBe(0);
    expect(state.rpc).not.toHaveBeenCalledWith('price_import_commit', expect.anything());
  });
  it('stages all 314 products before the single publish call for 942 lines', async () => {
    render(<UnifiedPriceImport canWrite onImported={() => {}} />); await upload();
    fireEvent.click(screen.getByRole('button', { name: 'Valider l’import et créer les nouveautés locales' }));
    await waitFor(() => expect(state.rpc).toHaveBeenCalledWith('price_import_commit', { _session: 'session' }));
    expect(state.order).toEqual(['price_import_sessions', 'price_import_staging', 'price_import_commit']);
    expect(state.writes[0].payload.expected_products).toBe(314);
    expect(state.writes[0].payload.tiers).toEqual(['DISTRI_1', 'DISTRI_2', 'SHOP']);
    expect(state.writes[1].payload).toHaveLength(314);
    expect(state.writes[1].payload[0].product.prices).toEqual({ DISTRI_1: 109.7, DISTRI_2: 119.4, SHOP: 151.7 });
  });
  it('never publishes after a staging failure and exposes the exact error', async () => {
    state.failStage = true;
    render(<UnifiedPriceImport canWrite onImported={() => {}} />); await upload();
    fireEvent.click(screen.getByRole('button', { name: 'Valider l’import et créer les nouveautés locales' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('RLS: préparation refusée'));
    expect(state.rpc).not.toHaveBeenCalledWith('price_import_commit', expect.anything());
  });
});