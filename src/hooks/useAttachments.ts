import { useEffect, useRef, useState, type ClipboardEvent } from 'react';
import { attachmentProblem, MAX_ATTACHMENTS } from '../api/feedbackApi';

/** The files attached to a feedback message: chosen, dragged or pasted. `onChange` runs when the list changes. */
export function useAttachments(onChange: () => void) {
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState('');
  const previews = useRef(new Map<File, string>());

  // the browser keeps an image in memory until its preview address is released
  useEffect(() => {
    const addresses = previews.current;
    return () => addresses.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  function previewOf(file: File): string {
    if (!file.type.startsWith('image/')) return '';
    const saved = previews.current.get(file);
    if (saved) return saved;
    const url = URL.createObjectURL(file);
    previews.current.set(file, url);
    return url;
  }

  function add(added: File[]) {
    const problems: string[] = [];
    const next = [...files];
    for (const file of added) {
      const problem = attachmentProblem(file);
      if (problem) {
        problems.push(problem);
        continue;
      }
      if (next.length >= MAX_ATTACHMENTS) {
        problems.push(`אפשר לצרף עד ${MAX_ATTACHMENTS} קבצים`);
        break;
      }
      next.push(file);
    }
    setFiles(next);
    setError(problems.join(' · '));
    onChange();
  }

  function remove(file: File) {
    const url = previews.current.get(file);
    if (url) URL.revokeObjectURL(url);
    previews.current.delete(file);
    setFiles((list) => list.filter((f) => f !== file));
    setError('');
    onChange();
  }

  function clear() {
    previews.current.forEach((url) => URL.revokeObjectURL(url));
    previews.current.clear();
    setFiles([]);
    setError('');
  }

  /** A screenshot pasted with Ctrl+V anywhere in the form */
  function paste(e: ClipboardEvent) {
    const pasted = Array.from(e.clipboardData?.files ?? []);
    if (pasted.length === 0) return;
    e.preventDefault();
    add(pasted.map((file, i) => withClearName(file, pasted.length > 1 ? `-${i + 1}` : '')));
  }

  return { files, error, previewOf, add, remove, clear, paste };
}

export type Attachments = ReturnType<typeof useAttachments>;

/** Browsers call every pasted screenshot "image.png", so it gets a name with the time. */
function withClearName(file: File, suffix: string): File {
  if (file.name && file.name !== 'image.png') return file;
  const now = new Date();
  const time = [now.getHours(), now.getMinutes(), now.getSeconds()].map((n) => String(n).padStart(2, '0')).join('-');
  const extension = (file.type.split('/')[1] || 'png').replace('jpeg', 'jpg');
  return new File([file], `צילום מסך ${time}${suffix}.${extension}`, { type: file.type });
}
