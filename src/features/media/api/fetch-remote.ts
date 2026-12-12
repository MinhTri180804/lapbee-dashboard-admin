import axios, { type AxiosError } from 'axios';
import { http } from '@/shared/api/client';
import { isProblem, NetworkError, UnexpectedError } from '@/shared/api/errors';
import { imageNameFromUrl } from '@/shared/lib/image-name';

/** Above the server's own 10 s limit, with room for a fetch waiting its turn there. Per call. */
const TIMEOUT_MS = 25_000;

/** 429 (`RATE_LIMITED`: the user's quota, or the server's fetch queue full): wait and try again. */
const MAX_RETRIES = 3;
const DEFAULT_WAIT_S = 5;
const MAX_WAIT_S = 60;

const NOT_OFFERED = 'Máy chủ chưa hỗ trợ lấy ảnh từ link ngoài. Hãy tải ảnh về máy rồi tải lên.';
const OFFLINE = 'Không kết nối được máy chủ để lấy ảnh. Hãy thử lại.';
const FAILED = 'Không lấy được ảnh từ link này. Hãy tải ảnh về máy rồi tải lên.';

export type FetchRemoteOptions = {
  /**
   * Seconds left before a 429 is tried again, every second down to 1, then 0 as it is sent again.
   */
  onWait?: (seconds: number) => void;
  /** Aborted (the block was removed, the editor closed): the fetch ends with `null`. */
  signal?: AbortSignal;
};

function message(e: unknown): string {
  if (isProblem(e)) {
    if (e.status === 404) return NOT_OFFERED;
    return e.detail !== '' ? e.detail : FAILED;
  }
  if (e instanceof UnexpectedError && e.status === 404) return NOT_OFFERED;
  if (e instanceof NetworkError) return OFFLINE;
  return FAILED;
}

/** Seconds to wait before trying a 429 again; null for any other failure (not retried). */
function retryAfterSeconds(e: unknown): number | null {
  if (!isProblem(e) || e.status !== 429) return null;
  const cause = e.cause as AxiosError | undefined;
  const n = Number(cause?.response?.headers['retry-after']);
  return Number.isInteger(n) && n > 0 ? Math.min(n, MAX_WAIT_S) : DEFAULT_WAIT_S;
}

/** One second, or false when aborted meanwhile. */
function tick(signal: AbortSignal | undefined): Promise<boolean> {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve(false);
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      resolve(false);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve(true);
    }, 1000);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

async function fetchOne(url: string, opts: FetchRemoteOptions): Promise<File | string | null> {
  const { onWait, signal } = opts;
  for (let attempt = 0; ; attempt += 1) {
    if (signal?.aborted) return null;
    try {
      const res = await http.post<Blob>(
        '/media/fetch-remote',
        { url },
        {
          responseType: 'blob',
          timeout: TIMEOUT_MS,
          headers: { Accept: 'image/*' },
          ...(signal ? { signal } : {}),
        },
      );
      const type = res.data.type || String(res.headers['content-type'] ?? '');
      return new File([res.data], imageNameFromUrl(url, type), { type });
    } catch (e) {
      if (signal?.aborted || axios.isCancel(e)) return null;
      const wait = retryAfterSeconds(e);
      if (wait === null || attempt === MAX_RETRIES) return message(e);
      for (let left = wait; left > 0; left -= 1) {
        onWait?.(left);
        if (!(await tick(signal))) return null;
      }
      onWait?.(0);
    }
  }
}

/**
 * One fetch at a time: a pasted article asks for all its images at once, the server is small. A
 * 429 waits here, in its turn, so the next images are not sent meanwhile and keep their order.
 */
let queue: Promise<unknown> = Promise.resolve();

/**
 * An image on another site, through the server (`POST /media/fetch-remote`): the file (not saved
 * anywhere yet), a message to show, or `null` when `signal` aborted it. Calls run one after
 * another, in the order made.
 */
export function fetchRemoteImage(
  url: string,
  opts: FetchRemoteOptions = {},
): Promise<File | string | null> {
  const run = queue.then(() => fetchOne(url, opts));
  queue = run;
  return run;
}
