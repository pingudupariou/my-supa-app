import { assertEquals } from "jsr:@std/assert";
import { claimSubmission } from "./submission.ts";

function mockStore(initial: any = null) {
  let stored = initial;
  const admin = { from: () => ({
    insert: (value: any) => ({ select: () => ({ maybeSingle: async () => {
      if (stored) return { data: null, error: { code: "23505" } };
      stored = { ...value, id: "submission-1" };
      return { data: { id: stored.id }, error: null };
    } }) }),
    update: (value: any) => ({ eq: (_key: string, expected: any) => ({ in: (_field: string, statuses: string[]) => ({ select: () => ({ maybeSingle: async () => {
      if (!stored || stored.idempotency_key !== expected || !statuses.includes(stored.status)) return { data: null, error: null };
      stored = { ...stored, ...value };
      return { data: { id: stored.id }, error: null };
    } }) }) }) }),
  }) };
  return { admin, read: () => stored };
}
const row = { idempotency_key: "v7|l1|34226567:1,34247095:1", quantity: 2 };

Deno.test("simultaneous transfers of the same OF claim only one sender", async () => {
  const store = mockStore();
  const claims = await Promise.all([claimSubmission(store.admin, row, "sending"), claimSubmission(store.admin, row, "sending")]);
  assertEquals(claims.filter(Boolean).length, 1);
  assertEquals(store.read().status, "sending");
});

Deno.test("a simulation cannot overwrite a sending, created or uncertain OF", async () => {
  for (const status of ["sending", "created", "unknown"]) {
    const initial = { ...row, id: "existing", status, app_reference: "APPOF00633" };
    const store = mockStore(initial);
    assertEquals(await claimSubmission(store.admin, { ...row, quantity: 8 }, "prepared"), null);
    assertEquals(store.read(), initial);
  }
});

Deno.test("two transfers from a prepared simulation still have a single winner", async () => {
  const store = mockStore({ ...row, id: "existing", status: "prepared" });
  const claims = await Promise.all([claimSubmission(store.admin, row, "sending"), claimSubmission(store.admin, row, "sending")]);
  assertEquals(claims.filter(Boolean).length, 1);
});

Deno.test("a confirmed failed send may be retried", async () => {
  const store = mockStore({ ...row, id: "existing", status: "failed" });
  assertEquals(await claimSubmission(store.admin, row, "sending"), "existing");
  assertEquals(store.read().status, "sending");
});