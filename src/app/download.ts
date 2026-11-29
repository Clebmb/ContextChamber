/**
 * download — hand a string to the browser as a file.
 *
 * The case file is generated in memory and never touches the network, so this is
 * the only exit the app has: a Blob, an anchor, a click. The object URL is
 * revoked a second later; a large run should not sit in memory for the tab's
 * lifetime.
 */

export function downloadText(filename: string, text: string, type: string): void {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** A filename-safe stamp: 2026-11-29-01-20. */
export function fileStamp(at: number = Date.now()): string {
  return new Date(at)
    .toISOString()
    .slice(0, 16)
    .replace(/[:T]/g, '-');
}
