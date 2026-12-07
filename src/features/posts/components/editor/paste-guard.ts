/**
 * Word, Excel and other office apps copy a picture of the selection next to its text. Editor.js
 * sends any paste that holds a file to the file tools only (the image block, which takes pasted
 * images), so the text would be lost and the picture would open the image editor. This guard sits
 * before Editor.js and, when the HTML carries real text, keeps only the text.
 */

/** Whether pasted HTML holds text, not just an image (as "Copy image" in a browser gives). */
export function htmlHasText(html: string): boolean {
  if (html === '') return false;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('style, script, head').forEach((el) => {
    el.remove();
  });
  return doc.body.textContent.trim() !== '';
}

const TEXT_TYPES = ['text/html', 'text/plain'];

function isTextField(el: EventTarget | null): boolean {
  return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement;
}

function guardTextPaste(event: ClipboardEvent): void {
  const data = event.clipboardData;
  if (!data?.types.includes('Files')) return;
  if (!htmlHasText(data.getData('text/html'))) return;
  // Editor.js must not see the file.
  event.stopPropagation();
  // A text field (the code block) pastes plain text by itself.
  if (isTextField(event.target)) return;
  event.preventDefault();
  const text = new DataTransfer();
  for (const type of TEXT_TYPES) {
    const value = data.getData(type);
    if (value !== '') text.setData(type, value);
  }
  event.target?.dispatchEvent(
    new ClipboardEvent('paste', { clipboardData: text, bubbles: true, cancelable: true }),
  );
}

/** Installs the guard on Editor.js's holder (capture phase, ahead of its own listener). */
export function installPasteGuard(holder: HTMLElement): () => void {
  holder.addEventListener('paste', guardTextPaste, true);
  return () => {
    holder.removeEventListener('paste', guardTextPaste, true);
  };
}
