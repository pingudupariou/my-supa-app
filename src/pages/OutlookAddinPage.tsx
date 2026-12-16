import { useCallback, useEffect, useRef, useState } from 'react';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { AlertTriangle, CheckCircle2, Loader2, Plus, RefreshCw, Search, Trash2 } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { NovarideLogo } from '@/components/ui/NovarideLogo';
import { loadOffice, readMail, type Mail } from '@/components/outlook/officeMail';
import { blockers, toPayload, type DraftCustomer, type DraftLine } from '@/components/outlook/orderDraft';

async function api<T = any>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('outlook-order', { body });
  if (error) {
    let msg = error.message;
    if (error instanceof FunctionsHttpError) { try { const j = await error.context.json(); msg = typeof j?.error === 'string' ? j.error : msg; } catch { /* keep */ } }
    throw new Error(msg === 'Forbidden' ? "Votre compte n'a pas le droit de créer des commandes depuis Outlook." : msg);
  }
  return data as T;
}

let seq = 0;
const newKey = () => `l${++seq}`;

function Picker({ kind, placeholder, onPick }: { kind: 'search_products' | 'search_customers'; placeholder: string; onPick: (r: any) => void }) {
  const [q, setQ] = useState(''); const [results, setResults] = useState<any[] | null>(null); const [busy, setBusy] = useState(false);
  const last = useRef(0);
  useEffect(() => {
    if (q.trim().length < 2) { setResults(null); return; }
    const id = ++last.current;
    const t = setTimeout(async () => {
      setBusy(true);
      try { const r = await api<{ results: any[] }>({ action: kind, q: q.trim() }); if (id === last.current) setResults(r.results ?? []); }
      catch { if (id === last.current) setResults([]); }
      finally { if (id === last.current) setBusy(false); }
    }, 300);
    return () => clearTimeout(t);
  }, [q, kind]);
  return <div className="space-y-1">
    <div className="relative">
      <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
      <Input className="h-9 pl-8" value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
      {busy && <Loader2 className="absolute right-2 top-2.5 h-4 w-4 animate-spin text-muted-foreground" />}
    </div>
    {results && <ul className="max-h-40 overflow-auto rounded-md border bg-background text-sm">
      {results.length === 0 && <li className="p-2 text-muted-foreground">Aucun résultat</li>}
      {results.map((r) => <li key={r.variant_id ?? r.customer_id}>
        <button type="button" className="w-full px-2 py-1.5 text-left hover:bg-muted" onClick={() => { onPick(r); setQ(''); setResults(null); }}>
          {kind === 'search_products' ? <><span className="font-medium">{r.sku}</span><span className="block truncate text-xs text-muted-foreground">{r.label}</span></> : r.customer_name}
        </button>
      </li>)}
    </ul>}
  </div>;
}

function SignIn() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  return <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); setBusy(true); setError(''); const r = await signIn(email.trim(), password); if (r.error) setError('Identifiants incorrects.'); setBusy(false); }}>
    <p className="text-sm text-muted-foreground">Connectez-vous une fois avec votre compte NOVARIDE Intelligence.</p>
    <div className="space-y-1"><Label htmlFor="oe">E-mail</Label><Input id="oe" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
    <div className="space-y-1"><Label htmlFor="op">Mot de passe</Label><Input id="op" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></div>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <Button type="submit" className="w-full" disabled={busy}>{busy && <Loader2 className="animate-spin" />}Se connecter</Button>
  </form>;
}

type Analysis = { messageKey: string | null; existing: any; writeEnabled: boolean; is_order: boolean; extracted: { company: string | null; reference: string | null }; suggestions: any[]; remarks: string[]; ignoredAttachments: string[] };

export default function OutlookAddinPage() {
  const { user, loading, signOut } = useAuth();
  const [office, setOffice] = useState<any | null | undefined>(undefined);
  const [access, setAccess] = useState<{ allowed: boolean; writeEnabled: boolean } | null>(null);
  const [mail, setMail] = useState<Mail | null>(null);
  const [pasted, setPasted] = useState('');
  const [busy, setBusy] = useState<'' | 'analyze' | 'check' | 'create'>('');
  const [error, setError] = useState('');
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [customer, setCustomer] = useState<DraftCustomer>(null);
  const [customerHow, setCustomerHow] = useState('');
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [check, setCheck] = useState<any | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [done, setDone] = useState<any | null>(null);

  useEffect(() => { loadOffice().then(setOffice); }, []);
  useEffect(() => { if (user) api({ action: 'access' }).then(setAccess).catch((e) => setError(e.message)); else setAccess(null); }, [user]);
  const touch = () => { setCheck(null); setConfirmed(false); };

  const analyze = useCallback(async () => {
    setBusy('analyze'); setError(''); setAnalysis(null); setDone(null); setCheck(null); setConfirmed(false);
    try {
      const m: Mail = office ? await readMail(office) : { id: null, internetMessageId: `manuel-${Date.now()}`, subject: '', fromEmail: null, fromName: null, body: pasted, attachments: [], skipped: [] };
      setMail(m);
      const r = await api<any>({ action: 'analyze', message: { id: m.id, internetMessageId: m.internetMessageId, subject: m.subject, fromEmail: m.fromEmail, fromName: m.fromName, body: m.body.slice(0, 200000) }, attachments: m.attachments });
      if (r.status !== 'success') throw new Error(r.message ?? "L'analyse a échoué.");
      setAnalysis(r);
      setCustomer(r.customer ? { customer_id: r.customer.customer_id, name: r.customer.name } : null);
      setCustomerHow(r.customer ? "Reconnu par l'adresse de l'expéditeur" : '');
      setLines((r.lines ?? []).map((l: any) => ({ ...l, key: newKey() })));
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(''); }
  }, [office, pasted]);

  const send = async (confirm: boolean) => {
    if (!analysis?.messageKey || !customer) return;
    setBusy(confirm ? 'create' : 'check'); setError('');
    try {
      const r = await api<any>({ action: 'create', confirm, messageKey: analysis.messageKey, subject: mail?.subject || null, fromEmail: mail?.fromEmail || null, customerId: customer.customer_id, lines: toPayload(lines) });
      if (r.status === 'created' || r.status === 'already') setDone(r); else setCheck(r);
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(''); }
  };

  const setLine = (key: string, patch: Partial<DraftLine>) => { setLines((p) => p.map((l) => (l.key === key ? { ...l, ...patch } : l))); touch(); };
  const todo = blockers(customer, lines);

  if (loading || office === undefined) return <main className="flex min-h-screen items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-primary" /></main>;

  return <main className="mx-auto min-h-screen max-w-xl space-y-4 bg-background p-3 text-sm">
    <header className="flex items-center justify-between gap-2 border-b pb-2">
      <div className="flex items-center gap-2"><NovarideLogo className="h-6 w-auto" /><h1 className="font-semibold">Commande Erplain</h1></div>
      {user && <button type="button" className="text-xs text-muted-foreground underline" onClick={() => signOut()}>Déconnexion</button>}
    </header>

    {!user ? <SignIn /> : access && !access.allowed ? <Alert variant="destructive"><AlertDescription>Votre compte n'a pas le droit de créer des commandes depuis Outlook. Demandez à un administrateur le droit « Commandes Outlook ».</AlertDescription></Alert> : <>
      {error && <Alert variant="destructive"><AlertTriangle className="h-4 w-4" /><AlertDescription>{error}</AlertDescription></Alert>}

      {done ? <section className="space-y-3">
        <Alert><CheckCircle2 className="h-4 w-4" /><AlertDescription>
          {done.status === 'created' ? <>Commande <strong>{done.order?.label ?? done.order?.id}</strong> créée dans Erplain{done.expected ? ' en attente de validation' : ''}. Validez-la dans Erplain.</> : done.message}
          {done.status === 'created' && done.order?.live && <span className="mt-1 block text-xs text-muted-foreground">Commande {done.order.live}.</span>}
          {done.status === 'created' && done.warnings?.length > 0 && <ul className="mt-1 list-disc pl-4 text-xs text-destructive">{done.warnings.map((w: string) => <li key={w}>{w}</li>)}</ul>}
          {done.status === 'created' && !done.expected && <span className="mt-1 block text-destructive">Erplain indique le statut « {done.order?.status ?? 'inconnu'} » : vérifiez la commande.</span>}
        </AlertDescription></Alert>
      </section> : !analysis ? <section className="space-y-3">
        {office ? <p className="text-muted-foreground">L'e-mail ouvert et ses pièces jointes (PDF, image, Excel) seront lus pour préparer la commande. Rien n'est créé avant votre validation.</p> : <>
          <p className="text-muted-foreground">Ce panneau s'utilise depuis Outlook. Hors Outlook, collez ici le texte d'une commande pour l'essayer.</p>
          <Textarea aria-label="Texte de la commande" rows={8} value={pasted} onChange={(e) => setPasted(e.target.value)} placeholder="Bonjour, merci de nous livrer 10 × …" />
        </>}
        <Button className="w-full" onClick={analyze} disabled={!!busy || (!office && pasted.trim().length < 10)}>{busy === 'analyze' && <Loader2 className="animate-spin" />}{busy === 'analyze' ? 'Lecture en cours…' : "Analyser l'e-mail"}</Button>
      </section> : <section className="space-y-4">
        {analysis.existing && <Alert><AlertDescription>{analysis.existing.status === 'created' ? `Cet e-mail a déjà donné la commande ${analysis.existing.erplain_order_label ?? analysis.existing.erplain_order_id}. Vous pouvez en créer une autre.` : "Un envoi précédent pour cet e-mail est resté sans réponse d'Erplain : vérifiez dans Erplain qu'il n'a pas déjà créé la commande."}</AlertDescription></Alert>}
        {!analysis.is_order && <Alert><AlertDescription>Aucune commande n'a été trouvée dans cet e-mail. Vous pouvez saisir les lignes à la main.</AlertDescription></Alert>}
        {[...(mail?.skipped ?? []), ...analysis.ignoredAttachments].length > 0 && <p className="text-xs text-muted-foreground">Pièces jointes non lues : {[...(mail?.skipped ?? []), ...analysis.ignoredAttachments].join(', ')}</p>}

        <div className="space-y-2">
          <h2 className="font-semibold">Client</h2>
          {customer ? <div className="flex items-start justify-between gap-2 rounded-md border p-2">
            <div><p className="font-medium">{customer.name ?? `Client ${customer.customer_id}`}</p><p className="text-xs text-muted-foreground">{customerHow}</p></div>
            <Button variant="ghost" size="sm" onClick={() => { setCustomer(null); touch(); }}>Changer</Button>
          </div> : <>
            {analysis.extracted.company && <p className="text-xs text-muted-foreground">Lu dans l'e-mail : {analysis.extracted.company}</p>}
            {analysis.suggestions.length > 0 && <div className="flex flex-wrap gap-1">{analysis.suggestions.map((s) => <Button key={s.customer_id} variant="outline" size="sm" onClick={() => { setCustomer({ customer_id: String(s.customer_id), name: s.customer_name }); setCustomerHow('Choisi par vous'); touch(); }}>{s.customer_name}</Button>)}</div>}
            <Picker kind="search_customers" placeholder="Chercher un client Erplain" onPick={(r) => { setCustomer({ customer_id: String(r.customer_id), name: r.customer_name }); setCustomerHow('Choisi par vous'); touch(); }} />
          </>}
          {analysis.extracted.reference && <p className="text-xs text-muted-foreground">Référence du client : {analysis.extracted.reference}</p>}
        </div>

        <div className="space-y-2">
          <h2 className="font-semibold">Lignes ({lines.length})</h2>
          {lines.map((l) => <div key={l.key} className={`space-y-2 rounded-md border p-2 ${!l.variant_id ? 'border-destructive' : ''}`}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                {l.variant_id ? <><p className="break-words font-medium">{l.sku}</p><p className="truncate text-xs text-muted-foreground">{l.label}</p></> : <p className="break-words font-medium text-destructive">{l.reference || l.description || 'Nouvelle ligne'}</p>}
                {l.variant_id && l.reference && l.reference !== l.sku && <p className="text-xs text-muted-foreground">Lu : {l.reference}</p>}
                {l.issues.map((i) => <p key={i} className="text-xs text-destructive">{i}</p>)}
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Input className="h-9 w-20 text-right" type="number" min={1} step={1} inputMode="numeric" aria-label={`Quantité ${l.sku ?? l.reference ?? ''}`} value={l.quantity ?? ''}
                  onChange={(e) => setLine(l.key, { quantity: e.target.value === '' ? null : Number(e.target.value), issues: l.issues.filter((i) => i !== 'Quantité à préciser') })} />
                <Button variant="ghost" size="icon" aria-label={`Supprimer la ligne ${l.sku ?? l.reference ?? ''}`} onClick={() => { setLines((p) => p.filter((x) => x.key !== l.key)); touch(); }}><Trash2 /></Button>
              </div>
            </div>
            {l.variant_id ? <button type="button" className="text-xs underline text-muted-foreground" onClick={() => setLine(l.key, { variant_id: null, sku: null, label: null })}>Changer de produit</button>
              : <Picker kind="search_products" placeholder="Chercher la référence ou l'EAN" onPick={(r) => setLine(l.key, { variant_id: String(r.variant_id), sku: r.sku, label: r.label, issues: r.erplain_active === false ? ['Produit inactif dans Erplain'] : [] })} />}
          </div>)}
          <Button variant="outline" size="sm" onClick={() => { setLines((p) => [...p, { key: newKey(), reference: null, description: null, quantity: 1, variant_id: null, sku: null, label: null, issues: [] }]); touch(); }}><Plus />Ajouter une ligne</Button>
        </div>

        {analysis.remarks.length > 0 && <div className="rounded-md border bg-muted/40 p-2"><p className="font-medium">À vérifier</p><ul className="list-disc pl-4 text-xs">{analysis.remarks.map((r) => <li key={r}>{r}</li>)}</ul></div>}

        <div className="space-y-2 border-t pt-3">
          {todo.length > 0 && <ul className="text-xs text-destructive">{todo.map((t) => <li key={t}>{t}</li>)}</ul>}
          {!check && <Button className="w-full" disabled={!!busy || todo.length > 0} onClick={() => send(false)}>{busy === 'check' && <Loader2 className="animate-spin" />}Vérifier la commande</Button>}
          {check && check.status === 'dry_run' && <div className="space-y-2">
            <p className="text-xs text-muted-foreground">Commande en attente de validation pour <strong>{check.preview.customer.name ?? check.preview.customer.id}</strong> : {check.preview.lines.length} ligne(s), {check.preview.lines.reduce((s: number, l: any) => s + l.quantity, 0)} unité(s). {check.preview.total != null ? <>Total HT au tarif Erplain du client : <strong>{Number(check.preview.total).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>.</> : 'Les prix seront ceux du client dans Erplain.'}</p>
            {check.preview.tax && <p className="text-xs text-muted-foreground">TVA : <strong>{check.preview.tax}</strong>{check.preview.noTax?.length > 0 && <> — sans TVA : {check.preview.noTax.join(', ')}</>}.</p>}
            {check.preview.warnings?.length > 0 && <ul className="list-disc pl-4 text-xs text-destructive">{check.preview.warnings.map((w: string) => <li key={w}>{w}</li>)}</ul>}
            {check.writeEnabled ? <>
              <label className="flex items-start gap-2"><Checkbox className="mt-0.5" checked={confirmed} onCheckedChange={(v) => setConfirmed(v === true)} aria-label="Je confirme la création dans Erplain" />Je confirme la création de cette commande dans Erplain.</label>
              <Button className="w-full" disabled={!!busy || !confirmed} onClick={() => send(true)}>{busy === 'create' && <Loader2 className="animate-spin" />}Valider et créer dans Erplain</Button>
            </> : <Alert><AlertDescription>Simulation réussie. La création réelle n'est pas encore activée sur le serveur : rien n'a été envoyé à Erplain.</AlertDescription></Alert>}
          </div>}
          {check && check.status !== 'dry_run' && <Alert variant="destructive"><AlertDescription>{check.message}{check.reasons?.length ? <ul className="mt-1 list-disc pl-4">{check.reasons.map((r: string) => <li key={r}>{r}</li>)}</ul> : null}</AlertDescription></Alert>}
          {['busy', 'failed'].includes(check?.status) && <Button className="w-full" variant="outline" disabled={!!busy} onClick={() => send(false)}>{busy === 'check' && <Loader2 className="animate-spin" />}Réessayer la vérification</Button>}
        </div>
      </section>}

      {(analysis || done) && <Button variant="ghost" size="sm" onClick={() => { setAnalysis(null); setDone(null); setCheck(null); setError(''); }}><RefreshCw />Relire l'e-mail</Button>}
    </>}
  </main>;
}
