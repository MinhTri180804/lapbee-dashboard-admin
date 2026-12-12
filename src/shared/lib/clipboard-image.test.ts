import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CLIPBOARD_DENIED,
  CLIPBOARD_NO_IMAGE,
  CLIPBOARD_UNAVAILABLE,
  imageFromPaste,
  readClipboardImage,
} from './clipboard-image';

const NAME = /^anh-dan-\d{14}\.png$/;

function setClipboard(value: unknown) {
  Object.defineProperty(navigator, 'clipboard', { value, configurable: true });
}

function item(types: string[], blob = new Blob(['x'], { type: types[0] ?? '' })) {
  return { types, getType: vi.fn(() => Promise.resolve(blob)) };
}

describe('readClipboardImage', () => {
  afterEach(() => {
    setClipboard(undefined);
  });

  it('gives the first image as a dated file', async () => {
    setClipboard({ read: () => Promise.resolve([item(['text/plain']), item(['image/png'])]) });
    const file = await readClipboardImage();
    expect(file).toBeInstanceOf(File);
    expect((file as File).name).toMatch(NAME);
    expect((file as File).type).toBe('image/png');
  });

  it('says so when the clipboard holds no image', async () => {
    setClipboard({ read: () => Promise.resolve([item(['text/plain'])]) });
    expect(await readClipboardImage()).toBe(CLIPBOARD_NO_IMAGE);
  });

  it('says so when reading is refused', async () => {
    setClipboard({ read: () => Promise.reject(new DOMException('no', 'NotAllowedError')) });
    expect(await readClipboardImage()).toBe(CLIPBOARD_DENIED);
  });

  it('points to Ctrl/⌘+V where the Clipboard API is missing (plain http)', async () => {
    setClipboard(undefined);
    expect(await readClipboardImage()).toBe(CLIPBOARD_UNAVAILABLE);
  });
});

describe('imageFromPaste', () => {
  it('takes the pasted image file', () => {
    const file = new File(['x'], 'image.png', { type: 'image/png' });
    const data = {
      items: [
        { kind: 'string', type: 'text/html', getAsFile: () => null },
        { kind: 'file', type: 'image/png', getAsFile: () => file },
      ],
    } as unknown as DataTransfer;
    const got = imageFromPaste(data);
    expect(got?.name).toMatch(NAME);
    expect(got?.type).toBe('image/png');
  });

  it('ignores a paste without an image', () => {
    const data = {
      items: [{ kind: 'string', type: 'text/plain', getAsFile: () => null }],
    } as unknown as DataTransfer;
    expect(imageFromPaste(data)).toBeNull();
    expect(imageFromPaste(null)).toBeNull();
  });
});
