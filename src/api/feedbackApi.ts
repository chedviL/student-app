import { supabase } from "../lib/supabaseClient";

export const FEEDBACK_EMAIL = "ch0556731857@gmail.com";

// FormSubmit מעביר את הטופס כמייל לכתובת שלמעלה, בלי צורך בשרת.
// בפעם הראשונה תגיע למייל בקשת אישור (Activate) — יש ללחוץ עליה פעם אחת.
const ENDPOINT = `https://formsubmit.co/ajax/${FEEDBACK_EMAIL}`;

export type FeedbackType = "bug" | "improvement" | "other";

// ── attachments (private bucket, see supabase/migration_v11_feedback_attachments.sql)

export const ATTACHMENT_BUCKET = "feedback-attachments";
export const MAX_ATTACHMENTS = 5;
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
/** How long the link in the email works (days). */
export const ATTACHMENT_LINK_DAYS = 180;

const ALLOWED: Record<string, string> = {
  "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/webp": "webp",
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
};
export const ATTACHMENT_ACCEPT = Object.keys(ALLOWED).join(",") + ",.png,.jpg,.jpeg,.gif,.webp,.pdf,.docx,.xlsx";

export interface UploadedAttachment { name: string; url: string; size: number }

/** Why a file cannot be attached, or "" when it can. */
export function attachmentProblem(file: File): string {
  if (!ALLOWED[file.type]) return `${file.name}: אפשר לצרף רק תמונה, PDF, Word או Excel`;
  if (file.size > MAX_ATTACHMENT_BYTES) return `${file.name}: הקובץ גדול מ-10MB`;
  if (file.size === 0) return `${file.name}: הקובץ ריק`;
  return "";
}

export function fmtBytes(n: number): string {
  return n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)}MB` : `${Math.max(1, Math.round(n / 1024))}KB`;
}

/** Uploads into the user's own folder and returns a time-limited link per file. */
export async function uploadAttachments(files: File[], userId: string): Promise<UploadedAttachment[]> {
  const day = new Date().toISOString().slice(0, 10);
  const out: UploadedAttachment[] = [];
  for (const file of files) {
    const ext = ALLOWED[file.type] || "bin";
    const rand = crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const path = `${userId}/${day}/${rand}.${ext}`;
    const up = await supabase.storage.from(ATTACHMENT_BUCKET).upload(path, file, { contentType: file.type, upsert: false });
    if (up.error) throw new Error(`העלאת הקובץ ${file.name} נכשלה`);
    const signed = await supabase.storage.from(ATTACHMENT_BUCKET).createSignedUrl(path, ATTACHMENT_LINK_DAYS * 86400);
    if (signed.error || !signed.data?.signedUrl) throw new Error(`יצירת קישור לקובץ ${file.name} נכשלה`);
    out.push({ name: file.name, url: signed.data.signedUrl, size: file.size });
  }
  return out;
}

export const FEEDBACK_TYPE_LABELS: Record<FeedbackType, string> = {
  bug: "דיווח על תקלה",
  improvement: "בקשה לשיפור",
  other: "אחר",
};

export interface FeedbackPayload {
  type: FeedbackType;
  title: string;
  description: string;
  page?: string;
  reporterName?: string;
  reporterEmail?: string;
  attachments?: UploadedAttachment[];
}

export async function sendFeedback(payload: FeedbackPayload): Promise<void> {
  const typeLabel = FEEDBACK_TYPE_LABELS[payload.type];
  const body = {
    _subject: `[מערכת תלמידים] ${typeLabel}: ${payload.title}`,
    _template: "table",
    _captcha: "false",
    ...(payload.reporterEmail ? { _replyto: payload.reporterEmail } : {}),
    "סוג פנייה": typeLabel,
    "כותרת": payload.title,
    "תיאור": payload.description,
    "עמוד": payload.page || "—",
    "שם המדווח": payload.reporterName || "—",
    "מייל המדווח": payload.reporterEmail || "—",
    ...(payload.attachments?.length
      ? { "קבצים מצורפים": payload.attachments.map((a) => `${a.name} (${fmtBytes(a.size)}): ${a.url}`).join("\n") }
      : {}),
    "דפדפן": navigator.userAgent,
    "תאריך": new Date().toLocaleString("he-IL"),
  };

  let res: Response;
  try {
    res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("לא ניתן היה להתחבר לשירות השליחה. בדקו את החיבור לאינטרנט.");
  }

  const data = await res.json().catch(() => null);
  if (!res.ok || (data && (data.success === false || data.success === "false"))) {
    throw new Error("השליחה נכשלה. נסו שוב או שלחו מייל ישירות.");
  }
}

export function buildMailtoLink(payload: FeedbackPayload): string {
  const subject = `[מערכת תלמידים] ${FEEDBACK_TYPE_LABELS[payload.type]}: ${payload.title}`;
  const text = `${payload.description}\n\nעמוד: ${payload.page || "—"}\nשם: ${payload.reporterName || "—"}`;
  return `mailto:${FEEDBACK_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
}
