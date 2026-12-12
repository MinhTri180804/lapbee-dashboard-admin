import axios, { type AxiosInstance, type AxiosResponse } from 'axios';
import { sessionStore } from '@/shared/auth/session-store';
import { isProblem, toAppError } from '../errors';
import { emit } from '../events';
import { waitForReauth } from '../reauth-coordinator';
import { CSRF_HEADER, refreshCsrfToken } from './csrf';

/**
 * Response error interceptor (spec §4.4), in order:
 * 1. map the failure to an AppError (a problem+json body read as a Blob, for a request made with
 *    `responseType: 'blob'`, is parsed first);
 * 2. `403 CSRF_FAILED` (first time only, signed in with a token): refresh the token, resend
 *    once; with no session (e.g. on login) there is nothing to refresh, so it just rejects;
 * 3. `403 REAUTH_REQUIRED` (first time only): wait for the shared step-up prompt, resend once;
 *    a cancelled prompt rejects with `ReauthCancelledError`;
 * 4. `401 UNAUTHENTICATED`: emit `session:expired` unless `lbSkipSessionExpired`;
 * 5. reject with the AppError.
 */
function hasSession(): boolean {
  const { status, csrfToken } = sessionStore.get();
  return status === 'authenticated' && csrfToken !== null;
}

/** Through FileReader: older engines (and jsdom) have no `Blob.text()`. */
function blobText(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve(typeof reader.result === 'string' ? reader.result : '');
    };
    reader.onerror = () => {
      reject(reader.error ?? new Error('FileReader failed'));
    };
    reader.readAsText(blob);
  });
}

/** A `responseType: 'blob'` request gets its problem+json error as a Blob too: parse it. */
async function readBlobBody(error: unknown): Promise<void> {
  if (!axios.isAxiosError(error) || !error.response) return;
  const { data } = error.response as { data: unknown };
  if (!(data instanceof Blob) || !/json/i.test(data.type)) return;
  try {
    error.response.data = JSON.parse(await blobText(data)) as unknown;
  } catch {
    // Not JSON after all: left as it is, it maps to UnexpectedError.
  }
}

export function createErrorHandler(instance: AxiosInstance) {
  return async function handleResponseError(error: unknown): Promise<AxiosResponse> {
    // Aborted requests (e.g. TanStack Query cancellation) pass through untouched.
    if (axios.isCancel(error)) throw error;

    await readBlobBody(error);
    const appError = toAppError(error);
    const config = axios.isAxiosError(error) ? error.config : undefined;

    if (config && isProblem(appError, 'CSRF_FAILED') && !config.lbRetriedCsrf && hasSession()) {
      const token = await refreshCsrfToken(instance);
      config.lbRetriedCsrf = true;
      config.headers.set(CSRF_HEADER, token);
      return instance.request(config);
    }

    if (config && isProblem(appError, 'REAUTH_REQUIRED') && !config.lbRetriedReauth) {
      // Shared prompt; rejects with ReauthCancelledError when the user cancels.
      await waitForReauth();
      config.lbRetriedReauth = true;
      // The CSRF header is re-read from the store by the request interceptor.
      return instance.request(config);
    }

    if (
      isProblem(appError, 'UNAUTHENTICATED') &&
      appError.status === 401 &&
      !config?.lbSkipSessionExpired
    ) {
      emit('session:expired');
    }

    throw appError;
  };
}
