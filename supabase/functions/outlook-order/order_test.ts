import { assertEquals } from "jsr:@std/assert";
import { canUseAddin, linePrice, lineTaxCodes, submissionSlot, buildOrderInput, customerFromEmail, ORDER_STATUS, matchLines, mergeLines, messageKey, type OrderSchema } from "./order.ts";

const catalog = [
  { variant_id: "10", sku: "CCD-EVO_12", ean: "0376012345678", label: "CCD EVO 12" },
  { variant_id: "11", sku: "PW11TX", ean: null, label: "Galets", erplain_active: false },
  { variant_id: null, sku: "NEW_27", ean: null, label: "Nouveauté" },
  { variant_id: "20", sku: "DUP", ean: null, label: "A" }, { variant_id: "21", sku: "dup", ean: null, label: "B" },
];
const line = (reference: string | null, quantity: number | null, ean: string | null = null) => ({ reference, ean, description: null, quantity });

Deno.test("EAN wins over SKU and keeps leading zeros", () => {
  const [m] = matchLines([line("PW11TX", 3, "0376012345678")], catalog);
  assertEquals([m.match, m.variant_id, m.quantity], ["ean", "10", 3]);
});
Deno.test("SKU matches exactly after normalisation, never approximately", () => {
  assertEquals(matchLines([line("ccd evo 12", 2)], catalog)[0].variant_id, "10");
  assertEquals(matchLines([line("CCD-EVO_1", 2)], catalog)[0].match, "none");
});
Deno.test("ambiguous, unknown-in-Erplain and inactive references are flagged, not guessed", () => {
  const r = matchLines([line("DUP", 1), line("NEW_27", 1), line("PW11TX", 1)], catalog);
  assertEquals(r.map((x) => x.match), ["ambiguous", "not_in_erplain", "sku"]);
  assertEquals(r[0].variant_id, null);
  assertEquals(r[2].issues, ["Produit inactif dans Erplain"]);
});
Deno.test("missing or fractional quantity is never defaulted", () => {
  assertEquals(matchLines([line("CCD-EVO_12", null), line("CCD-EVO_12", 1.5), line("CCD-EVO_12", 0)], catalog).map((x) => x.quantity), [null, null, null]);
});

const crm = [
  { erplain_customer_id: "5", company_name: "Summit", contact_email: "achat@summit.com", contacts: [{ email: "Lea@Summit.com" }] },
  { erplain_customer_id: "6", company_name: "Autre", contact_email: "x@autre.fr", contacts: [{ email: "shared@grp.com" }] },
  { erplain_customer_id: "7", company_name: "Groupe", contact_email: "shared@grp.com", contacts: null },
  { erplain_customer_id: null, company_name: "Sans lien", contact_email: "solo@nolink.fr", contacts: [] },
];
Deno.test("customer is recognised by exact sender e-mail only", () => {
  assertEquals(customerFromEmail("lea@summit.com", crm), { customer_id: "5", name: "Summit" });
  assertEquals(customerFromEmail("bob@summit.com", crm), null); // same domain is not a match
  assertEquals(customerFromEmail("shared@grp.com", crm), null); // two Erplain customers
  assertEquals(customerFromEmail("solo@nolink.fr", crm), null); // CRM record not linked to Erplain
});

Deno.test("one e-mail gives one key; duplicate lines are summed", () => {
  assertEquals(messageKey("<a@b>", "ITEM"), "<a@b>");
  assertEquals(messageKey("", "ITEM"), "ITEM");
  assertEquals(messageKey(null, " "), null);
  assertEquals(mergeLines([{ variant_id: "1", quantity: 2 }, { variant_id: "1", quantity: 3 }]), [{ variant_id: "1", quantity: 5 }]);
});

const S = (name: string) => ({ kind: "SCALAR", name, ofType: null });
const IN = (name: string) => ({ kind: "INPUT_OBJECT", name, ofType: null });
const NN = (t: any) => ({ kind: "NON_NULL", name: null, ofType: t });
const schema = (extraLine: any[] = [], extraTop: any[] = []): OrderSchema => ({
  statusValues: ["active", "unpublished", "pending_validation"],
  order: { name: "OrderInput", inputFields: [{ name: "customer", type: IN("EntityIDInput") }, { name: "status", type: { kind: "ENUM", name: "OrderStatus", ofType: null } },
    { name: "line_items", type: { kind: "LIST", name: null, ofType: IN("LineItemInput") } }, { name: "internal_notes", type: S("String") }, ...extraTop] },
  types: { EntityIDInput: { name: "EntityIDInput", inputFields: [{ name: "id", type: NN(S("ID")) }] },
    LineItemInput: { name: "LineItemInput", inputFields: [{ name: "variant", type: IN("EntityIDInput") }, { name: "quantity", type: S("Float") }, { name: "unit_price", type: S("Float") }, ...extraLine] } },
});
const order = { customerId: "5", lines: [{ variant_id: "10", quantity: 4 }], note: "Outlook" };

Deno.test("order awaits validation with references and quantities only, never a price", () => {
  const r = buildOrderInput(schema(), order);
  assertEquals(r, { ok: true, input: { customer: { id: "5" }, status: ORDER_STATUS, line_items: [{ variant: { id: "10" }, quantity: 4 }], internal_notes: "Outlook" } });
});
Deno.test("scalar id fields are used when Erplain declares them", () => {
  const s = schema();
  s.order!.inputFields[0] = { name: "customer_id", type: S("ID") };
  s.types.LineItemInput.inputFields[0] = { name: "variant_id", type: S("ID") };
  const r = buildOrderInput(s, order);
  assertEquals(r.ok && r.input.customer_id, "5");
  assertEquals(r.ok && (r.input.line_items as any[])[0], { variant_id: "10", quantity: 4 });
});
Deno.test("creation is refused when the draft status or a required field is not handled", () => {
  const noDraft = schema(); noDraft.statusValues = ["active"];
  assertEquals(buildOrderInput(noDraft, order).ok, false);
  const r = buildOrderInput(schema([{ name: "tax_code", type: NN(S("ID")) }], [{ name: "currency", type: NN(S("String")) }]), order);
  assertEquals(r, { ok: false, reasons: ["Champs de ligne obligatoires non gérés : tax_code", "Champs obligatoires non gérés : currency"] });
  assertEquals(buildOrderInput({ order: null, types: {}, statusValues: [] }, order).ok, false);
  assertEquals(buildOrderInput(schema(), { ...order, lines: [] }).ok, false);
});
Deno.test("the order carries the customer's own Erplain currency, and is refused without it", () => {
  const s = schema([], [{ name: "currency", type: IN("CurrencyInput") }]);
  s.types.CurrencyInput = { name: "CurrencyInput", inputFields: [{ name: "id", type: S("ID") }, { name: "label", type: NN(S("String")) }, { name: "exchange_rate", type: S("Float") }] };
  const r = buildOrderInput(s, { ...order, currency: { id: "3", label: "USD" } });
  assertEquals(r.ok && r.input.currency, { id: "3", label: "USD" });
  assertEquals(buildOrderInput(s, order), { ok: false, reasons: ["Ce client n'a pas de devise dans Erplain : renseignez-la sur sa fiche client"] });
});
Deno.test("the order carries the customer's own Erplain price level, and is refused without it", () => {
  const s = schema([], [{ name: "price_level", type: IN("PriceLevelInput") }]);
  s.types.PriceLevelInput = { name: "PriceLevelInput", inputFields: [{ name: "id", type: S("ID") }, { name: "label", type: S("String") }] };
  const r = buildOrderInput(s, { ...order, priceLevel: { id: "7", label: "Distributeur" } });
  assertEquals(r.ok && r.input.price_level, { id: "7", label: "Distributeur" });
  assertEquals(buildOrderInput(s, order), { ok: false, reasons: ["Ce client n'a pas de tarif (niveau de prix) dans Erplain : renseignez-le sur sa fiche client"] });
});
Deno.test("the order is dated the day it is created when Erplain declares the date field", () => {
  const s = schema([], [{ name: "dated_at", type: S("Date") }]);
  const r = buildOrderInput(s, { ...order, date: "2026-12-16" });
  assertEquals(r.ok && r.input.dated_at, "2026-12-16");
  const none = buildOrderInput(schema(), { ...order, date: "2026-12-16" });
  assertEquals(none.ok && "dated_at" in none.input, false);
});
Deno.test("orders are created awaiting validation, never active", () => {
  assertEquals(ORDER_STATUS, "pending_validation");
});
Deno.test("one e-mail can give several orders, but a send in flight holds it", () => {
  const now = Date.parse("2026-12-16T15:40:00Z");
  assertEquals(submissionSlot("m", [], now), { key: "m", inFlight: false });
  assertEquals(submissionSlot("m", [{ message_key: "m", status: "created" }], now), { key: "m#2", inFlight: false });
  // a refused send keeps its slot: it is retaken, not skipped
  assertEquals(submissionSlot("m", [{ message_key: "m", status: "created" }, { message_key: "m#2", status: "failed" }], now).key, "m#2");
  assertEquals(submissionSlot("m", [{ message_key: "m", status: "created" }, { message_key: "m#2", status: "unknown" }], now).key, "m#3");
  assertEquals(submissionSlot("m", [{ message_key: "m", status: "sending", updated_at: "2026-12-16T15:39:30Z" }], now).inFlight, true);
  assertEquals(submissionSlot("m", [{ message_key: "m", status: "sending", updated_at: "2026-12-16T15:00:00Z" }], now), { key: "m#2", inFlight: false });
});
Deno.test("the only price sent is the one Erplain computes for the customer; a missing price is never invented", () => {
  assertEquals(linePrice({ amount: 40, discounted_amount: 40 }), { price: 40, net: 40 });
  assertEquals(linePrice({ amount: 40, discounted_amount: 36 }), { price: 40, discount: 10, net: 36 });
  assertEquals(linePrice({ amount: 0 }), null);
  assertEquals(linePrice(null), null);
  const s = schema([{ name: "price", type: S("Float") }, { name: "discount", type: S("Float") }, { name: "discount_type", type: { kind: "ENUM", name: "DiscountType", ofType: null } }]);
  const r = buildOrderInput(s, { customerId: "5", lines: [{ variant_id: "10", quantity: 4, price: linePrice({ amount: 40, discounted_amount: 36 }) }, { variant_id: "11", quantity: 1, price: null }] });
  assertEquals(r.ok && r.input.line_items, [{ variant: { id: "10" }, quantity: 4, price: 40, discount: 10, discount_type: "percentage" }, { variant: { id: "11" }, quantity: 1 }]);
});
Deno.test("VAT comes from the customer's Erplain tax codes, else the product's; an untaxed product gets none", () => {
  const fr = [{ id: 1, label: "TVA 20%" }], exo = [{ id: 9, label: "Export 0%" }];
  assertEquals(lineTaxCodes(exo, { charge_tax: true, tax_codes: fr }), [{ id: "9", label: "Export 0%" }]);
  assertEquals(lineTaxCodes([], { charge_tax: true, tax_codes: fr }), [{ id: "1", label: "TVA 20%" }]);
  assertEquals(lineTaxCodes(null, { charge_tax: false, tax_codes: fr }), []);
  const s = schema([{ name: "tax_codes", type: { kind: "LIST", name: null, ofType: IN("TaxCodeInput") } }], [{ name: "tax_type", type: { kind: "ENUM", name: "TaxType", ofType: null } }]);
  s.types.TaxCodeInput = { name: "TaxCodeInput", inputFields: [{ name: "id", type: S("ID") }, { name: "label", type: S("String") }] };
  s.taxTypes = ["exclusive", "inclusive"];
  const r = buildOrderInput(s, { customerId: "5", taxType: "exclusive", lines: [{ variant_id: "10", quantity: 4, taxCodes: lineTaxCodes(exo, null) }, { variant_id: "11", quantity: 1, taxCodes: [] }] });
  assertEquals(r.ok && r.input.line_items, [{ variant: { id: "10" }, quantity: 4, tax_codes: [{ id: "9", label: "Export 0%" }] }, { variant: { id: "11" }, quantity: 1 }]);
  assertEquals(r.ok && r.input.tax_type, "exclusive");
  // A tax mode Erplain does not list is never sent.
  const u = buildOrderInput(s, { customerId: "5", taxType: "autre", lines: [{ variant_id: "10", quantity: 4 }] });
  assertEquals(u.ok && "tax_type" in u.input, false);
});

Deno.test("any approved account can use the add-in whatever its role; an unapproved or unknown account cannot", () => {
  assertEquals(canUseAddin({ role: "admin", approved: false }), true);
  assertEquals(canUseAddin({ role: "commercial", approved: true }), true);
  assertEquals(canUseAddin({ role: "atelier", approved: true }), true);
  assertEquals(canUseAddin({ role: "commercial", approved: false }), false);
  assertEquals(canUseAddin(null), false);
});
