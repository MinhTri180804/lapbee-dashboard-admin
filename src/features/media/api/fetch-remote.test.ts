import { http as mock, HttpResponse } from 'msw';
import { server } from '@/test/msw/server';
import { problem } from '@/test/msw/problem';
import { fetchRemoteImage } from './fetch-remote';

const URL_ = 'http://localhost/admin/v1/media/fetch-remote';
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function bytesOf(blob: Blob): Promise<Uint8Array> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve(new Uint8Array(reader.result as ArrayBuffer));
    };
    reader.readAsArrayBuffer(blob);
  });
}

describe('fetchRemoteImage', () => {
  it('posts the url and gives back the image as a named file', async () => {
    let body: unknown;
    server.use(
      mock.post(URL_, async ({ request }) => {
        body = await request.json();
        return new HttpResponse(PNG, { headers: { 'Content-Type': 'image/png' } });
      }),
    );
    const got = await fetchRemoteImage('https://cdn.example.com/a/hoa.jpg');
    expect(body).toEqual({ url: 'https://cdn.example.com/a/hoa.jpg' });
    expect(got).toBeInstanceOf(File);
    const file = got as File;
    expect(file.type).toBe('image/png');
    expect(file.name).toBe('hoa.png');
    expect(await bytesOf(file)).toEqual(PNG);
  });

  it("gives the server's message for a refused address", async () => {
    server.use(
      mock.post(URL_, () =>
        problem(422, 'MEDIA_REMOTE_BLOCKED', { detail: 'Không được tải ảnh từ địa chỉ này.' }),
      ),
    );
    expect(await fetchRemoteImage('https://127.0.0.1/a.png')).toBe(
      'Không được tải ảnh từ địa chỉ này.',
    );
  });

  it('says so when the server does not offer the route yet', async () => {
    server.use(mock.post(URL_, () => problem(404, 'NOT_FOUND')));
    expect(await fetchRemoteImage('https://x.com/a.png')).toMatch(/chưa hỗ trợ lấy ảnh/);
  });

  it('gives a message when the network fails', async () => {
    server.use(mock.post(URL_, () => HttpResponse.error()));
    expect(await fetchRemoteImage('https://x.com/a.png')).toMatch(/Không kết nối được/);
  });

  it('fetches one image at a time, in the order asked', async () => {
    const order: string[] = [];
    let running = 0;
    let most = 0;
    server.use(
      mock.post(URL_, async ({ request }) => {
        const { url } = (await request.json()) as { url: string };
        running += 1;
        most = Math.max(most, running);
        await new Promise((r) => setTimeout(r, 5));
        order.push(url);
        running -= 1;
        return new HttpResponse(PNG, { headers: { 'Content-Type': 'image/png' } });
      }),
    );
    await Promise.all([
      fetchRemoteImage('https://x.com/1.png'),
      fetchRemoteImage('https://x.com/2.png'),
      fetchRemoteImage('https://x.com/3.png'),
    ]);
    expect(most).toBe(1);
    expect(order).toEqual(['https://x.com/1.png', 'https://x.com/2.png', 'https://x.com/3.png']);
  });

  describe('429: waits for Retry-After, then tries again', () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    /** Lets the mocked network answer without moving the clock. */
    async function flush() {
      for (let i = 0; i < 30; i += 1) await vi.advanceTimersByTimeAsync(0);
    }

    const busy = (retryAfter?: string) =>
      new HttpResponse(
        JSON.stringify({
          type: 'about:blank',
          title: 'Too Many Requests',
          status: 429,
          code: 'RATE_LIMITED',
          detail: 'Máy chủ đang tải nhiều ảnh, hãy thử lại sau ít giây.',
        }),
        {
          status: 429,
          headers: {
            'Content-Type': 'application/problem+json',
            ...(retryAfter === undefined ? {} : { 'Retry-After': retryAfter }),
          },
        },
      );
    const ok = () => new HttpResponse(PNG, { headers: { 'Content-Type': 'image/png' } });

    /** Answers in turn with `replies`, recording when each request came. */
    function serve(...replies: (() => Response)[]) {
      const at: number[] = [];
      const urls: string[] = [];
      server.use(
        mock.post(URL_, async ({ request }) => {
          urls.push(((await request.json()) as { url: string }).url);
          at.push(Date.now());
          const reply = replies[Math.min(at.length - 1, replies.length - 1)];
          if (!reply) throw new Error('no reply');
          return reply();
        }),
      );
      return { at, urls };
    }

    it('sends again exactly after Retry-After and gives the file', async () => {
      const { at } = serve(() => busy('3'), ok);
      const onWait = vi.fn();
      const got = fetchRemoteImage('https://x.com/a.png', { onWait });
      await flush();
      expect(at).toHaveLength(1);
      await vi.advanceTimersByTimeAsync(2999);
      expect(at).toHaveLength(1);
      await vi.advanceTimersByTimeAsync(1);
      await flush();
      expect(at).toHaveLength(2);
      expect((at[1] ?? 0) - (at[0] ?? 0)).toBe(3000);
      expect(await got).toBeInstanceOf(File);
      expect(onWait.mock.calls.map(([n]) => n as number)).toEqual([3, 2, 1, 0]);
    });

    it.each([
      ['120', 60_000],
      [undefined, 5_000],
      ['abc', 5_000],
      ['0', 5_000],
    ])('waits %s → %i ms', async (header, ms) => {
      const { at } = serve(() => busy(header), ok);
      const got = fetchRemoteImage('https://x.com/a.png');
      await flush();
      await vi.advanceTimersByTimeAsync(ms - 1);
      expect(at).toHaveLength(1);
      await vi.advanceTimersByTimeAsync(1);
      await flush();
      expect(at).toHaveLength(2);
      expect(await got).toBeInstanceOf(File);
    });

    it('gives up after 3 retries with the last detail', async () => {
      const { at } = serve(() => busy('1'));
      const got = fetchRemoteImage('https://x.com/a.png');
      for (let i = 0; i < 6; i += 1) {
        await flush();
        await vi.advanceTimersByTimeAsync(1000);
      }
      expect(await got).toBe('Máy chủ đang tải nhiều ảnh, hãy thử lại sau ít giây.');
      expect(at).toHaveLength(4);
    });

    it.each([
      [400, 'VALIDATION_FAILED'],
      [413, 'MEDIA_TOO_LARGE'],
      [415, 'MEDIA_UNSUPPORTED_TYPE'],
      [422, 'MEDIA_REMOTE_BLOCKED'],
      [502, 'MEDIA_REMOTE_FAILED'],
    ])('does not retry %i %s', async (status, code) => {
      const { at } = serve(() => problem(status, code, { detail: `Lỗi ${code}` }));
      const got = fetchRemoteImage('https://x.com/a.png');
      await flush();
      await vi.advanceTimersByTimeAsync(60_000);
      expect(await got).toBe(`Lỗi ${code}`);
      expect(at).toHaveLength(1);
    });

    it('keeps the next image waiting while one waits for Retry-After', async () => {
      const { urls } = serve(() => busy('2'), ok, ok);
      const done: string[] = [];
      const a = fetchRemoteImage('https://x.com/a.png').then(() => done.push('a'));
      const b = fetchRemoteImage('https://x.com/b.png').then(() => done.push('b'));
      await flush();
      await vi.advanceTimersByTimeAsync(1000);
      expect(urls).toEqual(['https://x.com/a.png']);
      await vi.advanceTimersByTimeAsync(1000);
      await flush();
      await Promise.all([a, b]);
      expect(urls).toEqual(['https://x.com/a.png', 'https://x.com/a.png', 'https://x.com/b.png']);
      expect(done).toEqual(['a', 'b']);
    });

    it('drops a fetch aborted while it waits, and lets the queue go on', async () => {
      const { urls } = serve(() => busy('30'), ok);
      const stop = new AbortController();
      const a = fetchRemoteImage('https://x.com/a.png', { signal: stop.signal });
      const b = fetchRemoteImage('https://x.com/b.png');
      await flush();
      stop.abort();
      await flush();
      expect(await a).toBeNull();
      expect(await b).toBeInstanceOf(File);
      expect(urls).toEqual(['https://x.com/a.png', 'https://x.com/b.png']);
    });

    it('sends nothing for a fetch aborted before its turn', async () => {
      const { urls } = serve(ok);
      const stop = new AbortController();
      stop.abort();
      expect(await fetchRemoteImage('https://x.com/a.png', { signal: stop.signal })).toBeNull();
      expect(urls).toEqual([]);
    });
  });
});
