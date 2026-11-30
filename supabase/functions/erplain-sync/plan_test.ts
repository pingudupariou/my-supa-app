import { assertEquals } from "jsr:@std/assert";
import { attachSubmissionCoverage, computePlan } from "./plan.ts";
const data = {
  lines: [{ line_id: 1, order_id: 1, order_status: "active", variant_id: 7, location_id: 1, quantity: 1, shipped_quantity: 0, reserved_quantity: 0 }],
  stocks: [{ variant_id: 7, location_id: 1, on_hand: 0, reserved: 0, available: 0 }, { variant_id: 7, location_id: 2, on_hand: 5, reserved: 0, available: 5 }],
  mos: [], boms: [], routings: [],
};
Deno.test("only checked locations count as stock", () => {
  const p = computePlan(data, { stockLocationIds: [1] }).proposals[0];
  assertEquals(p.to_build, 1);
  assertEquals(p.stock_elsewhere.length, 1);
});
Deno.test("checking another location uses its stock", () => {
  assertEquals(computePlan(data, { stockLocationIds: [1, 2] }).proposals[0].to_build, 0);
});

const submitted = (status = "completed") => ({
  status: "created", erplain_mo_id: 106900, app_reference: "APPOF00604", erplain_status: status,
  variant_id: 7, location_id: 1, quantity: 3, order_line_item_ids: [34218763, 34226567, 34247095],
  erplain_snapshot: { status, quantity: 3, actually_produced: status === "completed" ? 3 : 0, remaining_to_produce: status === "completed" ? 0 : 3 },
  payload: { _coverage: [34218763, 34226567, 34247095].map((line_id) => ({ line_id, to_cover: 1, remaining: 1 })) },
});
const submittedLines = [34218763, 34226567, 34247095].map((line_id) => ({ ...data.lines[0], line_id }));

Deno.test("APPOF00604 completed: changing from three lines to two never recreates their two units", () => {
  const mos = attachSubmissionCoverage([], [submitted()]);
  const p = computePlan({ ...data, lines: submittedLines.slice(1), mos }, { selectedLineIds: [34226567, 34247095], stockLocationIds: [1] }).proposals[0];
  assertEquals(p.to_build, 0);
  assertEquals(p.mo_completed, 2);
  assertEquals(p.free_line_ids, []);
  assertEquals(p.status, "covered");
});

Deno.test("completed units are not added to stock or allocated twice to a new order", () => {
  const stocks = [{ ...data.stocks[0], on_hand: 1, available: 1 }];
  const lines = [{ ...data.lines[0], line_id: 34218763 }, { ...data.lines[0], line_id: 99 }];
  const p = computePlan({ ...data, stocks, lines, mos: attachSubmissionCoverage([], [submitted()]) }).proposals[0];
  assertEquals(p.usable, 1);
  assertEquals(p.mo_completed, 0);
  assertEquals(p.to_build, 1);
  assertEquals(p.free_line_ids, [99]);
});

Deno.test("a new line remains uncovered by completed production for another line", () => {
  const p = computePlan({ ...data, lines: [{ ...data.lines[0], line_id: 99 }], mos: attachSubmissionCoverage([], [submitted()]) }).proposals[0];
  assertEquals(p.to_build, 1);
  assertEquals(p.mo_completed, 0);
});

Deno.test("a quantity increase only manufactures the extra unit", () => {
  const p = computePlan({ ...data, lines: [{ ...submittedLines[1], quantity: 2 }], mos: attachSubmissionCoverage([], [submitted()]) }).proposals[0];
  assertEquals(p.to_build, 1);
  assertEquals(p.coverage[0].completed_covered, 1);
});

Deno.test("shipped completed units no longer guard the outstanding quantity", () => {
  const s = { ...submitted(), quantity: 2, order_line_item_ids: [1], erplain_snapshot: { status: "completed", quantity: 2, actually_produced: 2 }, payload: { _coverage: [{ line_id: 1, to_cover: 2, remaining: 4 }] } };
  const p = computePlan({ ...data, lines: [{ ...data.lines[0], quantity: 4, shipped_quantity: 2 }], mos: attachSubmissionCoverage([], [s]) }).proposals[0];
  assertEquals(p.to_build, 2);
  assertEquals(p.mo_completed, 0);
});

Deno.test("created draft missing from the local cache still covers its linked lines", () => {
  const p = computePlan({ ...data, lines: submittedLines.slice(1), mos: attachSubmissionCoverage([], [submitted("draft")]) }).proposals[0];
  assertEquals(p.to_build, 0);
  assertEquals(p.mo_linked, 2);
});

Deno.test("fresh native links retain the persisted per-line quantity caps", () => {
  const s = submitted("draft");
  const mos = attachSubmissionCoverage([{ id: s.erplain_mo_id, status: "draft", remaining_to_produce: 3, order_line_item_ids: s.order_line_item_ids }], [s]);
  const p = computePlan({ ...data, lines: [{ ...submittedLines[0], quantity: 3 }], mos }).proposals[0];
  assertEquals(p.mo_linked, 1);
  assertEquals(p.to_build, 2);
});

Deno.test("multiple open MOs on one line cover their combined quantity", () => {
  const mos = [10, 11].map((id) => ({ id, status: "draft", variant_id: 7, location_id: 1, remaining_to_produce: 1, order_line_item_ids: [1], line_alloc: { 1: 1 } }));
  const p = computePlan({ ...data, lines: [{ ...data.lines[0], quantity: 2 }], mos }).proposals[0];
  assertEquals(p.mo_linked, 2);
  assertEquals(p.to_build, 0);
});

Deno.test("confirmed cancellation and deletion release only their own allocations", () => {
  for (const s of [{ ...submitted(), status: "cancelled" }, { ...submitted(), deleted_at: "2026-11-30" }]) {
    const p = computePlan({ ...data, lines: [submittedLines[1]], mos: attachSubmissionCoverage([], [s]) }).proposals[0];
    assertEquals(p.to_build, 1);
  }
});
