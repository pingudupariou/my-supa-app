import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PlanAtelierBoard } from './PlanAtelierBoard';
import { ShortageApprovalDialog } from './ShortageApprovalDialog';
import { supabase } from '@/integrations/supabase/client';

vi.mock('@/integrations/supabase/client', () => ({ supabase: {
  functions: { invoke: vi.fn() },
  from: () => ({ select: () => ({ order: () => ({ limit: async () => ({ data: [] }) }) }) }),
} }));

const shortage = { key: '1|1', idempotency_key: 'key1', sku: 'CBB_T47_68_24SH_R', status: 'shortage', to_build: 1, location_label: 'Nova ride', variant_label: 'CBB rouge',
  components: [{ component_id: 90, sku: 'JOINT', required: 2, pool_before: 0, missing: 2 }], lines: [], issues: [], mos: [], need: 1, usable: 0, mo_linked: 0, mo_free: 0 };
const second = { ...shortage, key: '2|1', idempotency_key: 'key2', sku: 'SECOND' };
const ready = { ...shortage, key: '3|1', idempotency_key: 'key3', sku: 'READY', status: 'ready', components: [] };

afterEach(cleanup);

describe('validation des insuffisances', () => {
  it('ne valide rien sans autorisation de l’OF et confirmation du risque', () => {
    const approve = vi.fn();
    render(<ShortageApprovalDialog products={[shortage]} real busy={false} onCancel={vi.fn()} onApprove={approve} />);
    expect(screen.getByRole('button', { name: 'Valider et créer 0 OF' })).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox', { name: /Autoriser malgré/ }));
    const submit = screen.getByRole('button', { name: 'Valider et créer 1 OF' });
    expect(submit).toBeDisabled();
    expect(approve).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('checkbox', { name: /Je confirme/ }));
    fireEvent.click(submit);
    expect(approve).toHaveBeenCalledWith([shortage]);
  });

  it('inclut les OF disponibles et seulement les OF insuffisants cochés', () => {
    const approve = vi.fn();
    render(<ShortageApprovalDialog products={[shortage, second, ready]} real={false} busy={false} onCancel={vi.fn()} onApprove={approve} />);
    fireEvent.click(screen.getByRole('checkbox', { name: `Autoriser malgré le stock insuffisant : ${shortage.sku}` }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Je confirme/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Valider la simulation (2 OF)' }));
    expect(approve).toHaveBeenCalledWith([shortage, ready]);
  });

  it('sélectionne tous les OF en manque de pièces sans valider la confirmation à leur place', () => {
    const approve = vi.fn();
    render(<ShortageApprovalDialog products={[shortage, second, ready]} real busy={false} onCancel={vi.fn()} onApprove={approve} />);
    const selectAll = screen.getByRole('checkbox', { name: 'Sélectionner tous les OF en manque de pièces' });
    fireEvent.click(selectAll);
    expect(screen.getByRole('checkbox', { name: `Autoriser malgré le stock insuffisant : ${shortage.sku}` })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: `Autoriser malgré le stock insuffisant : ${second.sku}` })).toBeChecked();
    expect(screen.getByRole('button', { name: 'Valider et créer 3 OF' })).toBeDisabled();
    fireEvent.click(selectAll);
    expect(screen.getByRole('checkbox', { name: `Autoriser malgré le stock insuffisant : ${shortage.sku}` })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: `Autoriser malgré le stock insuffisant : ${second.sku}` })).not.toBeChecked();
    fireEvent.click(selectAll);
    fireEvent.click(screen.getByRole('checkbox', { name: /Je confirme/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Valider et créer 3 OF' }));
    expect(approve).toHaveBeenCalledWith([shortage, second, ready]);
  });

  it('annuler ne déclenche aucune autorisation', () => {
    const approve = vi.fn(), cancel = vi.fn();
    render(<ShortageApprovalDialog products={[shortage]} real={false} busy={false} onCancel={cancel} onApprove={approve} />);
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(cancel).toHaveBeenCalledOnce();
    expect(approve).not.toHaveBeenCalled();
  });
});

describe('création depuis le plan atelier', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.mocked(supabase.functions.invoke).mockReset();
    vi.mocked(supabase.functions.invoke).mockImplementation(async (_name, options) => {
      const body = options?.body as any;
      if (body.action === 'sync') return { data: { status: 'success', done: true, counts: {} }, error: null } as any;
      if (body.action === 'create_mo') return { data: { status: 'dry_run', message: 'Simulation' }, error: null } as any;
      return { data: { proposals: [shortage, second, ready], openLines: [], stocks: [], submissions: [], writeEnabled: true }, error: null } as any;
    });
  });
  const creations = () => vi.mocked(supabase.functions.invoke).mock.calls.map(([, options]) => options?.body as any).filter((body) => body?.action === 'create_mo');

  it('autorise un OF individuel en simulation sans envoi réel', async () => {
    render(<PlanAtelierBoard isAdmin />);
    fireEvent.click(await screen.findByText(shortage.sku));
    fireEvent.click(screen.getByRole('button', { name: 'Valider cet OF malgré le stock' }));
    expect(creations()).toHaveLength(0);
    fireEvent.click(screen.getByRole('checkbox', { name: /Autoriser malgré/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Je confirme/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Valider la simulation (1 OF)' }));
    await waitFor(() => expect(creations()).toHaveLength(1));
    expect(creations()[0]).toMatchObject({ key: 'key1', quantity: 1, allowShortage: true, confirm: false });
  });

  it('actualise avant l’envoi réel et ne force pas les OF sans insuffisance', async () => {
    render(<PlanAtelierBoard isAdmin />);
    await screen.findByText(shortage.sku);
    fireEvent.click(screen.getByRole('switch'));
    fireEvent.click(screen.getByRole('button', { name: 'Actualiser puis créer les OF dans Erplain' }));
    expect(creations()).toHaveLength(0);
    fireEvent.click(screen.getByRole('checkbox', { name: `Autoriser malgré le stock insuffisant : ${shortage.sku}` }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Je confirme/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Valider et créer 2 OF' }));
    await waitFor(() => expect(creations()).toHaveLength(2));
    expect(creations()[0]).toMatchObject({ key: 'key1', allowShortage: true, confirm: true });
    expect(creations()[1]).toMatchObject({ key: 'key3', allowShortage: false, confirm: true });
    const actions = vi.mocked(supabase.functions.invoke).mock.calls.map(([, options]) => (options?.body as any)?.action);
    expect(actions.indexOf('sync')).toBeLessThan(actions.indexOf('create_mo'));
  });

  it('ne crée aucun OF réel si l’actualisation est interrompue', async () => {
    const invoke = vi.mocked(supabase.functions.invoke);
    const original = invoke.getMockImplementation();
    invoke.mockImplementation(async (name, options) => (options?.body as any)?.action === 'sync'
      ? { data: { status: 'api_error', failure: 'Lecture des stocks impossible' }, error: null } as any
      : original?.(name, options) as any);
    render(<PlanAtelierBoard isAdmin />);
    await screen.findByText(shortage.sku);
    fireEvent.click(screen.getByRole('switch'));
    fireEvent.click(screen.getByRole('button', { name: 'Actualiser puis créer les OF dans Erplain' }));
    // Only the ready OF is selected; no shortage override is granted.
    fireEvent.click(screen.getByRole('button', { name: 'Valider et créer 1 OF' }));
    await screen.findByRole('alert');
    expect(creations()).toHaveLength(0);
  });
});