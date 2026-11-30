// Erplain connection, schema reading, read-only data sync and workshop plan.
// The only mutation ever sent is CreateManufacturingOrder, and only when the server secret
// ERPLAIN_ALLOW_WRITE is "true" and the admin explicitly confirms. Otherwise it is a dry run.
import { createClient } from "npm:@supabase/supabase-js@2";
import { DATASETS, FILTER_TYPES, makeGql, pageQuery, whereColumns, ordersWithCustomer } from "./erplain.ts";
import { attachSubmissionCoverage, computePlan, moPayload } from "./plan.ts";
import { claimSubmission } from "./submission.ts";
import { costflowPreview, costflowCatalog, costflowVariant, costByMethod } from "./costflow.ts";
import { salesSync } from "./sales.ts";
import { readPipeOrders } from "./pipe.ts";

const DEFAULT_ENDPOINT = "https://api.erplain.app/graphql";

async function loadAll(admin: any, table: string) {
  const out: any[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await admin.from(table).select("*").range(from, from + 999);
    if (error) throw new Error(`${table}: ${error.message}`);
    out.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

async function loadPlanData(admin: any) {
  const [lines, stocks, mos, boms, routings] = await Promise.all(
    ["erplain_order_lines", "erplain_stock_levels", "erplain_manufacturing_orders", "erplain_boms", "erplain_routings"].map((t) => loadAll(admin, t)));
  // Attach app-side line links to app-created MOs (sent without native order link).
  const subs = await loadAll(admin, "erplain_mo_submissions");
  return { lines, stocks, mos: attachSubmissionCoverage(mos, subs), boms, routings };
}

async function handleData(action: string, body: any, admin: any, token: string, userId: string): Promise<Response> {
  const t0 = Date.now();
  const steps: any[] = [];
  const { data: rootRow } = await admin.from("erplain_schema_cache").select("data").eq("type_name", "__root").maybeSingle();
  const endpoint = rootRow?.data?.endpoint ?? DEFAULT_ENDPOINT;
  const gql = makeGql(token, endpoint, t0 + 105000, (s) => steps.push(s));

  if (action === "plan") {
    const data = await loadPlanData(admin);
    const { data: run } = await admin.from("erplain_sync_runs").select("*").order("started_at", { ascending: false }).limit(1).maybeSingle();
    const { data: subs } = await admin.from("erplain_mo_submissions").select("*").order("created_at", { ascending: false });
    const { data: settings } = await admin.from("erplain_mo_settings").select("reference_prefix").eq("id", 1).maybeSingle();
    const plan = computePlan(data, { includePending: !!body.includePending, selectedLineIds: Array.isArray(body.selectedLineIds) ? body.selectedLineIds : null, stockLocationIds: Array.isArray(body.stockLocationIds) ? body.stockLocationIds.map(Number).filter(Number.isFinite) : null, openLinesOnly: body.compute === false });
    return json({ status: "success", lastRun: run, ...plan, submissions: subs ?? [], referencePrefix: settings?.reference_prefix ?? "NOV-OF-",
      stocks: data.stocks.map((s: any) => ({ variant_id: s.variant_id, location_id: s.location_id, location_label: s.location_label, on_hand: s.on_hand, available: s.available, reserved: s.reserved, incoming: s.incoming, synced_at: s.synced_at })),
      writeEnabled: Deno.env.get("ERPLAIN_ALLOW_WRITE") === "true",
      counts: { lines: data.lines.length, stocks: data.stocks.length, mos: data.mos.length, boms: data.boms.length, routings: data.routings.length } });
  }

  if (action === "sync") {
    // Resume the last unfinished run, or start a new one.
    // mode: which datasets to read (saves time). quick = orders, stocks, MOs (before sending OFs).
    const MODES: Record<string, string[]> = { recent: ["orders", "stocks", "mos"], quick: ["orders", "stocks", "mos"], orders_mos: ["orders", "mos"], mos: ["mos"], stocks: ["stocks"], bom: ["boms", "routings"] };
    const mode: string | null = body.quick === true ? "quick" : MODES[body.mode] ? body.mode : null;
    const list = mode ? DATASETS.map((d, i) => (MODES[mode].includes(d.key) ? i : -1)).filter((i) => i >= 0) : DATASETS.map((_, i) => i);
    let q = admin.from("erplain_sync_runs").select("*").eq("status", "running");
    q = mode ? q.eq("cursor->>mode", mode) : q.is("cursor->>mode", null).is("cursor->>quick", null);
    let { data: run } = await q.order("started_at", { ascending: false }).limit(1).maybeSingle();
    if (body.restart && run) { await admin.from("erplain_sync_runs").update({ status: "abandoned", finished_at: new Date().toISOString() }).eq("id", run.id); run = null; }
    if (!run) {
      const c0: any = mode ? { ds: 0, page: 1, mode } : { ds: 0, page: 1 };
      if (mode === "recent") c0.since = await recentSince(admin, body.sinceDays);
      const { data: created, error } = await admin.from("erplain_sync_runs").insert({ cursor: c0, started_by: userId }).select().single();
      if (error) return json({ status: "api_error", message: error.message });
      run = created;
    }
    const cursor = { ...run.cursor };
    const counts = { ...run.counts };
    const notes: string[] = [...(run.notes ?? [])];
    let failure: string | null = null;
    let timedOut = false;

    const limit = list.length;
    const recent: string | null = cursor.since ?? null;
    let ordersDs: any = null; // customer field definition read once per call
    while (cursor.ds < limit) {
      const baseDs = DATASETS[list[cursor.ds]];
      const ds = baseDs.key === 'orders' ? (ordersDs ??= await ordersWithCustomer(admin, gql, baseDs)) : baseDs;
      if (cursor.filter === undefined) {
        const ft = FILTER_TYPES[ds.key];
        const rt = recent ? RECENT_TYPES[ds.key] : undefined;
        if (rt) {
          // Recent read: only records updated since `recent`, every status (to drop closed orders).
          const cols = await whereColumns(admin, gql, rt);
          if (cols === "timeout") { timedOut = true; break; }
          cursor.filter = Array.isArray(cols) && cols.includes("UPDATED_AT") ? `{ column: UPDATED_AT, operator: GTE, value: ${JSON.stringify(recent)} }` : null;
          cursor.partial = !!cursor.filter;
          if (!cursor.filter && ft) { const c2 = await whereColumns(admin, gql, ft.type); cursor.filter = Array.isArray(c2) ? ft.build(c2) : null; }
          notes.push(cursor.partial ? `${ds.root} : seulement les modifications depuis le ${recent}.` : `${ds.root} : filtre date indisponible, lecture complète.`);
        } else if (ft) {
          const cols = await whereColumns(admin, gql, ft.type);
          if (cols === "timeout") { timedOut = true; break; }
          cursor.filter = cols ? ft.build(cols) : null;
          notes.push(cursor.filter ? `${ds.root} : filtre statut appliqué côté Erplain.` : `${ds.root} : colonne STATUS absente du schéma, lecture complète puis filtre local.`);
        } else cursor.filter = null;
      }
      cursor.size = cursor.size ?? ds.size;
      const r = await gql(`${ds.root} page ${cursor.page} (×${cursor.size})`, pageQuery(ds, cursor.filter, cursor.size, cursor.page));
      if (r.timeout) { timedOut = true; break; }
      if (r.complexity && cursor.size > 1) { cursor.size = Math.max(1, Math.floor(cursor.size / 2)); continue; }
      if (r.errors.length && cursor.filter && cursor.page === 1 && !cursor.filterFailed) {
        notes.push(`${ds.root} : filtre statut refusé (${r.errors[0]}), lecture sans filtre.`);
        cursor.filter = null; cursor.filterFailed = true; cursor.partial = false; continue;
      }
      const page = r.data?.[ds.root];
      if (r.errors.length || !page) {
        failure = `${ds.root} page ${cursor.page} : HTTP ${r.httpStatus ?? "n/a"} — ${r.errors.join(" | ") || "réponse vide"}`;
        break;
      }
      let rows = (page.data ?? []).flatMap((item: any) => ds.rows(item, run.id));
      if (cursor.partial && ds.key === "orders") {
        // Partial read: orders that are no longer open are removed, their lines too; lines removed from an open order too.
        const ids = [...new Set((page.data ?? []).map((o: any) => o.id))];
        if (ids.length) {
          const del = await admin.from(ds.table).delete().in("order_id", ids).or(`run_id.is.null,run_id.neq.${run.id}`);
          if (del.error) { failure = `Nettoyage ${ds.table} : ${del.error.message}`; break; }
        }
        rows = rows.filter((x: any) => OPEN_ORDER.includes(x.order_status));
      }
      if (rows.length) {
        const { error } = await admin.from(ds.table).upsert(rows, { onConflict: ds.idCol });
        if (error) { failure = `Enregistrement ${ds.table} : ${error.message}`; break; }
      }
      counts[ds.key] = (counts[ds.key] ?? 0) + (page.data ?? []).length;
      if (ds.key === "orders") counts.order_lines = (counts.order_lines ?? 0) + rows.length;
      if (page.paginatorInfo?.hasMorePages) { cursor.page++; }
      else {
        // Dataset complete: remove rows no longer returned by Erplain (full reads only — a partial read proves nothing).
        if (!cursor.partial) await admin.from(ds.table).delete().or(`run_id.is.null,run_id.neq.${run.id}`);
        // Complete MO read: update the status of every MO sent by the app (deletion confirmed only by a direct read).
        if (ds.key === "mos") { const rec = await reconcileSubmissions(admin, gql, run.id); notes.push(rec); }
        if (ds.key === "stocks") { try { const n = await checkMissingComponentStock(admin, gql, run.id); if (n) notes.push(n); } catch (e) { notes.push(`Relecture du stock des composants impossible : ${(e as Error).message}`); } }
        cursor.ds++; cursor.page = 1; cursor.size = undefined; cursor.filter = undefined; cursor.filterFailed = undefined; cursor.partial = undefined;
      }
      await admin.from("erplain_sync_runs").update({ cursor, counts, notes }).eq("id", run.id);
    }
    const done = cursor.ds >= limit;
    const status = failure ? "failed" : done ? "completed" : "running";
    await admin.from("erplain_sync_runs").update({ cursor, counts, notes, status, error: failure,
      finished_at: done || failure ? new Date().toISOString() : null }).eq("id", run.id);
    return json({ status: failure ? "api_error" : "success", done, timedOut, failure, runId: run.id, counts, notes,
      current: DATASETS[list[cursor.ds]]?.root ?? null, page: cursor.page, steps: steps.slice(-30), durationMs: Date.now() - t0 });
  }

  if (action === "set_prefix") {
    const prefix = String(body.prefix ?? "").trim();
    if (!/^[A-Za-z0-9._\-\/]{1,20}$/.test(prefix)) return json({ status: "blocked", message: "Racine invalide (1 à 20 caractères : lettres, chiffres, - _ . /)." });
    const { error } = await admin.from("erplain_mo_settings").update({ reference_prefix: prefix, updated_at: new Date().toISOString(), updated_by: userId }).eq("id", 1);
    return json(error ? { status: "api_error", message: error.message } : { status: "success", message: `Racine enregistrée : ${prefix}` });
  }
  if (["mo_refresh", "mo_update", "mo_transition"].includes(action)) return await handleMo(action, body, admin, gql, steps);

  // create_mo: re-check everything server-side, never trust the client figures.
  const wanted: string = String(body.key ?? "");
  const confirm = body.confirm === true;
  // Orders, stocks and MOs must all come from one complete run (quick or full) less than 10 min old.
  const { data: lastRun } = await admin.from("erplain_sync_runs").select("*").eq("status", "completed")
    .or("cursor->>mode.is.null,cursor->>mode.eq.quick").is("cursor->>quick", null).order("finished_at", { ascending: false }).limit(1).maybeSingle();
  if (!lastRun || Date.now() - new Date(lastRun.finished_at).getTime() > 10 * 60 * 1000)
    return json({ status: "blocked", message: "Commandes, stocks et OF pas synchronisés ensemble depuis moins de 10 min : lancez « Commandes + stocks + OF » avant l'envoi." });

  // Fresh read of open MOs (duplicate protection against MOs created meanwhile in Erplain).
  const mosDs = DATASETS.find((d) => d.key === "mos");
  if (!mosDs) return json({ status: "blocked", message: "Définition des OF indisponible." });
  const cols = await whereColumns(admin, gql, FILTER_TYPES.mos.type);
  const filter = Array.isArray(cols) ? FILTER_TYPES.mos.build(cols) : null;
  const freshMos: any[] = [];
  for (let page = 1, size = 10; ; ) {
    const r = await gql(`OF actuels page ${page}`, pageQuery(mosDs, filter, size, page));
    if (r.complexity && size > 1) { size = Math.max(1, Math.floor(size / 2)); continue; }
    const pg = r.data?.ManufacturingOrders;
    if (r.timeout || r.errors.length || !pg) return json({ status: "blocked", message: `Relecture des OF impossible : ${r.errors.join(" | ") || "délai dépassé"}`, steps });
    freshMos.push(...(pg.data ?? []).flatMap((m: any) => mosDs.rows(m, lastRun.id)));
    if (!pg.paginatorInfo?.hasMorePages) break;
    page++;
  }
  const data = await loadPlanData(admin);
  data.mos = attachSubmissionCoverage(freshMos, await loadAll(admin, "erplain_mo_submissions"));
  const plan = computePlan(data, { includePending: !!body.includePending, selectedLineIds: Array.isArray(body.selectedLineIds) ? body.selectedLineIds : null, stockLocationIds: Array.isArray(body.stockLocationIds) ? body.stockLocationIds.map(Number).filter(Number.isFinite) : null });
  const p = plan.proposals.find((x: any) => x.idempotency_key === wanted || x.key === body.groupKey);
  if (!p) return json({ status: "blocked", message: "Proposition introuvable après relecture : le besoin a changé ou est couvert." });
  if (p.idempotency_key !== wanted) return json({ status: "blocked", message: "Les lignes de commande concernées ont changé depuis l'affichage. Rechargez le plan." });
  if (!(p.status === "ready" || (p.status === "shortage" && body.allowShortage === true))) return json({ status: "blocked", needs_shortage_approval: p.status === "shortage", components: p.status === "shortage" ? p.components : undefined, message: p.status === "shortage" ? "Stock composants insuffisant d'après la relecture Erplain : validez cet OF malgré le stock pour le créer." : p.status === "covered" ? "Besoin déjà couvert par le stock ou les OF existants." : `Données incomplètes : ${p.issues.join(" ")}` });
  if (Number(body.quantity) !== p.to_build) return json({ status: "blocked", message: `La quantité à fabriquer a changé (${p.to_build}). Rechargez le plan.` });
  // Lines already covered by open MOs are excluded by computePlan; only the uncovered complement is sent.
  if (!p.free_line_ids.length) return json({ status: "blocked", message: "Déjà couvert : toutes les lignes sont couvertes par les réservations ou les OF existants." });

  let { data: prev } = await admin.from("erplain_mo_submissions").select("*").eq("idempotency_key", p.idempotency_key).maybeSingle();
  // A previous "created" MO no longer in the fresh open list: re-read it directly before blocking.
  if (prev?.status === "created" && prev.erplain_mo_id && !freshMos.some((m: any) => Number(m.id) === Number(prev.erplain_mo_id))) {
    const res: any = await refreshMo(admin, gql, prev);
    steps.push({ step: `Contrôle OF ${prev.erplain_mo_id}`, result: res.erplain?.status ?? res.refreshError });
    ({ data: prev } = await admin.from("erplain_mo_submissions").select("*").eq("id", prev.id).maybeSingle());
  }
  if (prev && ["sending", "created", "unknown"].includes(prev.status))
    return json({ status: "blocked", message: `Déjà envoyé (statut ${prev.status}${prev.erplain_status ? ` / ${prev.erplain_status}` : ""}${prev.erplain_mo_id ? `, OF Erplain ${prev.erplain_mo_id}` : ""}). Si cet OF n'existe plus dans Erplain, la relecture n'a pas pu le confirmer : ${prev.erplain_synced_at ? "dernière lecture " + prev.erplain_synced_at : "jamais relu"}.`, submission: prev });
  // Keep history of cancelled/deleted MOs: move them off the idempotency key before reusing it.
  if (prev && ["cancelled", "deleted"].includes(prev.status))
    await admin.from("erplain_mo_submissions").update({ idempotency_key: `${prev.idempotency_key}#${prev.id}` }).eq("id", prev.id);
  // Any in-flight/created submission on the same lines not yet visible in Erplain blocks a duplicate.
  const { data: pending } = await admin.from("erplain_mo_submissions").select("id,status,erplain_mo_id,order_line_item_ids").in("status", ["sending", "unknown"]).is("deleted_at", null);
  const clash = (pending ?? []).filter((s: any) => (s.order_line_item_ids ?? []).some((id: any) => p.free_line_ids.includes(Number(id))));
  if (clash.length) return json({ status: "blocked", message: "Un envoi est déjà en cours ou incertain sur ces lignes. Relisez l'OF avant de recommencer." });

  const input = moPayload(p);
  const writeEnabled = Deno.env.get("ERPLAIN_ALLOW_WRITE") === "true";
  const mutation = `mutation CreateMO($input: ManufacturingOrderInput!) { CreateManufacturingOrder(input: $input) { id label status } }`;
  const coverage = p.coverage.filter((c: any) => p.free_line_ids.includes(c.line_id));
  const row = { idempotency_key: p.idempotency_key, variant_id: p.variant_id, location_id: p.location_id, quantity: p.to_build,
    order_line_item_ids: p.free_line_ids, payload: { ...input, _coverage: coverage, ...(p.status === "shortage" ? { _shortage: { approved_by: userId, at: new Date().toISOString(), missing: p.components.filter((c: any) => c.missing > 0).map((c: any) => ({ sku: c.sku, label: c.label, missing: c.missing })) } } : {}) }, created_by: userId, updated_at: new Date().toISOString() };

  if (!writeEnabled || !confirm) {
    const claim = await claimSubmission(admin, { ...row, steps: [{ step: "simulation", at: new Date().toISOString() }] }, "prepared");
    if (!claim) return json({ status: "blocked", message: "Cet OF a déjà été envoyé ou un envoi est en cours. Rechargez le plan." });
    return json({ status: "dry_run", writeEnabled, message: writeEnabled ? "Simulation : confirmez pour envoyer." : "Simulation uniquement : l'envoi réel est désactivé sur le serveur.", mutation, variables: { input } });
  }

  // App reference: sequence never reused (even if the prefix changes), sent as label.
  // If Erplain says the label is already in use (clear refusal, nothing created), jump the
  // counter past the taken number (using Erplain's suggestion when same prefix) and retry.
  // Before numbering: read every Erplain MO whose label starts with the current prefix (any status)
  // and move the counter above the highest number found.
  {
    const { data: st } = await admin.from("erplain_mo_settings").select("reference_prefix").eq("id", 1).maybeSingle();
    const prefix = String(st?.reference_prefix ?? "NOV-OF-");
    let max = 0;
    for (let page = 1; page <= 20; page++) {
      const q = await gql(`OF existants ${prefix}`, `{ ManufacturingOrders(first: 100, page: ${page}, where: { column: LABEL, operator: LIKE, value: ${JSON.stringify(prefix + "%")} }) { data { label } paginatorInfo { hasMorePages } } }`);
      const pg = q.data?.ManufacturingOrders;
      if (!pg) break;
      for (const m of pg.data ?? []) { const s = String(m.label ?? ""); if (s.startsWith(prefix)) { const k = Number(s.slice(prefix.length)); if (Number.isFinite(k) && k > max) max = k; } }
      if (!pg.paginatorInfo?.hasMorePages) break;
    }
    if (max > 0) await admin.rpc("bump_erplain_mo_reference", { _min: max });
  }
  let ref: any = null; let r: any = null; let mo: any = null; let claimedId: string | null = null;
  for (let attempt = 0; attempt < 6; attempt++) {
    const { data: refRows, error: refErr } = await admin.rpc("next_erplain_mo_reference");
    ref = Array.isArray(refRows) ? refRows[0] : refRows;
    if (refErr || !ref?.reference) return json({ status: "blocked", message: `Référence OF indisponible : ${refErr?.message ?? "vide"}` });
    input.label = ref.reference;
    const sendingRow = { ...row, payload: { ...row.payload, label: ref.reference }, app_reference: ref.reference, reference_number: ref.num, steps: [{ step: "envoi", reference: ref.reference, at: new Date().toISOString() }] };
    if (!claimedId) {
      claimedId = await claimSubmission(admin, sendingRow, "sending");
      if (!claimedId) return json({ status: "blocked", message: "Cet OF a déjà été envoyé ou un envoi est en cours. Rechargez le plan." });
    } else {
      const lock = await admin.from("erplain_mo_submissions").update(sendingRow).eq("id", claimedId).eq("status", "sending").select("id").maybeSingle();
      if (lock.error || !lock.data) return json({ status: "blocked", message: "Envoi interrompu : la réservation de cet OF n'est plus disponible." });
    }
    r = await gql("CreateManufacturingOrder", mutation, { input });
    mo = r.data?.CreateManufacturingOrder;
    if (mo?.id) break;
    const txt = (r.errors ?? []).join(" | ");
    if (!(r.httpStatus && r.httpStatus < 500 && /already in use/i.test(txt))) break;
    const prefix = String(ref.reference).slice(0, String(ref.reference).length - String(ref.num).padStart(5, "0").length);
    const sugg = txt.match(/Suggested alternative:\s*([A-Za-z0-9_\-]+)/i)?.[1];
    let min = Number(ref.num) + 1;
    if (sugg && sugg.startsWith(prefix)) { const sn = Number(sugg.slice(prefix.length)); if (Number.isFinite(sn) && sn > 0) min = sn - 1; }
    await admin.rpc("bump_erplain_mo_reference", { _min: min });
  }
  if (mo?.id) {
    // Erplain technical id = tracking key.
    await admin.from("erplain_mo_submissions").update({ status: "created", erplain_mo_id: mo.id, erplain_status: mo.status, updated_at: new Date().toISOString(),
      steps: [{ step: "envoi", reference: ref.reference, at: new Date().toISOString() }, { step: "créé", id: mo.id, label: mo.label, status: mo.status }] }).eq("idempotency_key", p.idempotency_key);
    const { data: sub } = await admin.from("erplain_mo_submissions").select("*").eq("idempotency_key", p.idempotency_key).single();
    const refreshed = await refreshMo(admin, gql, sub);
    return json({ status: "created", mo, ...refreshed });
  }
  // Unknown outcome (timeout/network) must not be retried blindly.
  const st = r.errors.length && r.httpStatus && r.httpStatus < 500 ? "failed" : "unknown";
  await admin.from("erplain_mo_submissions").update({ status: st, error: r.errors.join(" | ") || "Réponse vide", updated_at: new Date().toISOString() }).eq("idempotency_key", p.idempotency_key);
  return json({ status: "api_error", message: `Création refusée ou incertaine (HTTP ${r.httpStatus ?? "n/a"}) : ${r.errors.join(" | ")}` });
}

// After a complete MO read: refresh every MO created by the app. Open MOs come from the synced table;
// MOs missing there (filtered out when completed/cancelled, or deleted) are re-read one by one, unfiltered.
async function reconcileSubmissions(admin: any, gql: any, runId: string): Promise<string> {
  const { data: subs } = await admin.from("erplain_mo_submissions").select("*").eq("status", "created").not("erplain_mo_id", "is", null);
  if (!subs?.length) return "OF de l'appli : aucun à contrôler.";
  const ids = subs.map((s: any) => Number(s.erplain_mo_id));
  const { data: rows } = await admin.from("erplain_manufacturing_orders").select("id,label,status,run_id").in("id", ids);
  const seen = new Map((rows ?? []).filter((r: any) => r.run_id === runId).map((r: any) => [Number(r.id), r]));
  const c = { open: 0, completed: 0, cancelled: 0, deleted: 0, unchecked: 0 };
  const errs: string[] = [];
  for (const sub of subs) {
    const row = seen.get(Number(sub.erplain_mo_id));
    if (row) {
      c.open++;
      await admin.from("erplain_mo_submissions").update({ erplain_status: row.status, erplain_snapshot: { ...(sub.erplain_snapshot ?? {}), label: row.label, status: row.status }, erplain_synced_at: new Date().toISOString() }).eq("id", sub.id);
      continue;
    }
    // Absent from a filtered list: proves nothing, re-read directly.
    const res: any = await refreshMo(admin, gql, sub);
    if (res.erplain) { const st = String(res.erplain.status); if (st === "completed") c.completed++; else if (st === "cancelled") c.cancelled++; else c.open++; }
    else if (/introuvable/.test(res.refreshError ?? "")) c.deleted++;
    else { c.unchecked++; errs.push(`${sub.erplain_mo_id} : ${res.refreshError}`); }
  }
  return `OF de l'appli : ${c.open} en cours, ${c.completed} terminé(s), ${c.cancelled} annulé(s), ${c.deleted} supprimé(s) confirmé(s)` + (c.unchecked ? `, ${c.unchecked} non vérifié(s) (lecture en erreur, rien supprimé : ${errs.join(" ; ")})` : "") + ".";
}

const MO_QUERY = `query MO($id: ID) { ManufacturingOrder(id: $id) { id label status quantity remaining_to_produce actually_produced due_at notes
  variant { id sku } location { id } bill_of_material { id } manufacturing_routing { id } order_line_items { id }
  lines { id variant_id planned_quantity remaining_to_produce reserved } steps { id status manufacturing_routing_step_id } } }`;
const EDITABLE = ["unpublished", "draft"];
const TRANSITIONS: Record<string, string[]> = { released: ["unpublished", "draft"], in_progress: ["released"] };

// Re-read one MO from Erplain, store its content/status and verify components + routing were carried over.
async function refreshMo(admin: any, gql: any, sub: any) {
  const r = await gql(`Relecture OF ${sub.erplain_mo_id}`, MO_QUERY, { id: String(sub.erplain_mo_id) });
  // A direct read answered by Erplain with an explicit "not found" error is a confirmed absence.
  const notFound = r.httpStatus === 200 && !r.timeout && r.errors.length > 0 && r.errors.every((e: string) => /not found|no query results|introuvable|does not exist|n'existe pas/i.test(e));
  if (!notFound && (r.errors.length || r.timeout)) {
    // Fallback: list read by ID only (no status filter) to at least get the current status.
    const f = await gql(`Statut OF ${sub.erplain_mo_id}`, `{ ManufacturingOrders(first: 5, page: 1, where: { column: ID, operator: EQ, value: ${JSON.stringify(String(sub.erplain_mo_id))} }) { data { id label status quantity remaining_to_produce actually_produced } } }`);
    const hit = (f.data?.ManufacturingOrders?.data ?? []).find((x: any) => Number(x.id) === Number(sub.erplain_mo_id));
    if (hit) {
      const cancelled = hit.status === "cancelled";
      await admin.from("erplain_manufacturing_orders").update({ status: hit.status, label: hit.label, quantity: hit.quantity, remaining_to_produce: hit.remaining_to_produce, actually_produced: hit.actually_produced, synced_at: new Date().toISOString() }).eq("id", Number(hit.id));
      await admin.from("erplain_mo_submissions").update({ ...(cancelled ? { status: "cancelled" } : {}), erplain_status: hit.status, erplain_snapshot: { ...(sub.erplain_snapshot ?? {}), ...hit }, erplain_synced_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", sub.id);
      return { erplain: hit };
    }
    // Fallback list read succeeded without error but the MO is not there: confirmed absence.
    if (f.httpStatus === 200 && !f.timeout && f.errors.length === 0) {
      await admin.from("erplain_mo_submissions").update({ status: "deleted", erplain_status: "absent", deleted_at: new Date().toISOString(), erplain_synced_at: new Date().toISOString() }).eq("id", sub.id);
      return { refreshError: "OF introuvable dans Erplain (supprimé ?)." };
    }
    return { refreshError: (r.errors.join(" | ") || "délai dépassé").slice(0, 200) };
  }
  const m = notFound ? null : r.data?.ManufacturingOrder;
  if (!m) {
    if (r.httpStatus !== 200) return { refreshError: `Lecture incomplète (HTTP ${r.httpStatus ?? "n/a"}) : suppression non confirmée.` };
    // Confirmed absent by a direct, error-free read: release its line allocations.
    await admin.from("erplain_mo_submissions").update({ status: "deleted", erplain_status: "absent", deleted_at: new Date().toISOString(), erplain_synced_at: new Date().toISOString() }).eq("id", sub.id);
    return { refreshError: "OF introuvable dans Erplain (supprimé ?)." };
  }
  const { data: bom } = await admin.from("erplain_boms").select("components").eq("id", sub.payload?.bill_of_material?.id).maybeSingle();
  const { data: rt } = sub.payload?.manufacturing_routing ? await admin.from("erplain_routings").select("steps").eq("id", sub.payload.manufacturing_routing.id).maybeSingle() : { data: null };
  const expectedComp = (bom?.components ?? []).map((c: any) => Number(c.component_id)).sort();
  const gotComp = (m.lines ?? []).map((l: any) => Number(l.variant_id)).sort();
  const checks = {
    bom: String(m.bill_of_material?.id ?? "") === String(sub.payload?.bill_of_material?.id ?? ""),
    components: expectedComp.length > 0 && expectedComp.every((c: number) => gotComp.includes(c)),
    components_detail: `${gotComp.length} ligne(s) composant reprises / ${expectedComp.length} attendue(s)`,
    routing: sub.payload?.manufacturing_routing ? String(m.manufacturing_routing?.id ?? "") === String(sub.payload.manufacturing_routing.id) : null,
    steps_detail: sub.payload?.manufacturing_routing ? `${(m.steps ?? []).length} étape(s) / ${(rt?.steps ?? []).length} dans la gamme` : "pas de gamme",
    quantity: Number(m.quantity) === Number(sub.quantity),
    // Lines are linked in the app only (no native link sent).
    order_lines: sub.payload?.order_line_item_ids ? (sub.order_line_item_ids ?? []).every((id: number) => (m.order_line_items ?? []).some((x: any) => Number(x.id) === Number(id))) : null,
  };
  // Keep the synced MO table in step (completed/cancelled MOs are filtered out of the list read).
  await admin.from("erplain_manufacturing_orders").update({ status: m.status, label: m.label, quantity: m.quantity, remaining_to_produce: m.remaining_to_produce, actually_produced: m.actually_produced, synced_at: new Date().toISOString() }).eq("id", Number(m.id));
  const cancelled = m.status === "cancelled";
  await admin.from("erplain_mo_submissions").update({ ...(cancelled ? { status: "cancelled" } : {}), erplain_status: m.status, erplain_snapshot: m, checks, erplain_synced_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", sub.id);
  return { erplain: m, checks };
}

async function handleMo(action: string, body: any, admin: any, gql: any, steps: any[]) {
  const { data: sub } = await admin.from("erplain_mo_submissions").select("*").eq("id", String(body.submissionId ?? "")).maybeSingle();
  if (!sub?.erplain_mo_id) return json({ status: "blocked", message: "OF Erplain inconnu pour cet envoi." });
  const fresh = await refreshMo(admin, gql, sub);
  if (action === "mo_refresh" || (fresh as any).refreshError) return json({ status: (fresh as any).refreshError ? "api_error" : "success", message: (fresh as any).refreshError, ...fresh });
  const cur = (fresh as any).erplain.status;
  const writeEnabled = Deno.env.get("ERPLAIN_ALLOW_WRITE") === "true";
  let mutation = "", variables: any = {}, allowed = false, why = "";
  if (action === "mo_delete") {
    allowed = EDITABLE.includes(cur); why = `Suppression possible seulement aux statuts ${EDITABLE.join("/")} (actuel : ${cur}).`;
    mutation = `mutation Del($id: ID!) { DeleteManufacturingOrder(id: $id) }`; variables = { id: String(sub.erplain_mo_id) };
  } else if (action === "mo_update") {
    allowed = EDITABLE.includes(cur); why = `Modification possible seulement aux statuts ${EDITABLE.join("/")} (actuel : ${cur}).`;
    const input: any = {};
    if (body.quantity != null) { const q = Number(body.quantity); if (!(q > 0)) return json({ status: "blocked", message: "Quantité invalide." }); input.quantity = q; }
    if (typeof body.notes === "string") input.notes = body.notes.slice(0, 2000);
    if (typeof body.due_at === "string" && body.due_at) input.due_at = body.due_at;
    if (!Object.keys(input).length) return json({ status: "blocked", message: "Rien à modifier." });
    mutation = `mutation Upd($id: ID!, $input: ManufacturingOrderInput!) { UpdateManufacturingOrder(id: $id, input: $input) { id status quantity } }`; variables = { id: String(sub.erplain_mo_id), input };
  } else {
    const target = String(body.target ?? "");
    allowed = (TRANSITIONS[target] ?? []).includes(cur); why = `Passage à « ${target} » impossible depuis « ${cur} ».`;
    mutation = `mutation Upd($id: ID!, $input: ManufacturingOrderInput!) { UpdateManufacturingOrder(id: $id, input: $input) { id status } }`; variables = { id: String(sub.erplain_mo_id), input: { status: target } };
  }
  if (!allowed) return json({ status: "blocked", message: why, ...fresh });
  if (!writeEnabled || body.confirm !== true) return json({ status: "dry_run", writeEnabled, message: writeEnabled ? "Simulation : confirmez pour envoyer." : "Simulation uniquement : l'envoi réel est désactivé sur le serveur.", mutation, variables, ...fresh });
  const r = await gql(action, mutation, variables);
  if (r.errors.length || r.timeout) return json({ status: "api_error", message: `Refusé par Erplain (HTTP ${r.httpStatus ?? "n/a"}) : ${r.errors.join(" | ") || "délai dépassé"}`, steps });
  const { data: sub2 } = await admin.from("erplain_mo_submissions").select("*").eq("id", sub.id).single();
  const after = await refreshMo(admin, gql, sub2);
  if (action === "mo_delete") await admin.from("erplain_mo_submissions").update({ status: "deleted", deleted_at: new Date().toISOString() }).eq("id", sub.id);
  return json({ status: "success", message: "Fait dans Erplain.", ...after });
}

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

// Candidate endpoints (docs reference api.erplain.app/graphiql)
const ENDPOINTS = ["https://api.erplain.app/graphql", "https://api.erplain.app/api/graphql"];

const INTROSPECTION = `query IntrospectionLite {
  __schema {
    queryType { name fields { name } }
    mutationType { name fields { name } }
    types { name kind }
  }
}`;

const SUPPORT_QUESTIONS = [
  "URL exacte de l'endpoint GraphQL de production (ex. https://api.erplain.app/graphql ?)",
  "Format d'authentification attendu (header Authorization: Bearer <token> ?)",
  "Le token API fourni a-t-il les droits nécessaires (lecture stock, produits, ordres de fabrication) ?",
  "L'introspection GraphQL est-elle activée pour notre compte, ou pouvez-vous fournir le schéma (SDL) ?",
  "Noms exacts des queries et mutations liées aux ordres de fabrication / assemblages",
];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);
    const anon = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: claims, error: cErr } = await anon.auth.getClaims(authHeader.replace("Bearer ", ""));
    if (cErr || !claims?.claims) return json({ error: "Unauthorized" }, 401);
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: role } = await admin.from("user_roles").select("role,approved").eq("user_id", claims.claims.sub).maybeSingle();
    let peekAction = "test";
    try { peekAction = (await req.clone().json())?.action ?? "test"; } catch { /* no body */ }
    let permission: string = role?.role === "admin" ? "write" : "hidden";
    if (role?.role !== "admin" && role?.role) {
      const { data: perm } = await admin.from("tab_permissions").select("permission").eq("role", role.role).eq("tab_key", "plan-atelier").maybeSingle();
      permission = perm?.permission ?? "hidden";
    }
    // Server-side source of truth for the page: which role and permission the caller actually has.
    if (peekAction === "access") {
      return json({ role: role?.role ?? null, approved: !!role?.approved, permission: role?.approved || role?.role === "admin" ? permission : "hidden" });
    }
    if (peekAction === "customer_contact") {
      // Read-only: e-mail + phone of one Erplain customer by explicit ID, for CRM records (approved users).
      if (role?.role !== "admin" && !role?.approved) return json({ error: "Forbidden" }, 403);
      const b = await req.json().catch(() => ({}));
      const cid = String(b.customerId ?? "");
      if (!/^[0-9]{1,20}$/.test(cid)) return json({ status: "api_error", message: "Identifiant client Erplain invalide." }, 400);
      const tk = Deno.env.get("ERPLAIN_API_TOKEN");
      if (!tk) return json({ status: "config_error", message: "Secret ERPLAIN_API_TOKEN absent côté serveur." });
      const { data: rr } = await admin.from("erplain_schema_cache").select("data").eq("type_name", "__root").maybeSingle();
      const g = makeGql(tk, rr?.data?.endpoint ?? DEFAULT_ENDPOINT, Date.now() + 30000, () => {});
      try {
        const r = await g("Contact client", `{ Customer(id: ${cid}) { id email phone } }`);
        if (r.errors.length) return json({ status: "api_error", message: r.errors.join(" | ").slice(0, 300) });
        const c = r.data?.Customer;
        return json({ status: "success", email: c?.email ?? null, phone: c?.phone ?? null });
      } catch (e) { return json({ status: "api_error", message: String((e as Error).message).slice(0, 300) }); }
    }
    if (peekAction === "catalog_variants") {
      // Read-only list of every Erplain variant (SKU, label, active) for the product catalog; needs write on sales-stats. Erplain is never written.
      let sp = role?.role === "admin" ? "write" : "hidden";
      if (role?.role !== "admin" && role?.role && role?.approved) {
        const { data: perm } = await admin.from("tab_permissions").select("permission").eq("role", role.role).eq("tab_key", "sales-stats").maybeSingle();
        sp = perm?.permission ?? "hidden";
      }
      if (sp !== "write") return json({ error: "Forbidden" }, 403);
      const b = await req.json().catch(() => ({}));
      const tk = Deno.env.get("ERPLAIN_API_TOKEN");
      if (!tk) return json({ status: "config_error", message: "Secret ERPLAIN_API_TOKEN absent côté serveur." });
      const { data: rootRow } = await admin.from("erplain_schema_cache").select("data").eq("type_name", "__root").maybeSingle();
      const g = makeGql(tk, rootRow?.data?.endpoint ?? DEFAULT_ENDPOINT, Date.now() + 45000, () => {});
      let page = Math.max(1, Math.floor(Number(b.page) || 1));
      const out: any[] = []; let total: number | null = null;
      while (true) {
        // Variant.barcode is verified in the cached Erplain schema; never infer EAN from a SKU.
        const r = await g(`Variantes page ${page}`, `{ Variants(first: 100, page: ${page}) { paginatorInfo { hasMorePages total } data { id sku barcode label active product { label } } } }`);
        if (r.timeout) return json({ status: "partial", variants: out, next: page, total });
        if (r.errors.length || !r.data?.Variants) return out.length ? json({ status: "partial", variants: out, next: page, total }) : json({ status: "api_error", message: (r.errors.join(" | ") || "Réponse vide").slice(0, 300) });
        total = r.data.Variants.paginatorInfo?.total ?? total;
        for (const v of r.data.Variants.data ?? []) out.push({ variant_id: String(v.id), sku: v.sku ?? null, ean: v.barcode ?? null, label: [v.product?.label, v.label].filter(Boolean).join(" · ") || null, active: v.active ?? null });
        if (!r.data.Variants.paginatorInfo?.hasMorePages) return json({ status: "success", variants: out, next: null, total });
        page++;
      }
    }
    if (peekAction === "sales_sync") {
      // Statistiques commerciales: read-only import of invoices/credit notes; needs write on the sales-stats tab.
      let sp = role?.role === "admin" ? "write" : "hidden";
      if (role?.role !== "admin" && role?.role && role?.approved) {
        const { data: perm } = await admin.from("tab_permissions").select("permission").eq("role", role.role).eq("tab_key", "sales-stats").maybeSingle();
        sp = perm?.permission ?? "hidden";
      }
      if (sp !== "write") return json({ error: "Forbidden" }, 403);
      const b = await req.json().catch(() => ({}));
      if (b.mode !== undefined && !["full", "recent"].includes(b.mode)) return json({ error: "Mode de lecture des ventes invalide" }, 400);
      const tk = Deno.env.get("ERPLAIN_API_TOKEN");
      if (!tk) return json({ status: "config_error", message: "Secret ERPLAIN_API_TOKEN absent côté serveur." });
      const { data: rootRow } = await admin.from("erplain_schema_cache").select("data").eq("type_name", "__root").maybeSingle();
      const steps: any[] = [];
      const deadline = Date.now() + 110000;
      const gql = makeGql(tk, rootRow?.data?.endpoint ?? DEFAULT_ENDPOINT, deadline, (st) => steps.push(st));
      try {
        const run = await salesSync(admin, gql, claims.claims.sub, b.restart === true, deadline, b.mode === "recent" ? "recent" : "full");
        return json({ status: run.status === "running" ? "partial" : run.status, run });
      } catch (e) {
        const msg = String((e as Error).message).slice(0, 400);
        await admin.from("erplain_sales_sync_runs").update({ status: "error", message: msg, finished_at: new Date().toISOString() }).eq("status", "running");
        return json({ status: "api_error", message: msg, steps: steps.slice(-5) });
      }
    }
    if (peekAction === "pipe_orders") {
      // Pipe commercial: live read-only list of Erplain sales orders (amounts and billing/payment statuses as read).
      let pp = role?.role === "admin" ? "write" : "hidden";
      if (role?.role !== "admin" && role?.role && role?.approved) {
        const { data: perm } = await admin.from("tab_permissions").select("permission").eq("role", role.role).eq("tab_key", "pipe-commercial").maybeSingle();
        pp = perm?.permission ?? "hidden";
      }
      if (pp !== "read" && pp !== "write") return json({ error: "Forbidden" }, 403);
      const b = await req.json().catch(() => ({}));
      const validDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;
      if (!validDate(b.from) || (b.to !== undefined && (!validDate(b.to) || b.to < b.from))) return json({ error: "Période invalide : vérifiez les dates de début et de fin." }, 400);
      const from = b.from;
      const to = b.to;
      const tk = Deno.env.get("ERPLAIN_API_TOKEN");
      if (!tk) return json({ status: "config_error", message: "Secret ERPLAIN_API_TOKEN absent côté serveur." });
      const { data: rootRow } = await admin.from("erplain_schema_cache").select("data").eq("type_name", "__root").maybeSingle();
      const steps: any[] = [];
      const deadline = Date.now() + 100000;
      const gql = makeGql(tk, rootRow?.data?.endpoint ?? DEFAULT_ENDPOINT, deadline, (st) => steps.push(st));
      const base = await ordersWithCustomer(admin, gql, { ...DATASETS[0], sel: "" });
      const custSel = base.sel.replace("customer {", "customer { id");
      // light: rule classification only needs label + customer (+ product lines when asked) — far fewer fields, bigger pages.
      const light = b.light === true;
      const sel = light ? `id label dated_at ${b.with_lines ? "line_items { id variant { id sku label } }" : ""} ${custSel}` : `id label status dated_at shipping_at shipping_status billing_status payment_status total_without_tax total billed_amount unbilled_amount paid_amount unpaid_amount
        line_items { id type quantity shipped_quantity variant { id sku label } } ${custSel}`;
      const cursor = b.cursor && Number.isInteger(b.cursor.page) && b.cursor.page > 0 && [1, 2, 5, 10, 25, 50, 100].includes(b.cursor.size) ? b.cursor : undefined;
      let batch;
      try { batch = await readPipeOrders(gql, sel, from, cursor, to, light ? (b.with_lines ? 50 : 100) : 10); }
      catch (e) { return json({ status: "api_error", message: String((e as Error).message).slice(0, 400) }); }
      const { orders, total, next } = batch;
      const customerIds = [...new Set(orders.map((o: any) => o.customer?.id != null ? String(o.customer.id) : null).filter(Boolean))];
      const { data: cls, error: clsError } = customerIds.length ? await admin.from("erplain_sales_customers").select("customer_id,channel").in("customer_id", customerIds) : { data: [], error: null };
      if (clsError) return json({ status: "api_error", message: "Classement clients indisponible : " + clsError.message });
      const chan = new Map((cls ?? []).map((c: any) => [String(c.customer_id), c.channel]));
      const n = (v: any) => (v === null || v === undefined || v === "" ? null : Number(v));
      const out = orders.map((o: any) => {
        const c = o.customer ?? {};
        const ch = String(chan.get(String(c.id ?? "")) ?? "").toLowerCase();
        return {
          id: o.id, label: o.label, status: o.status, dated_at: o.dated_at, shipping_at: o.shipping_at, shipping_status: o.shipping_status,
          billing_status: o.billing_status, payment_status: o.payment_status, currency: null,
          customer_id: c.id ?? null, customer: c.company_name || c.display_name || c.name || c.label || [c.first_name, c.last_name].filter(Boolean).join(" ") || null,
          channel: ch === "b2b" || ch === "oem" ? ch : "b2c",
          total_ht: n(o.total_without_tax), total_ttc: n(o.total), billed: n(o.billed_amount), unbilled: n(o.unbilled_amount), paid: n(o.paid_amount), unpaid: n(o.unpaid_amount),
          lines: (o.line_items ?? []).filter((l: any) => l?.variant).map((l: any) => ({ sku: l.variant?.sku ?? null, label: l.variant?.label ?? null, quantity: n(l.quantity), shipped: n(l.shipped_quantity) })),
        };
      });
      const newCustomers = [...new Map(out.filter((o: any) => o.customer_id).map((o: any) => [String(o.customer_id), { customer_id: String(o.customer_id), customer_name: o.customer }])).values()];
      if (newCustomers.length) {
        const { error } = await admin.from("erplain_sales_customers").upsert(newCustomers, { onConflict: "customer_id", ignoreDuplicates: true });
        if (error) return json({ status: "api_error", message: "Enregistrement des clients impossible : " + error.message });
      }
      return json({ status: next ? "partial" : "success", from, to, total, next, message: batch.message, read: out.length, orders: out, read_at: new Date().toISOString() });
    }
    if (peekAction === "costflow_preview" || peekAction === "costflow_catalog" || peekAction === "costflow_variant" || peekAction === "costflow_refresh_bom" || peekAction === "costflow_set_method" || peekAction === "costflow_bulk_method") {
      // Read-only comparison for CostFlow: needs read access on the costflow tab (admins always).
      let cf = role?.role === "admin" ? "write" : "hidden";
      if (role?.role !== "admin" && role?.role && role?.approved) {
        const { data: perm } = await admin.from("tab_permissions").select("permission").eq("role", role.role).eq("tab_key", "costflow").maybeSingle();
        cf = perm?.permission ?? "hidden";
      }
      if (cf !== "read" && cf !== "write") return json({ error: "Forbidden" }, 403);
      const b = await req.json().catch(() => ({}));
      if (peekAction === "costflow_refresh_bom") {
        // Reads BOMs + routings from Erplain into the app's copy only (Erplain itself is never written). Needs costflow write.
        if (cf !== "write") return json({ error: "Forbidden" }, 403);
        const tk = Deno.env.get("ERPLAIN_API_TOKEN");
        if (!tk) return json({ status: "config_error", message: "Secret ERPLAIN_API_TOKEN absent côté serveur." });
        return await handleData("sync", { mode: "bom", restart: b.restart === true }, admin, tk, claims.claims.sub);
      }
      if (peekAction === "costflow_bulk_method") {
        // Applies one documented method to many variants; each cost is snapshotted from a live Erplain read (Erplain never written). Chunked by deadline.
        if (cf !== "write") return json({ error: "Forbidden" }, 403);
        const method = b.method; const source = String(b.source ?? "").trim().slice(0, 500);
        if (!["cump_finished", "components_plus_mfg", "confirmed_full"].includes(method)) return json({ status: "api_error", message: "Méthode inconnue." }, 400);
        if (source.length < 3) return json({ status: "api_error", message: "Indiquez la source qui documente cette méthode." }, 400);
        const ids = (Array.isArray(b.ids) ? b.ids : []).map((x: any) => String(x).slice(0, 40)).filter((x: string) => /^[0-9A-Za-z_-]+$/.test(x)).slice(0, 200);
        const tk3 = Deno.env.get("ERPLAIN_API_TOKEN");
        if (!tk3) return json({ status: "config_error", message: "Secret ERPLAIN_API_TOKEN absent côté serveur." });
        const { data: rr } = await admin.from("erplain_schema_cache").select("data").eq("type_name", "__root").maybeSingle();
        const end = Date.now() + 45000;
        const g = makeGql(tk3, rr?.data?.endpoint ?? DEFAULT_ENDPOINT, Date.now() + 100000, () => {});
        let existing = new Set<string>();
        // Only rows with a successful snapshot (ok/missing) are kept; failed reads ("error") or never-read rows are retried.
        if (b.keepExisting) { const { data: ex } = await admin.from("costflow_cost_methods").select("variant_id,cost_status").in("variant_id", ids); existing = new Set((ex ?? []).filter((x: any) => x.cost_status === "ok" || x.cost_status === "missing").map((x: any) => x.variant_id)); }
        const done: string[] = []; const res = { ok: 0, missing: 0, skipped: 0, errors: 0 }; let lastError: string | null = null; let timedOut = false;
        for (const vid of ids) {
          if (Date.now() > end) break;
          if (existing.has(vid)) { done.push(vid); res.skipped++; continue; }
          try {
            const snap = await costflowVariant(g, vid, admin);
            const c = costByMethod(method, snap.totals.componentsCump, snap.variant.unit_cost, snap.variant.unit_manufacturing_cost);
            const { error: ue } = await admin.from("costflow_cost_methods").upsert({ variant_id: vid, method, source, set_by: claims.claims.sub, unit_cost: c.value, cost_status: c.status, cost_formula: c.formula, cost_read_at: snap.readAt,
              variant_label: [snap.variant.sku, snap.variant.label].filter(Boolean).join(" ").slice(0, 200) });
            if (ue) throw new Error(ue.message);
            done.push(vid);
            if (c.status === "ok") res.ok++; else res.missing++;
          } catch (e) {
            const msg = String((e as Error).message).slice(0, 300);
            // Time budget / rate limit: not this variant's fault — leave it for the next chunk.
            if (/Délai d'exécution|429/.test(msg)) { timedOut = true; break; }
            done.push(vid); res.errors++; lastError = msg;
            await admin.from("costflow_cost_methods").upsert({ variant_id: vid, method, source, set_by: claims.claims.sub, unit_cost: null, cost_status: "error", cost_formula: `Lecture Erplain impossible : ${msg}` });
          }
        }
        return json({ status: "success", done, ...res, lastError, timedOut });
      }
      if (peekAction === "costflow_set_method") {
        if (cf !== "write") return json({ error: "Forbidden" }, 403);
        const vid = String(b.variantId ?? "").slice(0, 40); const method = b.method; const source = String(b.source ?? "").trim().slice(0, 500);
        if (!/^[0-9A-Za-z_-]+$/.test(vid)) return json({ status: "api_error", message: "Variante invalide." }, 400);
        if (method === null) { await admin.from("costflow_cost_methods").delete().eq("variant_id", vid); return json({ status: "success" }); }
        if (!["cump_finished", "components_plus_mfg", "confirmed_full"].includes(method)) return json({ status: "api_error", message: "Méthode inconnue." }, 400);
        if (source.length < 3) return json({ status: "api_error", message: "Indiquez la source qui documente cette méthode." }, 400);
        // Snapshot the cost per the chosen method from a live Erplain read, so sales margins use the validated value, its formula and read date.
        const tk2 = Deno.env.get("ERPLAIN_API_TOKEN");
        if (!tk2) return json({ status: "config_error", message: "Secret ERPLAIN_API_TOKEN absent côté serveur." });
        const { data: rr } = await admin.from("erplain_schema_cache").select("data").eq("type_name", "__root").maybeSingle();
        let snap: any;
        try {
          await admin.from("costflow_cost_methods").upsert({ variant_id: vid, method, source, set_by: claims.claims.sub });
          snap = await costflowVariant(makeGql(tk2, rr?.data?.endpoint ?? DEFAULT_ENDPOINT, Date.now() + 100000, () => {}), vid, admin);
        } catch (e) { return json({ status: "api_error", message: String((e as Error).message).slice(0, 400) }); }
        const c = snap.analysis.cost;
        const { error } = await admin.from("costflow_cost_methods").update({ unit_cost: c.value, cost_status: c.status, cost_formula: c.formula, cost_read_at: snap.readAt,
          variant_label: [snap.variant.sku, snap.variant.label].filter(Boolean).join(" ").slice(0, 200) }).eq("variant_id", vid);
        return json(error ? { status: "api_error", message: error.message } : { status: "success", cost: c, readAt: snap.readAt });
      }
      if (peekAction === "costflow_catalog") {
        try { return json({ status: "success", ...(await costflowCatalog(admin)) }); }
        catch (e) { return json({ status: "api_error", message: String((e as Error).message).slice(0, 400) }); }
      }
      const tok = Deno.env.get("ERPLAIN_API_TOKEN");
      if (!tok) return json({ status: "config_error", message: "Secret ERPLAIN_API_TOKEN absent côté serveur." });
      const { data: rootRow } = await admin.from("erplain_schema_cache").select("data").eq("type_name", "__root").maybeSingle();
      const steps: any[] = [];
      const gql = makeGql(tok, rootRow?.data?.endpoint ?? DEFAULT_ENDPOINT, Date.now() + 100000, (st) => steps.push(st));
      try {
        if (peekAction === "costflow_variant") return json({ status: "success", ...(await costflowVariant(gql, String(b.variantId ?? ""), admin) ), steps });
        const products = await costflowPreview(gql, anon, b);
        return json({ status: "success", products, steps });
      } catch (e) {
        return json({ status: "api_error", message: String((e as Error).message).slice(0, 400), steps });
      }
    }
    if (role?.role !== "admin") {
      // Non-admins need an approved account and explicit write permission on the plan-atelier tab (read allows only viewing the plan).
      if (!role?.approved) return json({ error: "Forbidden" }, 403);
      const readOk = permission === "read" && peekAction === "plan";
      if (permission !== "write" && !readOk) return json({ error: "Forbidden", permission }, 403);
    }

    const token = Deno.env.get("ERPLAIN_API_TOKEN");
    if (!token) return json({ status: "config_error", message: "Secret ERPLAIN_API_TOKEN absent côté serveur." });

    let action = "test";
    let body: any = {};
    try { body = (await req.json()) ?? {}; action = body.action ?? "test"; } catch { /* no body */ }

    if (["sync", "plan", "create_mo", "mo_refresh", "mo_update", "mo_transition", "set_prefix"].includes(action)) {
      return await handleData(action, body, admin, token, claims.claims.sub as string);
    }

    if (action === "schema_detail") {
      const t0 = Date.now();
      const BUDGET_MS = 110000;
      const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
      const TR = `kind name ofType { kind name ofType { kind name ofType { kind name } } }`;
      const steps: { step: string; endpoint?: string; httpStatus: number | null; ms: number; bytes?: number; errors?: string[]; ok: boolean }[] = [];
      let lastCall = 0;
      let gap = 2000;
      const isComplexity = (errs: string[]) => errs.some((m) => /complex/i.test(m));

      // One sequential call: 2s between calls, 429 => Retry-After or exponential backoff.
      const gql = async (step: string, endpoint: string, query: string): Promise<{ data: any; errors: string[]; complexity: boolean; timeout?: boolean }> => {
        for (let attempt = 0; attempt < 4; attempt++) {
          const wait = lastCall + gap - Date.now();
          if (wait > 0) await sleep(wait);
          if (Date.now() - t0 > BUDGET_MS) return { data: null, errors: ["Délai d'exécution atteint"], complexity: false, timeout: true };
          const s = Date.now(); lastCall = s;
          try {
            const r = await fetch(endpoint, { method: "POST",
              headers: { "Content-Type": "application/json", Accept: "application/json", Authorization: `Bearer ${token}` },
              body: JSON.stringify({ query }), signal: AbortSignal.timeout(20000) });
            const text = await r.text();
            if (r.status === 429) {
              const ra = Number(r.headers.get("Retry-After"));
              const delay = Number.isFinite(ra) && ra > 0 ? ra * 1000 : gap * 2;
              gap = Math.min(Math.max(gap * 1.5, 2000), 15000);
              steps.push({ step: `${step} (429, attente ${Math.round(delay / 1000)} s)`, endpoint, httpStatus: 429, ms: Date.now() - s, ok: false, errors: ["Trop de requêtes"] });
              console.error(`erplain schema 429 on "${step}", waiting ${delay}ms`);
              if (Date.now() - t0 + delay > BUDGET_MS) return { data: null, errors: ["Délai d'exécution atteint"], complexity: false, timeout: true };
              await sleep(delay);
              continue;
            }
            let body: any = null; try { body = JSON.parse(text); } catch { /* */ }
            const errors: string[] = body ? (body.errors ?? []).map((e: any) => String(e?.message ?? "")).slice(0, 8) : [`Réponse non JSON: ${text.slice(0, 200)}`];
            const ok = r.ok && !!body?.data && !errors.length;
            steps.push({ step, endpoint, httpStatus: r.status, ms: Date.now() - s, bytes: text.length, errors: errors.length ? errors : undefined, ok });
            if (!ok) console.error(`erplain schema step "${step}" failed`, r.status, errors.join(" | ").slice(0, 500));
            return { data: ok ? body.data : null, errors, complexity: isComplexity(errors) };
          } catch (e) {
            const msg = String((e as Error).message).slice(0, 200);
            steps.push({ step, endpoint, httpStatus: null, ms: Date.now() - s, errors: [msg], ok: false });
            console.error(`erplain schema step "${step}" exception`, msg);
            return { data: null, errors: [msg], complexity: false };
          }
        }
        return { data: null, errors: ["429 persistant"], complexity: false };
      };

      // Cache (resume without restarting)
      const cache = new Map<string, any>();
      const { data: cached } = await admin.from("erplain_schema_cache").select("type_name, data");
      (cached ?? []).forEach((c: any) => cache.set(c.type_name, c.data));
      const save = async (name: string, data: any) => {
        cache.set(name, data);
        await admin.from("erplain_schema_cache").upsert({ type_name: name, data, fetched_at: new Date().toISOString() });
      };

      // Step 1: endpoint + root names
      let endpoint = cache.get("__root")?.endpoint ?? "";
      if (!endpoint) {
        for (const ep of ENDPOINTS) {
          const r = await gql("racine", ep, `{ __schema { queryType { name } mutationType { name } } }`);
          if (r.data) { endpoint = ep; await save("__root", { endpoint: ep, query: r.data.__schema.queryType?.name, mutation: r.data.__schema.mutationType?.name }); break; }
        }
        if (!endpoint) return json({ status: "api_error", failedStep: "racine", message: "Lecture des types racines impossible.", steps });
      }
      const root = cache.get("__root");

      // Read ONE type, progressively simplified if complexity is exceeded.
      const readType = async (name: string): Promise<"ok" | "fail" | "timeout"> => {
        const n = JSON.stringify(name);
        const head = await gql(`${name} : nature`, endpoint, `{ __type(name: ${n}) { kind name description } }`);
        if (head.timeout) return "timeout";
        if (!head.data?.__type) return "fail";
        const t: any = { ...head.data.__type };
        const part = async (label: string, sel: string): Promise<any[] | null | "timeout"> => {
          const r = await gql(`${name} : ${label}`, endpoint, `{ __type(name: ${n}) { ${sel} } }`);
          if (r.timeout) return "timeout";
          if (!r.data?.__type) return r.complexity ? null : [];
          const key = Object.keys(r.data.__type)[0];
          return r.data.__type[key] ?? [];
        };
        if (t.kind === "ENUM") {
          const v = await part("valeurs", `enumValues(includeDeprecated: true) { name description }`);
          if (v === "timeout") return "timeout";
          t.enumValues = v ?? [];
        } else if (t.kind === "INPUT_OBJECT") {
          let v = await part("champs d'entrée", `inputFields { name description type { ${TR} } }`);
          if (v === "timeout") return "timeout";
          if (v === null) { v = await part("champs d'entrée (simplifié)", `inputFields { name type { ${TR} } }`); if (v === "timeout") return "timeout"; }
          t.inputFields = v ?? [];
        } else if (t.kind === "OBJECT" || t.kind === "INTERFACE") {
          let f = await part("champs", `fields(includeDeprecated: true) { name description type { ${TR} } }`);
          if (f === "timeout") return "timeout";
          if (f === null) { f = await part("champs (simplifié)", `fields(includeDeprecated: true) { name type { ${TR} } }`); if (f === "timeout") return "timeout"; }
          const a = await part("arguments", `fields(includeDeprecated: true) { name args { name type { ${TR} } } }`);
          if (a === "timeout") return "timeout";
          let argMap = new Map<string, any[]>();
          if (a === null) {
            // too complex: read args field-by-field is impossible via __type; fall back to arg names + shallow type
            const a2 = await part("arguments (simplifié)", `fields(includeDeprecated: true) { name args { name type { kind name ofType { kind name ofType { kind name } } } } }`);
            if (a2 === "timeout") return "timeout";
            (a2 ?? []).forEach((x: any) => argMap.set(x.name, x.args ?? []));
          } else (a ?? []).forEach((x: any) => argMap.set(x.name, x.args ?? []));
          t.fields = (f ?? []).map((x: any) => ({ ...x, args: argMap.get(x.name) ?? [] }));
        } else if (t.kind === "UNION") {
          const p = await part("types possibles", `possibleTypes { kind name }`);
          if (p === "timeout") return "timeout";
          t.possibleTypes = p ?? [];
        }
        await save(name, t);
        return "ok";
      };

      const named = (t: any): string | null => { while (t?.ofType) t = t.ofType; return t?.name ?? null; };
      const BUILTIN = new Set(["String", "Int", "Float", "Boolean", "ID"]);
      const KW = /order|stock|inventor|manufactur|production|assembl|bom|nomencl|component|routing|gamme|operation|variant|location|warehouse|reserv|shipment|deliver/i;
      const MAX_TYPES = 200;

      // Root Query (and Mutation names only, never executed)
      let stopped = false;
      for (const rn of [root.query, root.mutation].filter(Boolean)) {
        if (!cache.has(rn)) { const r = await readType(rn); if (r === "timeout") { stopped = true; break; } }
      }

      // Targeted missing definitions needed for the OF planning (read first, with their direct deps)
      const failed = new Set<string>();
      const relevant: string[] = [];
      const SEEDS = ["PaginatorInfo", "LineItemOrder", "LineItem", "OrderStatus", "ShippingStatus", "DeliveryStatus",
        "StockAllocationStatus", "BillOfMaterial", "BillOfMaterialPaginator", "QueryBillOfMaterialsWhereWhereConditions",
        "ManufacturingOrderStatus", "ManufacturingOrderOperationType", "ManufacturingOrderLine", "ManufacturingOrderStep",
        "ManufacturingRoutingStep", "ManufacturingOrderInput", "TransitionManufacturingOrderStepInput"];
      if (!stopped) {
        let frontier = [...SEEDS];
        const seenSeed = new Set<string>();
        for (let depth = 0; depth < 3 && frontier.length && !stopped; depth++) {
          const next: string[] = [];
          for (const n of frontier) {
            if (seenSeed.has(n) || BUILTIN.has(n) || n.startsWith("__")) continue;
            seenSeed.add(n);
            if (!cache.has(n)) {
              const r = await readType(n);
              if (r === "timeout") { stopped = true; break; }
              if (r === "fail") { failed.add(n); continue; }
            }
            const t = cache.get(n);
            for (const f of [...(t.fields ?? []), ...(t.inputFields ?? [])]) {
              const r = named(f.type);
              // follow input objects / enums always, objects only for BOM/OF/line structures
              if (r && (t.kind === "INPUT_OBJECT" || /Status|Type$|Input$|BillOfMaterial|ManufacturingOrder|Routing|Component/i.test(r))) next.push(r);
            }
          }
          frontier = next;
        }
      }

      if (!stopped && cache.has(root.query)) {
        const q = cache.get(root.query);
        const roots = (q.fields ?? []).filter((f: any) => KW.test(f.name));
        let frontier: string[] = [];
        for (const f of roots) {
          const n = named(f.type); if (n) frontier.push(n);
          for (const a of f.args ?? []) { const m = named(a.type); if (m) frontier.push(m); }
        }
        const seen = new Set<string>();
        for (let depth = 0; depth < 4 && frontier.length && !stopped; depth++) {
          const next: string[] = [];
          for (const n of frontier) {
            if (seen.has(n) || BUILTIN.has(n) || n.startsWith("__")) continue;
            seen.add(n);
            if (seen.size > MAX_TYPES) break;
            relevant.push(n);
            if (!cache.has(n)) {
              const r = await readType(n);
              if (r === "timeout") { stopped = true; break; }
              if (r === "fail") { failed.add(n); continue; }
            }
            const t = cache.get(n);
            // Dependencies: fields' return types, args' input types, input fields
            for (const f of [...(t.fields ?? []), ...(t.inputFields ?? [])]) {
              const r = named(f.type); if (r && (depth < 2 || KW.test(r) || /status|state|type|input|filter|page|connection|edge|node/i.test(r))) next.push(r);
              for (const a of f.args ?? []) { const m = named(a.type); if (m) next.push(m); }
            }
            (t.possibleTypes ?? []).forEach((p: any) => p.name && next.push(p.name));
          }
          frontier = next;
        }
      }

      const fmt = (t: any): string => !t ? "?" : t.kind === "NON_NULL" ? fmt(t.ofType) + "!" : t.kind === "LIST" ? `[${fmt(t.ofType)}]` : t.name;
      const complete = !stopped && failed.size === 0;
      const lines: string[] = [`# Endpoint: ${endpoint}`, `# Types lus: ${[...cache.keys()].filter((k) => k !== "__root").length}`,
        `# Statut: ${complete ? "complet" : "partiel — relancer pour reprendre"}`, ""];
      const typeNames = [root.query, root.mutation, ...[...cache.keys()].filter((k) => k !== "__root" && k !== root.query && k !== root.mutation).sort()].filter(Boolean);
      for (const n of typeNames) {
        const t = cache.get(n); if (!t) continue;
        if (n === root.mutation) {
          lines.push(`type ${n} {  # noms uniquement, jamais exécutées`);
          (t.fields ?? []).forEach((f: any) => lines.push(`  ${f.name}`)); lines.push("}"); continue;
        }
        if (t.kind === "SCALAR") { lines.push(`scalar ${t.name}`); continue; }
        if (t.kind === "ENUM") { lines.push(`enum ${t.name} {${t.description ? "  # " + t.description : ""}`); (t.enumValues ?? []).forEach((v: any) => lines.push(`  ${v.name}${v.description ? "  # " + v.description : ""}`)); lines.push("}"); continue; }
        if (t.kind === "UNION") { lines.push(`union ${t.name} = ${(t.possibleTypes ?? []).map((p: any) => p.name).join(" | ")}`); continue; }
        const kw = t.kind === "INPUT_OBJECT" ? "input" : t.kind === "INTERFACE" ? "interface" : "type";
        lines.push(`${kw} ${t.name} {${t.description ? "  # " + t.description : ""}`);
        for (const f of t.fields ?? t.inputFields ?? []) {
          const args = f.args?.length ? `(${f.args.map((a: any) => `${a.name}: ${fmt(a.type)}`).join(", ")})` : "";
          lines.push(`  ${f.name}${args}: ${fmt(f.type)}${f.description ? "  # " + f.description : ""}`);
        }
        lines.push("}");
      }
      if (failed.size) lines.push("", `# Types illisibles: ${[...failed].join(", ")}`);
      return json({ status: "success", partial: !complete, endpoint, typesCount: typeNames.length,
        failedTypes: [...failed], durationMs: Date.now() - t0, sdl: lines.join("\n"), steps });
    }


    const attempts: { endpoint: string; httpStatus: number | null; note: string }[] = [];
    for (const endpoint of ENDPOINTS) {
      let res: Response;
      try {
        res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ query: INTROSPECTION }),
        });
      } catch (e) {
        attempts.push({ endpoint, httpStatus: null, note: "Réseau: " + String((e as Error).message).slice(0, 150) });
        continue;
      }
      const text = await res.text();
      let body: any = null;
      try { body = JSON.parse(text); } catch { /* non-JSON */ }

      if (res.status === 401 || res.status === 403) {
        return json({ status: "auth_error", endpoint, httpStatus: res.status,
          message: "Erplain a refusé le token (authentification).", supportQuestions: SUPPORT_QUESTIONS, attempts });
      }
      if (res.status === 404 || !body) {
        attempts.push({ endpoint, httpStatus: res.status, note: body ? "Introuvable" : "Réponse non JSON" });
        continue;
      }
      const errMsgs: string[] = (body.errors ?? []).map((e: any) => String(e?.message ?? "")).slice(0, 5);
      if (!body.data?.__schema) {
        const isAuth = errMsgs.some((m) => /unauth|authenticat|token/i.test(m));
        return json({ status: isAuth ? "auth_error" : "introspection_unavailable", endpoint, httpStatus: res.status,
          message: isAuth ? "Erplain a refusé le token (authentification)." : "Connexion établie mais introspection GraphQL inaccessible.",
          errors: errMsgs, supportQuestions: SUPPORT_QUESTIONS, attempts });
      }
      const s = body.data.__schema;
      const userTypes = (s.types ?? []).filter((t: any) => !t.name.startsWith("__"));
      return json({
        status: "success", endpoint, httpStatus: res.status,
        message: "Connexion Erplain réussie, schéma GraphQL lu.",
        schema: {
          queries: (s.queryType?.fields ?? []).map((f: any) => f.name).sort(),
          mutations: (s.mutationType?.fields ?? []).map((f: any) => f.name).sort(),
          typesCount: userTypes.length,
          objectTypes: userTypes.filter((t: any) => t.kind === "OBJECT").map((t: any) => t.name).sort(),
        },
      });
    }
    return json({ status: "api_error", message: "Aucun endpoint GraphQL Erplain n'a répondu correctement.",
      attempts, supportQuestions: SUPPORT_QUESTIONS });
  } catch (e) {
    console.error("erplain-sync error:", (e as Error).message);
    return json({ status: "api_error", message: "Erreur interne de la fonction." }, 500);
  }
});

// BOM components without any row in the StockLevels list: re-read each one BY VARIANT ID and location (no SKU).
// 1) Variant.stock_levels → real rows (explicit values, even 0) are stored.
// 2) No row: Variant.on_hand/available/reserved(location_ids:[loc]) → explicit numbers returned by Erplain
//    for that location are stored as a confirmed level (0 = confirmed zero → shortage, not "unknown").
// 3) Null / error / stock not tracked → stays unknown, with the exact reason.
const RECENT_TYPES: Record<string, string> = { orders: "QueryOrdersWhereColumn", stocks: "QueryStockLevelsWhereColumn" };
const OPEN_ORDER = ["active", "pending_validation"];

// Start of a "recent" read: last completed sync minus 2 h margin, or N days (default 7, max 90).
async function recentSince(admin: any, days: unknown): Promise<string> {
  const fmt = (d: Date) => d.toISOString().slice(0, 19).replace("T", " ");
  const n = Number(days);
  if (Number.isFinite(n) && n > 0) return fmt(new Date(Date.now() - Math.min(n, 90) * 86400000));
  const { data } = await admin.from("erplain_sync_runs").select("finished_at").eq("status", "completed").not("finished_at", "is", null)
    .order("finished_at", { ascending: false }).limit(1).maybeSingle();
  const last = data?.finished_at ? new Date(data.finished_at).getTime() - 2 * 3600000 : 0;
  return fmt(new Date(Math.max(last, Date.now() - 7 * 86400000)));
}

async function checkMissingComponentStock(admin: any, gql: any, runId: string): Promise<string | null> {
  const { data: boms } = await admin.from("erplain_boms").select("components").eq("active", true).limit(5000);
  const ids = new Set<number>();
  for (const b of boms ?? []) for (const c of b.components ?? []) if (c?.component_id != null) ids.add(Number(c.component_id));
  if (!ids.size) return null;
  const { data: st } = await admin.from("erplain_stock_levels").select("variant_id").in("variant_id", [...ids]);
  const have = new Set((st ?? []).map((s: any) => Number(s.variant_id)));
  const missing = [...ids].filter((i) => !have.has(i));
  if (!missing.length) return null;
  const { data: ol } = await admin.from("erplain_order_lines").select("location_id,location_label").not("location_id", "is", null).limit(5000);
  const locs = new Map<number, string | null>();
  (ol ?? []).forEach((r: any) => locs.set(Number(r.location_id), r.location_label ?? null));
  const locIds = [...locs.keys()].sort((a, b) => a - b);
  const now = new Date().toISOString();
  const confirmed: string[] = [], unknown: string[] = [];
  const LIMIT = 40;
  for (const id of missing.slice(0, LIMIT)) {
    const perLoc = locIds.map((l, i) => `l${i}_on: on_hand(location_ids: [${l}]) l${i}_av: available(location_ids: [${l}]) l${i}_re: reserved(location_ids: [${l}]) l${i}_in: incoming(location_ids: [${l}])`).join(" ");
    const r = await gql(`Stock variante ${id}`, `{ Variant(id: ${id}) { id sku label type active track_inventory stock_levels(first: 50) { data { id on_hand available reserved incoming location { id label } } } ${perLoc} } }`);
    const v = r.data?.Variant;
    if (!v) { unknown.push(`${id} (lecture impossible${r.errors?.length ? " : " + r.errors[0] : " : variante absente de la réponse"})`); continue; }
    const name = `${id} « ${v.label ?? "?"} »`;
    const rows: any[] = [];
    for (const s of v.stock_levels?.data ?? []) rows.push({ id: Number(s.id), variant_id: id, sku: v.sku ?? null, variant_label: v.label ?? null, location_id: s.location?.id ?? null, location_label: s.location?.label ?? null, on_hand: s.on_hand == null ? null : Number(s.on_hand), available: s.available == null ? null : Number(s.available), reserved: s.reserved == null ? null : Number(s.reserved), incoming: s.incoming == null ? null : Number(s.incoming), run_id: runId, synced_at: now });
    let source = "ligne de stock Erplain";
    if (!rows.length && v.track_inventory !== false) {
      locIds.forEach((l, i) => {
        const on = v[`l${i}_on`], av = v[`l${i}_av`];
        if (on == null || av == null) return; // not explicitly returned: no conclusion
        // Synthetic negative id: never collides with Erplain StockLevel ids.
        rows.push({ id: -(id * 1000 + i + 1), variant_id: id, sku: v.sku ?? null, variant_label: v.label ?? null, location_id: l, location_label: locs.get(l) ?? null, on_hand: Number(on), available: Number(av), reserved: v[`l${i}_re`] == null ? null : Number(v[`l${i}_re`]), incoming: v[`l${i}_in`] == null ? null : Number(v[`l${i}_in`]), run_id: runId, synced_at: now });
      });
      source = "stock de la variante par emplacement";
    }
    if (rows.length) {
      const { error } = await admin.from("erplain_stock_levels").upsert(rows, { onConflict: "id" });
      if (error) { unknown.push(`${name} (enregistrement impossible : ${error.message})`); continue; }
      confirmed.push(`${name} : ${rows.map((x) => `${x.location_label ?? x.location_id} réel ${x.on_hand} / dispo ${x.available}`).join(", ")} (${source})`);
    } else {
      const why = v.track_inventory === false ? "suivi de stock désactivé dans Erplain" : r.errors?.length ? `Erplain : ${r.errors[0]}` : "aucune ligne et aucune valeur par emplacement renvoyée";
      unknown.push(`${name} (SKU ${v.sku ?? "aucun"}, type ${v.type ?? "?"} : ${why})`);
    }
  }
  const parts: string[] = [];
  if (confirmed.length) parts.push(`Stock composants relu par identifiant de variante (${confirmed.length}) : ${confirmed.join(" ; ")}. Un 0 renvoyé par Erplain est un stock confirmé à zéro → pénurie.`);
  if (unknown.length) parts.push(`Stock composants toujours inconnu (${unknown.length}) : ${unknown.join(" ; ")}. Sans valeur explicite d'Erplain, rien n'est supposé à 0.`);
  if (missing.length > LIMIT) parts.push(`${missing.length - LIMIT} autre(s) composant(s) sans ligne non relus (limite ${LIMIT} par synchro).`);
  return parts.join(" ") || null;
}
