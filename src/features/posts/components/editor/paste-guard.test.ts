import { afterEach, describe, expect, it, vi } from 'vitest';
import { htmlHasText, installPasteGuard } from './paste-guard';

/** jsdom has neither DataTransfer nor ClipboardEvent: the little the guard uses. */
class FakeTransfer {
  private readonly data = new Map<string, string>();
  get types(): string[] {
    return [...this.data.keys()];
  }
  setData(type: string, value: string) {
    this.data.set(type, value);
  }
  getData(type: string) {
    return this.data.get(type) ?? '';
  }
}
class FakeClipboardEvent extends Event {
  readonly clipboardData: FakeTransfer | null;
  constructor(type: string, init: EventInit & { clipboardData?: FakeTransfer }) {
    super(type, init);
    this.clipboardData = init.clipboardData ?? null;
  }
}
vi.stubGlobal('DataTransfer', FakeTransfer);
vi.stubGlobal('ClipboardEvent', FakeClipboardEvent);

/** A clipboard as Word gives it: a picture of the text next to the text itself. */
function clipboard({ file, html, plain }: { file?: boolean; html?: string; plain?: string }) {
  const t = new FakeTransfer();
  if (html !== undefined) t.setData('text/html', html);
  if (plain !== undefined) t.setData('text/plain', plain);
  return {
    get types() {
      return [...(file ? ['Files'] : []), ...t.types];
    },
    getData: (type: string) => t.getData(type),
  };
}

function pasteOn(target: HTMLElement, data: ReturnType<typeof clipboard>) {
  const event = new FakeClipboardEvent('paste', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'clipboardData', { value: data });
  target.dispatchEvent(event);
  return event;
}

afterEach(() => {
  document.body.replaceChildren();
});

describe('htmlHasText', () => {
  it('tells text apart from a lone image', () => {
    expect(htmlHasText('<p>Xin chào</p>')).toBe(true);
    expect(htmlHasText('<meta charset=\'utf-8\'><img src="https://x/a.png">')).toBe(false);
    expect(htmlHasText('')).toBe(false);
    expect(htmlHasText('<style>p{}</style><p> </p>')).toBe(false);
  });
});

describe('installPasteGuard', () => {
  function setup(child: HTMLElement) {
    const holder = document.createElement('div');
    holder.append(child);
    document.body.append(holder);
    const editorPastes: Event[] = [];
    // Editor.js listens on its holder, in the bubble phase.
    holder.addEventListener('paste', (e) => editorPastes.push(e));
    const remove = installPasteGuard(holder);
    return { holder, editorPastes, remove };
  }

  it('lets an image paste through untouched', () => {
    const p = document.createElement('div');
    p.contentEditable = 'true';
    const { editorPastes } = setup(p);
    const event = pasteOn(p, clipboard({ file: true, html: '<img src="https://x/a.png">' }));
    expect(editorPastes).toEqual([event]);
    expect(event.defaultPrevented).toBe(false);
  });

  it('turns text copied from Word into a text-only paste in a block', () => {
    const p = document.createElement('div');
    p.contentEditable = 'true';
    const { editorPastes } = setup(p);
    const event = pasteOn(
      p,
      clipboard({ file: true, html: '<p>Đoạn văn từ Word</p>', plain: 'Đoạn văn từ Word' }),
    );
    expect(event.defaultPrevented).toBe(true);
    expect(editorPastes).toHaveLength(1);
    const forwarded = editorPastes[0] as FakeClipboardEvent;
    expect(forwarded).not.toBe(event);
    expect(forwarded.clipboardData?.types).toEqual(['text/html', 'text/plain']);
    expect(forwarded.clipboardData?.getData('text/html')).toBe('<p>Đoạn văn từ Word</p>');
  });

  it('leaves such a paste in a text field to the browser', () => {
    const area = document.createElement('textarea');
    const { editorPastes } = setup(area);
    const event = pasteOn(area, clipboard({ file: true, html: '<p>code</p>', plain: 'code' }));
    expect(editorPastes).toEqual([]);
    expect(event.defaultPrevented).toBe(false);
  });

  it('does nothing without a file, and stops after removal', () => {
    const p = document.createElement('div');
    p.contentEditable = 'true';
    const { editorPastes, remove } = setup(p);
    const plain = pasteOn(p, clipboard({ html: '<p>a</p>' }));
    remove();
    const after = pasteOn(p, clipboard({ file: true, html: '<p>b</p>' }));
    expect(editorPastes).toEqual([plain, after]);
  });
});
