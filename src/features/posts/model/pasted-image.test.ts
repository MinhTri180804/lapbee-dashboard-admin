import { readPastedSrc } from './pasted-image';

function bytesOf(blob: Blob): Promise<Uint8Array> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve(new Uint8Array(reader.result as ArrayBuffer));
    };
    reader.readAsArrayBuffer(blob);
  });
}

describe('readPastedSrc', () => {
  it('decodes a base64 data image into a file', async () => {
    const got = readPastedSrc('data:image/png;base64,iVBORw0KGgo=');
    expect(got.kind).toBe('file');
    if (got.kind !== 'file') return;
    expect(got.file.type).toBe('image/png');
    expect(got.file.name).toMatch(/^anh-dan-\d{14}\.png$/);
    const bytes = await bytesOf(got.file);
    expect(Array.from(bytes.slice(0, 4))).toEqual([0x89, 0x50, 0x4e, 0x47]);
  });

  it('decodes a percent-encoded data image', async () => {
    const got = readPastedSrc('data:image/svg+xml,%3Csvg%2F%3E');
    expect(got.kind).toBe('file');
    if (got.kind !== 'file') return;
    expect(got.file.type).toBe('image/svg+xml');
    expect(got.file.name).toMatch(/\.svg$/);
    expect(new TextDecoder().decode(await bytesOf(got.file))).toBe('<svg/>');
  });

  it('gives up on data that is not an image or is broken', () => {
    expect(readPastedSrc('data:text/html,<b>x</b>').kind).toBe('unreachable');
    expect(readPastedSrc('data:image/png;base64,***').kind).toBe('unreachable');
  });

  it('asks the server for an https image', () => {
    expect(readPastedSrc(' https://cdn.example.com/a/b.jpg?w=800 ')).toEqual({
      kind: 'remote',
      url: 'https://cdn.example.com/a/b.jpg?w=800',
    });
  });

  it('asks for an http image over https (the server only fetches https)', () => {
    expect(readPastedSrc('http://example.com/a.png')).toEqual({
      kind: 'remote',
      url: 'https://example.com/a.png',
    });
  });

  it('cannot reach a local file, a blob of another page or a missing src', () => {
    expect(readPastedSrc('file:///C:/Users/a/AppData/image001.png').kind).toBe('unreachable');
    expect(readPastedSrc('blob:https://docs.example.com/123').kind).toBe('unreachable');
    expect(readPastedSrc('/relative/a.png').kind).toBe('unreachable');
    expect(readPastedSrc('').kind).toBe('unreachable');
    expect(readPastedSrc(null).kind).toBe('unreachable');
  });
});
