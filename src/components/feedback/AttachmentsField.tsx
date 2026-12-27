import { useRef, useState } from 'react';
import { FileText, Paperclip, X } from 'lucide-react';
import { ATTACHMENT_ACCEPT, fmtBytes, MAX_ATTACHMENTS } from '../../api/feedbackApi';
import type { Attachments } from '../../hooks/useAttachments';

/** Choosing files, or dragging them here, and the list of the files that were chosen. */
export function AttachmentsField({ attachments, disabled }: { attachments: Attachments; disabled: boolean }) {
  const { files, error, previewOf, add, remove } = attachments;
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  return (
    <div className="feedback-field">
      <span>צירוף קבצים <small>(לא חובה)</small></span>
      <div
        className={`feedback-drop${dragging ? ' dragging' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); add(Array.from(e.dataTransfer.files)); }}
      >
        <button
          type="button"
          className="feedback-btn secondary feedback-attach-btn"
          onClick={() => input.current?.click()}
          disabled={files.length >= MAX_ATTACHMENTS || disabled}
        >
          <Paperclip size={16} /> בחירת קבצים
        </button>
        <span className="feedback-drop-hint">
          <span className="feedback-desk-hint">או לגרור לכאן, או להדביק צילום מסך עם <kbd>Ctrl</kbd>+<kbd>V</kbd><br /></span>
          <span className="nowrap">תמונה, PDF, Word או Excel</span> · <span className="nowrap">עד {MAX_ATTACHMENTS} קבצים</span> · <span className="nowrap">עד 10MB לקובץ</span>
        </span>
        <input
          ref={input}
          type="file"
          multiple
          hidden
          accept={ATTACHMENT_ACCEPT}
          aria-label="בחירת קבצים לצירוף"
          // emptied after every choice, so the same file can be chosen again
          onChange={(e) => { add(Array.from(e.target.files ?? [])); e.target.value = ''; }}
        />
      </div>

      {files.length > 0 && (
        <ul className="feedback-files">
          {files.map((file, i) => {
            const preview = previewOf(file);
            return (
              <li key={`${file.name}-${i}`} className="feedback-file">
                {preview
                  ? <img src={preview} alt="" />
                  : <span className="feedback-file-icon"><FileText size={20} /></span>}
                <span className="feedback-file-name" title={file.name}>{file.name}</span>
                <span className="feedback-file-size">{fmtBytes(file.size)}</span>
                <button
                  type="button"
                  className="feedback-file-remove"
                  onClick={() => remove(file)}
                  aria-label={`הסרת ${file.name}`}
                  disabled={disabled}
                >
                  <X size={15} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {error && <div className="feedback-file-error" role="alert">{error}</div>}
    </div>
  );
}
