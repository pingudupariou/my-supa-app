// Never overwrite a sending/created/unknown submission via upsert.
// The unique key plus a conditional status update gives one sender per proposal.
export async function claimSubmission(admin: any, row: any, status: "prepared" | "sending") {
  const value = { ...row, status };
  const inserted = await admin.from("erplain_mo_submissions").insert(value).select("id").maybeSingle();
  if (!inserted.error) return inserted.data?.id ?? null;
  if (inserted.error.code !== "23505") throw new Error(inserted.error.message);
  const updated = await admin.from("erplain_mo_submissions").update(value)
    .eq("idempotency_key", row.idempotency_key).in("status", ["prepared", "failed"])
    .select("id").maybeSingle();
  if (updated.error) throw new Error(updated.error.message);
  return updated.data?.id ?? null;
}