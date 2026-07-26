/**
 * Clipboard writes, shared by the per-code-block copy buttons and the
 * "Copy as Markdown" button on a note.
 */

/** Copy text to the clipboard. Rejects if neither path is available. */
export async function copyText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  // Fallback for non-secure contexts (plain http on a LAN address, say), where
  // navigator.clipboard is undefined.
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  document.execCommand("copy");
  document.body.removeChild(ta);
}
