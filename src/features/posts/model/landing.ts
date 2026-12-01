/** Host of the landing site for the slug prefix and Google preview (P4b-5, D6); `lapbee.vn` when unset. */
export function landingHost(): string {
  const url = import.meta.env.VITE_LANDING_URL ?? '';
  try {
    return url ? new URL(url).hostname : 'lapbee.vn';
  } catch {
    return 'lapbee.vn';
  }
}
