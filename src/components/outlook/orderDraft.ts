// What the panel may send: only confirmed products with a whole positive quantity, and a chosen customer.
export type DraftLine = { key: string; reference: string | null; description: string | null; quantity: number | null; variant_id: string | null; sku: string | null; label: string | null; issues: string[] };
export type DraftCustomer = { customer_id: string; name: string | null } | null;

export const validQuantity = (q: unknown): q is number => Number.isInteger(q) && (q as number) > 0 && (q as number) <= 100000;

export function blockers(customer: DraftCustomer, lines: DraftLine[]): string[] {
  const out: string[] = [];
  if (!customer) out.push('Choisissez le client');
  if (!lines.length) out.push('Ajoutez au moins une ligne');
  const noProduct = lines.filter((l) => !l.variant_id).length;
  if (noProduct) out.push(`${noProduct} ligne${noProduct > 1 ? 's' : ''} sans produit reconnu`);
  const noQty = lines.filter((l) => !validQuantity(l.quantity)).length;
  if (noQty) out.push(`${noQty} quantité${noQty > 1 ? 's' : ''} à corriger`);
  return out;
}

export function toPayload(lines: DraftLine[]) {
  return lines.filter((l) => l.variant_id && validQuantity(l.quantity)).map((l) => ({ variant_id: l.variant_id as string, quantity: l.quantity as number }));
}
