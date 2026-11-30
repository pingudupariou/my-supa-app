import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { canRemoveSalesHistory, currencyCode, salesDateFilter, salesSync, salesSyncWindow, toRows } from "./sales.ts";

Deno.test("An unpaid invoice linked to an order keeps its full Erplain HT total", () => {
  const { doc, lines } = toRows({
    id: 42,
    label: "FA-TEST",
    status: "unpaid",
    dated_at: "2026-11-26",
    total_without_tax: 108,
    total: 129.6,
    total_taxes: 21.6,
    customer: { id: 7, company_name: "Client test" },
    order: { id: 99, label: "BC-TEST" },
    line_items: [
      { id: 1, quantity: 2, total_without_tax: 100, variant: { id: 11, sku: "PRODUIT" } },
      { id: 2, type: "shipping", total_without_tax: 20, label: "Livraison" },
    ],
  }, "invoice", "00000000-0000-0000-0000-000000000000");

  assertEquals(doc.counted, true);
  assertEquals(doc.order_id, "99");
  assertEquals(doc.total_ht, 108);
  assertEquals(lines.reduce((sum: number, line: any) => sum + line.amount_ht, 0), 108);
});

Deno.test("A pending credit note is deducted and a cancelled invoice is excluded", () => {
  const credit = toRows({ id: 8, status: "pending", total_without_tax: 25, line_items: [{ id: 1, quantity: 1, total_without_tax: 25 }] }, "credit_note", "run");
  assertEquals(credit.doc.counted, true);
  assertEquals(credit.doc.total_ht, -25);
  assertEquals(credit.lines[0].amount_ht, -25);

  const cancelled = toRows({ id: 9, status: "cancelled", total_without_tax: 50, line_items: [] }, "invoice", "run");
  assertEquals(cancelled.doc.counted, false);
});

Deno.test("Invoice currency and its own rate are kept, never replaced by today's rate", () => {
  const { doc } = toRows({ id: 1, currency: { iso: 'USD' }, exchange_rate: 1.16, total_without_tax: 116 }, 'invoice', 'run');
  assertEquals(doc.currency, 'USD');
  assertEquals(doc.exchange_rate, 1.16);
  assertEquals(doc.total_ht, 116);
});

Deno.test("Credit notes retain explicit original invoice IDs for cancellation matching", () => {
  const { doc } = toRows({ id: 132430, total_without_tax: 19983, invoices: { data: [{ id: 550533 }] } }, 'credit_note', 'run');
  assertEquals(doc.original_invoice_ids, ['invoice:550533']);
  assertEquals(doc.total_ht, -19983);
});

Deno.test("Unknown currency is not inferred from the customer's country", () => {
  assertEquals(currencyCode({ name: 'Dollar américain' }), null);
  assertEquals(currencyCode({ iso_code: 'eur' }), 'EUR');
  assertEquals(currencyCode({ label: 'USD - Dollar' }), 'USD');
});

Deno.test("Missing sales start on the last successfully covered day through today", () => {
  assertEquals(salesSyncWindow({ status: "success", started_at: "2026-11-26T13:22:28Z" }, new Date("2026-11-30T07:09:00Z")), { mode: "recent", from: "2026-11-26", to: "2026-11-30" });
});

Deno.test("An incremental checkpoint uses its covered day rather than its finish date", () => {
  assertEquals(salesSyncWindow({ status: "success", started_at: "2026-11-29T23:59:00Z", finished_at: "2026-11-30T00:05:00Z", schema: { sync: { to: "2026-11-29" } } }, new Date("2026-11-30T07:09:00Z")).from, "2026-11-29");
});

Deno.test("Incomplete sales reads cannot establish a coverage checkpoint", () => {
  assertEquals(salesSyncWindow({ status: "warning", started_at: "2026-11-30T06:00:00Z" }, new Date("2026-11-30T07:09:00Z")), { mode: "full", from: null, to: "2026-11-30" });
});

Deno.test("Sales filter includes the checkpoint day and all of today but not tomorrow", () => {
  assertEquals(salesDateFilter("2026-11-26", "2026-11-30"), ', where: { AND: [{ column: DATED_AT, operator: GTE, value: "2026-11-26" }, { column: DATED_AT, operator: LT, value: "2026-12-01" }] }');
});

Deno.test("Filtered sales reads never remove invoices from older periods", () => {
  assertEquals(canRemoveSalesHistory("recent", 82, 82, 82), false);
  assertEquals(canRemoveSalesHistory("recent", 0, 0, 0), false);
});

Deno.test("Full history cleanup requires both read and stored counts to match Erplain", () => {
  assertEquals(canRemoveSalesHistory("full", 7058, 7058, 7058), true);
  assertEquals(canRemoveSalesHistory("full", 4020, 7058, 4020), false);
});

function salesFixture() {
  const fields = ["id", "status", "dated_at", "total_without_tax"].map((name) => ({ name, type: { kind: "SCALAR", name: "String" } }));
  const tables: Record<string, any[]> = {
    erplain_sales_sync_runs: [{ id: "previous", status: "success", started_at: "2000-01-01T00:00:00Z" }],
    erplain_sales_documents: [{ id: "invoice:old", doc_type: "invoice", run_id: "previous", total_ht: 100 }],
    erplain_sales_lines: [], erplain_sales_customers: [],
    erplain_schema_cache: [
      { type_name: "Query", data: { fields: ["Invoices", "CreditNotes"].map((name) => ({ name, type: { kind: "OBJECT", name: "Paginator" } })) } },
      { type_name: "Paginator", data: { fields: [{ name: "data", type: { kind: "OBJECT", name: "Document" } }] } },
      { type_name: "Document", data: { fields } },
      { type_name: "SQLOperator", data: { enumValues: [{ name: "GTE" }, { name: "LT" }] } },
      ...["Invoices", "CreditNotes"].flatMap((root) => [
        { type_name: `Query${root}WhereColumn`, data: { enumValues: [{ name: "DATED_AT" }] } },
        { type_name: `Query${root}OrderByColumn`, data: { enumValues: [{ name: "ID" }] } },
      ]),
    ],
  };
  let fullDeletes = 0;
  const admin = {
    rpc: () => Promise.resolve({ error: null }),
    from(table: string) {
      let operation = "select", payload: any, head = false, one = false, limit = Infinity;
      const filters: ((r: any) => boolean)[] = [];
      const query: any = {
        select(_columns: string, options?: any) { head = options?.head ?? false; return query; },
        eq(key: string, value: any) { filters.push((r) => r[key] === value); return query; },
        neq(key: string, value: any) { filters.push((r) => r[key] !== value); return query; },
        in(key: string, values: any[]) { filters.push((r) => values.includes(r[key])); return query; },
        order() { return query; }, limit(n: number) { limit = n; return query; },
        maybeSingle() { one = true; return query; }, single() { one = true; return query; },
        insert(p: any) { operation = "insert"; payload = p; return query; },
        upsert(p: any) { operation = "upsert"; payload = Array.isArray(p) ? p : [p]; return query; },
        update(p: any) { operation = "update"; payload = p; return query; },
        delete() { operation = "delete"; return query; },
        then(resolve: any, reject: any) {
          let rows = tables[table].filter((r) => filters.every((f) => f(r)));
          if (operation === "insert") {
            rows = [{ id: "current", status: "running", phase: "invoices", page: 1, totals: {}, errors: [], started_at: new Date().toISOString(), updated_at: new Date().toISOString(), ...payload }];
            tables[table].push(...rows);
          } else if (operation === "update") rows.forEach((r) => Object.assign(r, payload));
          else if (operation === "upsert") {
            for (const row of payload) {
              const existing = tables[table].find((r) => (r.id ?? r.type_name ?? r.customer_id) === (row.id ?? row.type_name ?? row.customer_id));
              if (existing) Object.assign(existing, row); else tables[table].push({ ...row });
            }
          } else if (operation === "delete") {
            if (table === "erplain_sales_documents") fullDeletes++;
            tables[table] = tables[table].filter((r) => !rows.includes(r));
          }
          return Promise.resolve({ data: head ? null : one ? rows[0] ?? null : rows.slice(0, limit), count: rows.length, error: null }).then(resolve, reject);
        },
      };
      return query;
    },
  };
  return { admin, tables, fullDeletes: () => fullDeletes };
}

Deno.test("Incremental sales read imports invoices and credits, preserves history, and resumes without duplicates", async () => {
  const fixture = salesFixture();
  const queries: string[] = [];
  let interruptCredit = true;
  const gql = async (_label: string, query: string) => {
    queries.push(query);
    const root = query.includes("CreditNotes(") ? "CreditNotes" : "Invoices";
    if (root === "CreditNotes" && interruptCredit) return { data: null, timeout: true, errors: [], complexity: false, httpStatus: null };
    return { data: { [root]: { paginatorInfo: { hasMorePages: false, total: 1 }, data: [{ id: 42, status: "unpaid", dated_at: "2000-01-02", total_without_tax: root === "Invoices" ? 108 : 25 }] } }, errors: [], timeout: false, complexity: false, httpStatus: 200 };
  };
  const first = await salesSync(fixture.admin, gql, "user", false, Date.now() + 110000, "recent");
  assertEquals(first.status, "running");
  assertEquals(first.phase, "credit_notes");
  const savedWindow = { ...first.schema.sync };
  interruptCredit = false;
  const completed = await salesSync(fixture.admin, gql, "user", false, Date.now() + 110000, "recent");
  assertEquals(completed.status, "success");
  assertEquals(completed.schema.sync, savedWindow);
  assertEquals(queries.filter((q) => q.includes("Invoices(")).length, 1);
  assertEquals(queries.every((q) => q.includes(salesDateFilter(savedWindow.from, savedWindow.to))), true);
  assertEquals(fixture.tables.erplain_sales_documents.map((r) => [r.id, r.total_ht]), [["invoice:old", 100], ["invoice:42", 108], ["credit_note:42", -25]]);
  assertEquals(fixture.fullDeletes(), 0);
});
