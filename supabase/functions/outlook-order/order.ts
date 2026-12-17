// Pure rules for the Outlook → Erplain order flow. No network, no AI: everything here is testable.
// The AI only proposes text; identifiers come from exact matches against synced data.

export type CatalogItem = { variant_id: string | null; sku: string | null; ean: string | null; label: string | null; status?: string | null; erplain_active?: boolean | null };
export type ExtractedLine = { reference: string | null; ean: string | null; description: string | null; quantity: number | null };
export type MatchedLine = {
  reference: string | null; description: string | null; quantity: number | null;
  variant_id: string | null; sku: string | null; label: string | null;
  match: "ean" | "sku" | "none" | "ambiguous" | "not_in_erplain"; issues: string[];
};

export const skuKey = (v: unknown) => String(v ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
// Digits only, leading zeros kept: an EAN is an identifier, not a number.
export const eanKey = (v: unknown) => { const d = String(v ?? "").replace(/\D/g, ""); return d.length >= 8 && d.length <= 14 ? d : ""; };

function index(catalog: CatalogItem[], key: (c: CatalogItem) => string) {
  const m = new Map<string, CatalogItem[]>();
  for (const c of catalog) { const k = key(c); if (!k) continue; const a = m.get(k); if (a) a.push(c); else m.set(k, [c]); }
  return m;
}

/** EAN first, then exact normalized SKU. Several candidates or none: never pick one. */
export function matchLines(lines: ExtractedLine[], catalog: CatalogItem[]): MatchedLine[] {
  const byEan = index(catalog, (c) => eanKey(c.ean));
  const bySku = index(catalog, (c) => skuKey(c.sku));
  return lines.map((l) => {
    const issues: string[] = [];
    const qty = Number.isInteger(l.quantity) && (l.quantity as number) > 0 ? (l.quantity as number) : null;
    if (qty === null) issues.push("Quantité à préciser");
    const base = { reference: l.reference, description: l.description, quantity: qty };
    const none = (match: MatchedLine["match"], msg: string): MatchedLine => ({ ...base, variant_id: null, sku: null, label: null, match, issues: [...issues, msg] });
    let hits: CatalogItem[] | undefined; let how: "ean" | "sku" = "ean";
    const e = eanKey(l.ean) || eanKey(l.reference);
    if (e) hits = byEan.get(e);
    if (!hits?.length) { how = "sku"; const s = skuKey(l.reference); hits = s ? bySku.get(s) : undefined; }
    if (!hits?.length) return none("none", "Référence introuvable dans le catalogue");
    if (hits.length > 1) return none("ambiguous", "Plusieurs produits portent cette référence");
    const c = hits[0];
    if (!c.variant_id) return none("not_in_erplain", "Produit pas encore créé dans Erplain");
    if (c.erplain_active === false) issues.push("Produit inactif dans Erplain");
    return { ...base, variant_id: String(c.variant_id), sku: c.sku, label: c.label, match: how, issues };
  });
}

export type CrmClient = { erplain_customer_id: string | null; company_name: string | null; contact_email: string | null; contacts: unknown };
const mail = (v: unknown) => String(v ?? "").trim().toLowerCase();

/** A sender is recognised only when its exact e-mail belongs to CRM records pointing to ONE Erplain customer. */
export function customerFromEmail(sender: string | null, clients: CrmClient[]): { customer_id: string; name: string | null } | null {
  const s = mail(sender); if (!s || !s.includes("@")) return null;
  const found = new Map<string, string | null>();
  for (const c of clients) {
    if (!c.erplain_customer_id) continue;
    const emails = [mail(c.contact_email), ...(Array.isArray(c.contacts) ? c.contacts.map((x: any) => mail(x?.email)) : [])];
    if (emails.includes(s)) found.set(String(c.erplain_customer_id), c.company_name);
  }
  if (found.size !== 1) return null;
  const [customer_id, name] = [...found.entries()][0];
  return { customer_id, name };
}

/** One e-mail = one order. Prefer the Internet message id (stable across devices). */
export function messageKey(internetMessageId: string | null | undefined, itemId: string | null | undefined): string | null {
  const k = String(internetMessageId || "").trim() || String(itemId || "").trim();
  return k ? k.slice(0, 500) : null;
}

export type MailRow = { message_key: string; status: string; updated_at?: string | null };
/** One e-mail may give several orders: each send takes the next slot (key, key#2, key#3…). A refused send keeps its slot and is retaken;
 *  a send still in flight (< 2 min) holds the e-mail, so a double click never creates two orders. */
export function submissionSlot(key: string, rows: MailRow[], now = Date.now()): { key: string; inFlight: boolean } {
  const taken = rows.filter((r) => ["created", "unknown", "sending"].includes(r.status)).length;
  const inFlight = rows.some((r) => r.status === "sending" && now - Date.parse(r.updated_at ?? "") < 120_000);
  return { key: taken === 0 ? key : `${key}#${taken + 1}`, inFlight };
}

export function mergeLines(lines: { variant_id: string; quantity: number }[]) {
  const m = new Map<string, number>();
  for (const l of lines) m.set(String(l.variant_id), (m.get(String(l.variant_id)) ?? 0) + l.quantity);
  return [...m.entries()].map(([variant_id, quantity]) => ({ variant_id, quantity }));
}

// ---- Erplain input, built only from fields read in Erplain's own schema ----
export type InputType = { name: string; inputFields: { name: string; type: any }[] };
export type OrderSchema = { order: InputType | null; types: Record<string, InputType>; statusValues: string[]; taxTypes?: string[] };
// Orders arrive "en attente de validation": the user validates them in Erplain. Never created active.
export const ORDER_STATUS = "pending_validation";

const unwrap = (t: any): { name: string | null; kind: string | null; list: boolean; required: boolean } => {
  let required = t?.kind === "NON_NULL", list = false, cur = t;
  while (cur?.ofType) { if (cur.kind === "LIST") list = true; cur = cur.ofType; }
  if (cur?.kind === "LIST") list = true;
  return { name: cur?.name ?? null, kind: cur?.kind ?? null, list, required };
};
const ID_SCALARS = new Set(["ID", "Int", "String"]);

/** Reference to an entity: `x: {id}` or `x_id: ID`, whichever Erplain declares. */
function refField(t: InputType, base: string, types: Record<string, InputType>, id: string): Record<string, unknown> | null {
  const obj = t.inputFields.find((f) => f.name === base);
  if (obj) {
    const u = unwrap(obj.type);
    if (!u.list && u.kind === "INPUT_OBJECT" && u.name && types[u.name]?.inputFields.some((f) => f.name === "id")) return { [base]: { id } };
    if (!u.list && u.kind === "SCALAR" && ID_SCALARS.has(u.name ?? "")) return { [base]: id };
  }
  const scalar = t.inputFields.find((f) => f.name === `${base}_id`);
  if (scalar) { const u = unwrap(scalar.type); if (!u.list && u.kind === "SCALAR" && ID_SCALARS.has(u.name ?? "")) return { [`${base}_id`]: id }; }
  return null;
}

/** The only price ever sent is the one Erplain itself computes for this customer (its price level, quantity and date). */
export type ErplainPrice = { amount?: number | null; discounted_amount?: number | null } | null | undefined;
export type LinePrice = { price: number; discount?: number; net: number };
export function linePrice(p: ErplainPrice): LinePrice | null {
  const a = Number(p?.amount);
  if (!Number.isFinite(a) || a <= 0) return null; // no price in Erplain for this customer: never invented
  const d = Number(p?.discounted_amount);
  if (p?.discounted_amount != null && Number.isFinite(d) && d >= 0 && d < a) return { price: a, discount: Math.round((1 - d / a) * 1e6) / 1e4, net: d };
  return { price: a, net: a };
}

/** VAT of a line, from Erplain only: the customer's own tax codes when its record has some (export, exempt…),
 *  otherwise the product's, and none for a product Erplain marks as not taxed. Never a rate chosen here. */
export type TaxCode = { id: string; label: string | null };
const codes = (v: unknown): TaxCode[] => (Array.isArray(v) ? v : []).filter((c: any) => c?.id != null).map((c: any) => ({ id: String(c.id), label: c.label != null ? String(c.label) : null }));
export function lineTaxCodes(customerCodes: unknown, variant: { charge_tax?: boolean | null; tax_codes?: unknown } | null | undefined): TaxCode[] {
  const own = codes(customerCodes);
  if (own.length) return own;
  return variant?.charge_tax === false ? [] : codes(variant?.tax_codes);
}

export type BuildResult = { ok: true; input: Record<string, unknown> } | { ok: false; reasons: string[] };

/** Order awaiting validation with customer, its Erplain currency, variants, quantities and the unit price Erplain computes for this customer: never a price from the app or the e-mail. */
export function buildOrderInput(schema: OrderSchema, o: { customerId: string; lines: { variant_id: string; quantity: number; price?: LinePrice | null; taxCodes?: TaxCode[] }[]; taxType?: string | null; note?: string; currency?: { id: string; label: string } | null; priceLevel?: { id: string; label: string | null } | null; date?: string }): BuildResult {
  const reasons: string[] = [];
  const t = schema.order;
  if (!t) return { ok: false, reasons: ["Champs de commande Erplain non lus"] };
  if (!o.lines.length) return { ok: false, reasons: ["Aucune ligne"] };
  const input: Record<string, unknown> = {};
  const cust = refField(t, "customer", schema.types, o.customerId);
  if (cust) Object.assign(input, cust); else reasons.push("Champ client introuvable dans Erplain");
  // Erplain refuses an order without its currency: it is the customer's own, read from Erplain, never chosen here.
  const curF = t.inputFields.find((f) => f.name === "currency");
  const cu = curF ? unwrap(curF.type) : null;
  const ct = cu && !cu.list && cu.kind === "INPUT_OBJECT" && cu.name ? schema.types[cu.name] : null;
  if (ct && ["id", "label"].every((n) => ct.inputFields.some((f) => f.name === n))) {
    if (o.currency?.id && o.currency.label) {
      input.currency = { id: o.currency.id, label: o.currency.label };
      const others = ct.inputFields.filter((f) => unwrap(f.type).required && !["id", "label"].includes(f.name)).map((f) => f.name);
      if (others.length) reasons.push(`Champs de devise obligatoires non gérés : ${others.join(", ")}`);
    } else reasons.push("Ce client n'a pas de devise dans Erplain : renseignez-la sur sa fiche client");
  }
  // Same for the price level: Erplain requires it, and it is the customer's own ("tarif Erplain du client").
  const plF = t.inputFields.find((f) => f.name === "price_level");
  const pu = plF ? unwrap(plF.type) : null;
  const pt = pu && !pu.list && pu.kind === "INPUT_OBJECT" && pu.name ? schema.types[pu.name] : null;
  if (pt && pt.inputFields.some((f) => f.name === "id")) {
    if (o.priceLevel?.id) {
      input.price_level = { id: o.priceLevel.id, ...(o.priceLevel.label && pt.inputFields.some((f) => f.name === "label") ? { label: o.priceLevel.label } : {}) };
      const others = pt.inputFields.filter((f) => unwrap(f.type).required && !["id", "label"].includes(f.name)).map((f) => f.name);
      if (others.length) reasons.push(`Champs de tarif obligatoires non gérés : ${others.join(", ")}`);
    } else reasons.push("Ce client n'a pas de tarif (niveau de prix) dans Erplain : renseignez-le sur sa fiche client");
  }
  // Tax mode (HT / TTC / sans taxe) is the customer's own, sent only when Erplain lists that value.
  if (o.taxType && schema.taxTypes?.includes(o.taxType) && t.inputFields.some((f) => f.name === "tax_type" && unwrap(f.type).kind === "ENUM")) input.tax_type = o.taxType;
  const statusF = t.inputFields.find((f) => f.name === "status");
  if (statusF && schema.statusValues.includes(ORDER_STATUS)) input.status = ORDER_STATUS;
  else reasons.push("Statut « en attente de validation » indisponible dans Erplain");
  const linesF = t.inputFields.find((f) => f.name === "line_items");
  const lu = linesF ? unwrap(linesF.type) : null;
  const lt = lu?.list && lu.kind === "INPUT_OBJECT" && lu.name ? schema.types[lu.name] : null;
  if (!lt) reasons.push("Champ des lignes introuvable dans Erplain");
  else {
    const hasQty = lt.inputFields.some((f) => f.name === "quantity");
    if (!hasQty) reasons.push("Champ quantité introuvable dans Erplain");
    const tcF = lt.inputFields.find((f) => f.name === "tax_codes");
    const tu = tcF ? unwrap(tcF.type) : null;
    const tt = tu?.list && tu.kind === "INPUT_OBJECT" && tu.name ? schema.types[tu.name] : null;
    const taxOk = !!tt?.inputFields.some((f) => f.name === "id");
    const taxLabel = !!tt?.inputFields.some((f) => f.name === "label");
    const rows: Record<string, unknown>[] = [];
    for (const l of o.lines) {
      const v = refField(lt, "variant", schema.types, l.variant_id);
      if (!v) { reasons.push("Champ produit introuvable dans Erplain"); break; }
      const row: Record<string, unknown> = { ...v, quantity: l.quantity };
      if (l.price && lt.inputFields.some((f) => f.name === "price" && unwrap(f.type).kind === "SCALAR")) {
        row.price = l.price.price;
        if (l.price.discount && ["discount", "discount_type"].every((n) => lt.inputFields.some((f) => f.name === n))) { row.discount = l.price.discount; row.discount_type = "percentage"; }
      }
      if (taxOk && l.taxCodes?.length) row.tax_codes = l.taxCodes.map((c) => ({ id: c.id, ...(taxLabel && c.label ? { label: c.label } : {}) }));
      rows.push(row);
    }
    const set = new Set(rows[0] ? Object.keys(rows[0]) : []);
    const missing = lt.inputFields.filter((f) => unwrap(f.type).required && !set.has(f.name)).map((f) => f.name);
    if (missing.length) reasons.push(`Champs de ligne obligatoires non gérés : ${missing.join(", ")}`);
    input.line_items = rows;
  }
  // Order date = the day it is created (YYYY-MM-DD): an undated order is hard to find in Erplain's lists.
  if (o.date && /^\d{4}-\d{2}-\d{2}$/.test(o.date) && t.inputFields.some((f) => f.name === "dated_at" && unwrap(f.type).kind === "SCALAR")) input.dated_at = o.date;
  if (o.note && t.inputFields.some((f) => f.name === "internal_notes" && unwrap(f.type).kind === "SCALAR")) input.internal_notes = o.note.slice(0, 500);
  const missingTop = t.inputFields.filter((f) => unwrap(f.type).required && !(f.name in input)).map((f) => f.name);
  if (missingTop.length) reasons.push(`Champs obligatoires non gérés : ${missingTop.join(", ")}`);
  return reasons.length ? { ok: false, reasons } : { ok: true, input };
}

export const inputTypeNames = (t: InputType | null) => !t ? [] : [...new Set(t.inputFields.map((f) => unwrap(f.type)).filter((u) => u.kind === "INPUT_OBJECT" && u.name).map((u) => u.name as string))];

/** Every account of the app may use the add-in, whatever its role or tab rights: admins, and any account an admin has approved. */
export function canUseAddin(role: { role?: string | null; approved?: boolean | null } | null | undefined): boolean {
  if (!role?.role) return false;
  return role.role === "admin" || role.approved === true;
}
