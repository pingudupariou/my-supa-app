import { describe, expect, it } from 'vitest';
import { blockers, toPayload, type DraftLine } from './orderDraft';

const line = (o: Partial<DraftLine>): DraftLine => ({ key: 'k', reference: 'REF', description: null, quantity: 2, variant_id: '10', sku: 'REF', label: null, issues: [], ...o });

describe('validation de la commande dans le panneau Outlook', () => {
  it('bloque tant que le client, un produit ou une quantité manque', () => {
    expect(blockers(null, [line({})])).toEqual(['Choisissez le client']);
    expect(blockers({ customer_id: '5', name: 'Summit' }, [])).toEqual(['Ajoutez au moins une ligne']);
    expect(blockers({ customer_id: '5', name: 'Summit' }, [line({ variant_id: null }), line({ quantity: 1.5 }), line({ quantity: 0 }), line({ quantity: null })]))
      .toEqual(['1 ligne sans produit reconnu', '3 quantités à corriger']);
    expect(blockers({ customer_id: '5', name: 'Summit' }, [line({})])).toEqual([]);
  });
  it("n'envoie que la référence Erplain et la quantité, jamais de prix", () => {
    expect(toPayload([line({ quantity: 4 }), line({ variant_id: null })])).toEqual([{ variant_id: '10', quantity: 4 }]);
  });
});
