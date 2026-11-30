import { cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
const rpc = vi.hoisted(() => vi.fn());
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc } }));
import { CustomStats } from './CustomStats';
afterEach(() => { cleanup(); vi.clearAllMocks(); });
describe('actualisation commune des ventes', () => {
  it('reloads corrected customer/product revenue when the sales revision changes without changing dates', async () => {
    rpc.mockResolvedValue({ data: [], error: null });
    const props = { from: '2026-01-01', to: '2026-11-30', catIdx: {}, onChange: vi.fn() };
    const { rerender } = render(<CustomStats {...props} refreshKey={1} />);
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(1));
    rerender(<CustomStats {...props} refreshKey={2} />);
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(2));
    expect(rpc).toHaveBeenLastCalledWith('sales_customer_product', { _from: '2026-01-01', _to: '2026-11-30' });
  });
});