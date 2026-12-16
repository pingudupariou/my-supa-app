// Reads the open Outlook e-mail through Office.js. Outside Outlook, inOutlook() is false and the panel offers pasted text.
export type MailAttachment = { name: string; contentType: string; base64: string };
export type Mail = { id: string | null; internetMessageId: string | null; subject: string; fromEmail: string | null; fromName: string | null; body: string; attachments: MailAttachment[]; skipped: string[] };

const OFFICE_JS = 'https://appsforoffice.microsoft.com/lib/1/hosted/office.js';
const MAX_ATTACHMENTS = 5;
const MAX_BASE64 = 5_500_000; // ~4 Mo par pièce jointe
type OfficeNs = any;
let ready: Promise<OfficeNs | null> | null = null;

/** Loads Office.js once. It deletes history.pushState/replaceState, which the app's router needs: put them back. */
export function loadOffice(): Promise<OfficeNs | null> {
  if (ready) return ready;
  ready = new Promise((resolve) => {
    const { pushState, replaceState } = window.history;
    const restore = () => { window.history.pushState = pushState; window.history.replaceState = replaceState; };
    const s = document.createElement('script');
    s.src = OFFICE_JS;
    s.onerror = () => { restore(); resolve(null); };
    s.onload = () => {
      const Office = (window as any).Office;
      if (!Office?.onReady) { restore(); return resolve(null); }
      Office.onReady((info: any) => { restore(); resolve(info?.host ? Office : null); });
    };
    document.head.appendChild(s);
  });
  return ready;
}

const call = <T,>(fn: (cb: (r: any) => void) => void): Promise<T> => new Promise((resolve, reject) =>
  fn((r) => (r.status === 'succeeded' ? resolve(r.value as T) : reject(new Error(r.error?.message ?? 'Lecture Outlook impossible')))));

export async function readMail(Office: OfficeNs): Promise<Mail> {
  const item = Office.context?.mailbox?.item;
  if (!item) throw new Error("Aucun e-mail ouvert.");
  const body = await call<string>((cb) => item.body.getAsync(Office.CoercionType.Text, cb));
  const attachments: MailAttachment[] = []; const skipped: string[] = [];
  const files = (item.attachments ?? []).filter((a: any) => !a.isInline);
  for (const a of files) {
    if (attachments.length >= MAX_ATTACHMENTS || typeof item.getAttachmentContentAsync !== 'function') { skipped.push(a.name); continue; }
    try {
      const c = await call<{ content: string; format: string }>((cb) => item.getAttachmentContentAsync(a.id, cb));
      if (c.format !== 'base64' || c.content.length > MAX_BASE64) { skipped.push(a.name); continue; }
      attachments.push({ name: a.name, contentType: a.contentType ?? '', base64: c.content });
    } catch { skipped.push(a.name); }
  }
  return { id: item.itemId ?? null, internetMessageId: item.internetMessageId ?? null, subject: item.subject ?? '',
    fromEmail: item.from?.emailAddress ?? null, fromName: item.from?.displayName ?? null, body, attachments, skipped };
}
