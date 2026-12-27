import { useState } from 'react';

/** Copies text to the clipboard, and remembers for 2 seconds which field was copied (to show "copied"). */
export function useCopy() {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  function copy(text: string, key: string) {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  }

  return { copiedKey, copy };
}
