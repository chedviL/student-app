import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Bug, Lightbulb, MessageSquare, Send, CheckCircle2, Mail, Paperclip, X, FileText } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { getMyProfile } from "../api/tuitionApi";
import {
  sendFeedback,
  buildMailtoLink,
  uploadAttachments,
  attachmentProblem,
  fmtBytes,
  ATTACHMENT_ACCEPT,
  MAX_ATTACHMENTS,
  FEEDBACK_EMAIL,
  type FeedbackType,
  type FeedbackPayload,
} from "../api/feedbackApi";
import "./FeedbackPage.css";

const TYPES: { value: FeedbackType; label: string; hint: string; icon: typeof Bug }[] = [
  { value: "bug", label: "דיווח על תקלה", hint: "משהו לא עובד כמו שצריך", icon: Bug },
  { value: "improvement", label: "בקשה לשיפור", hint: "רעיון או תוספת שתעזור לעבודה", icon: Lightbulb },
  { value: "other", label: "אחר", hint: "כל הערה או שאלה אחרת", icon: MessageSquare },
];

const PAGE_NAMES: Record<string, string> = {
  "/": "בית",
  "/search": "חיפוש",
  "/database": "מסד נתונים",
  "/edit": "עריכה",
  "/alumni": "בוגרים",
  "/payments": "תשלומים",
  "/engaged": "מאורסים",
  "/ai": "עוזר AI",
};

function describePage(path: string): string {
  if (!path) return "";
  if (PAGE_NAMES[path]) return `${PAGE_NAMES[path]} (${path})`;
  if (path.startsWith("/student/") && path.endsWith("/tuition")) return `שכר לימוד (${path})`;
  if (path.startsWith("/student/")) return `כרטיס תלמיד (${path})`;
  if (path.startsWith("/alumni/")) return `כרטיס בוגר (${path})`;
  return path;
}

export default function FeedbackPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const fromPage = (location.state as { from?: string } | null)?.from ?? "";

  const [type, setType] = useState<FeedbackType>("bug");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [page, setPage] = useState(describePage(fromPage));
  const [name, setName] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [fileError, setFileError] = useState("");
  const [uploadFailed, setUploadFailed] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const previews = useRef(new Map<File, string>());

  // free the image previews when files go away
  useEffect(() => () => { previews.current.forEach((u) => URL.revokeObjectURL(u)); }, []);
  function previewOf(f: File): string {
    if (!f.type.startsWith("image/")) return "";
    let u = previews.current.get(f);
    if (!u) { u = URL.createObjectURL(f); previews.current.set(f, u); }
    return u;
  }

  function addFiles(list: File[]) {
    const problems: string[] = [];
    const next = [...files];
    for (const f of list) {
      const p = attachmentProblem(f);
      if (p) { problems.push(p); continue; }
      if (next.length >= MAX_ATTACHMENTS) { problems.push(`אפשר לצרף עד ${MAX_ATTACHMENTS} קבצים`); break; }
      next.push(f);
    }
    setFiles(next);
    setFileError(problems.join(" · "));
    setUploadFailed(false);
  }

  function removeFile(f: File) {
    const u = previews.current.get(f);
    if (u) { URL.revokeObjectURL(u); previews.current.delete(f); }
    setFiles((list) => list.filter((x) => x !== f));
    setFileError("");
    setUploadFailed(false);
  }

  // a screenshot pasted with Ctrl+V anywhere in the form
  function handlePaste(e: React.ClipboardEvent) {
    const pasted = Array.from(e.clipboardData?.files ?? []);
    if (!pasted.length) return;
    e.preventDefault();
    const t = new Date();
    const stamp = `${String(t.getHours()).padStart(2, "0")}-${String(t.getMinutes()).padStart(2, "0")}-${String(t.getSeconds()).padStart(2, "0")}`;
    addFiles(pasted.map((f, i) => (f.name && f.name !== "image.png")
      ? f
      : new File([f], `צילום מסך ${stamp}${pasted.length > 1 ? `-${i + 1}` : ""}.${(f.type.split("/")[1] || "png").replace("jpeg", "jpg")}`, { type: f.type })));
  }

  useEffect(() => {
    getMyProfile().then((p) => { if (p) setName((n) => n || p.displayName || ""); }).catch(() => {});
  }, []);

  const payload: FeedbackPayload = {
    type,
    title: title.trim(),
    description: description.trim(),
    page: page.trim(),
    reporterName: name.trim(),
    reporterEmail: user?.email ?? undefined,
  };

  const [stage, setStage] = useState<"" | "upload" | "send">("");

  async function submit(withFiles: boolean) {
    if (!payload.title || !payload.description) {
      setError("יש למלא כותרת ותיאור.");
      return;
    }
    setError("");
    setUploadFailed(false);
    setSending(true);
    try {
      let attachments;
      if (withFiles && files.length) {
        if (!user?.id) throw new Error("כדי לצרף קבצים צריך להיות מחובר/ת.");
        setStage("upload");
        try {
          attachments = await uploadAttachments(files, user.id);
        } catch (err) {
          setUploadFailed(true);
          throw err;
        }
      }
      setStage("send");
      await sendFeedback({ ...payload, attachments });
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "השליחה נכשלה.");
    } finally {
      setSending(false);
      setStage("");
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    submit(true);
  }

  function resetForm() {
    setTitle("");
    setDescription("");
    setType("bug");
    setSent(false);
    previews.current.forEach((u) => URL.revokeObjectURL(u));
    previews.current.clear();
    setFiles([]);
    setFileError("");
  }

  if (sent) {
    return (
      <div className="feedback-page">
        <div className="feedback-card feedback-success">
          <CheckCircle2 size={56} />
          <h2>תודה! הפנייה נשלחה</h2>
          <p>הפנייה התקבלה ותטופל בהקדם.</p>
          <div className="feedback-success-actions">
            <button className="feedback-btn" onClick={resetForm}>שליחת פנייה נוספת</button>
            <button className="feedback-btn secondary" onClick={() => navigate(fromPage || "/")}>חזרה</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="feedback-page">
      <div className="feedback-card">
        <header className="feedback-header">
          <h1>דיווח על תקלה / בקשה לשיפור</h1>
          <p>נתקלתם בבעיה? יש לכם רעיון שיקל על העבודה? כתבו כאן והפנייה תישלח ישירות למפתח המערכת.</p>
        </header>

        <form onSubmit={handleSubmit} className="feedback-form" onPaste={handlePaste}>
          <div className="feedback-types" role="radiogroup" aria-label="סוג פנייה">
            {TYPES.map(({ value, label, hint, icon: Icon }) => (
              <button
                type="button"
                key={value}
                role="radio"
                aria-checked={type === value}
                className={`feedback-type${type === value ? " selected" : ""}`}
                onClick={() => setType(value)}
              >
                <Icon size={22} />
                <span className="feedback-type-label">{label}</span>
                <span className="feedback-type-hint">{hint}</span>
              </button>
            ))}
          </div>

          <label className="feedback-field">
            <span>כותרת *</span>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={120}
              placeholder={type === "bug" ? "לדוגמה: כפתור השמירה בעריכה לא מגיב" : "תיאור קצר של הבקשה"}
              required
            />
          </label>

          <label className="feedback-field">
            <span>תיאור מפורט *</span>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={7}
              maxLength={5000}
              placeholder={
                type === "bug"
                  ? "מה עשיתם? מה ציפיתם שיקרה? מה קרה בפועל? אם הופיעה הודעת שגיאה — העתיקו אותה לכאן."
                  : "תארו מה הייתם רוצים שיתווסף או ישתנה, ולמה זה יעזור."
              }
              required
            />
          </label>

          <div className="feedback-field">
            <span>צירוף קבצים <small>(לא חובה)</small></span>
            <div
              className={`feedback-drop${dragging ? " dragging" : ""}`}
              onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => { e.preventDefault(); setDragging(false); addFiles(Array.from(e.dataTransfer.files)); }}
            >
              <button type="button" className="feedback-btn secondary feedback-attach-btn"
                onClick={() => fileInput.current?.click()} disabled={files.length >= MAX_ATTACHMENTS || sending}>
                <Paperclip size={16} /> בחירת קבצים
              </button>
              <span className="feedback-drop-hint">
                <span className="feedback-desk-hint">או לגרור לכאן, או להדביק צילום מסך עם <kbd>Ctrl</kbd>+<kbd>V</kbd><br /></span>
                <span className="nowrap">תמונה, PDF, Word או Excel</span> · <span className="nowrap">עד {MAX_ATTACHMENTS} קבצים</span> · <span className="nowrap">עד 10MB לקובץ</span>
              </span>
              <input ref={fileInput} type="file" multiple hidden accept={ATTACHMENT_ACCEPT} aria-label="בחירת קבצים לצירוף"
                onChange={(e) => { addFiles(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
            </div>
            {files.length > 0 && (
              <ul className="feedback-files">
                {files.map((f, i) => {
                  const img = previewOf(f);
                  return (
                    <li key={`${f.name}-${i}`} className="feedback-file">
                      {img ? <img src={img} alt="" /> : <span className="feedback-file-icon"><FileText size={20} /></span>}
                      <span className="feedback-file-name" title={f.name}>{f.name}</span>
                      <span className="feedback-file-size">{fmtBytes(f.size)}</span>
                      <button type="button" className="feedback-file-remove" onClick={() => removeFile(f)}
                        aria-label={`הסרת ${f.name}`} disabled={sending}><X size={15} /></button>
                    </li>
                  );
                })}
              </ul>
            )}
            {fileError && <div className="feedback-file-error" role="alert">{fileError}</div>}
          </div>

          <div className="feedback-row">
            <label className="feedback-field">
              <span>באיזה עמוד?</span>
              <input value={page} onChange={(e) => setPage(e.target.value)} placeholder="לדוגמה: תשלומים" />
            </label>
            <label className="feedback-field">
              <span>שם המדווח</span>
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder="שם" />
            </label>
          </div>

          {error && (
            <div className="feedback-error" role="alert">
              {error}{" "}
              {uploadFailed && (
                <button type="button" className="feedback-link-btn" onClick={() => submit(false)} disabled={sending}>
                  לשלוח בלי הקבצים
                </button>
              )}{" "}
              {payload.title && payload.description && (
                <a href={buildMailtoLink(payload)}>שליחה דרך תוכנת המייל</a>
              )}
            </div>
          )}

          <button type="submit" className="feedback-btn feedback-submit" disabled={sending}>
            <Send size={18} />
            {stage === "upload" ? "מעלה קבצים..." : sending ? "שולח..." : "שליחת הפנייה"}
          </button>

          <p className="feedback-alt">
            <Mail size={14} /> אפשר גם לכתוב ישירות ל־<a href={`mailto:${FEEDBACK_EMAIL}`}>{FEEDBACK_EMAIL}</a>
          </p>
        </form>
      </div>
    </div>
  );
}
