import { useEffect, useRef, type ReactElement } from 'react';
import { useBlocker } from 'react-router';
import { ConfirmDialog } from '@/shared/ui';

/**
 * Asks before leaving the current page while `isDirty` (P2-4). Only a change of pathname is
 * blocked, so switching tabs via the query string stays free (P2-3). Render the returned dialog.
 *
 * While `hold` (a write is running), leaving is refused without the dialog: `onHeld` tells why.
 */
export function useUnsavedGuard(
  isDirty: boolean,
  { hold = false, onHeld }: { hold?: boolean; onHeld?: () => void } = {},
): ReactElement {
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      (isDirty || hold) && currentLocation.pathname !== nextLocation.pathname,
  );
  const onHeldRef = useRef(onHeld);
  useEffect(() => {
    onHeldRef.current = onHeld;
  });
  useEffect(() => {
    if (!hold || blocker.state !== 'blocked') return;
    blocker.reset();
    onHeldRef.current?.();
  }, [hold, blocker]);
  return (
    <ConfirmDialog
      open={blocker.state === 'blocked' && !hold}
      title="Bỏ thay đổi chưa lưu?"
      body="Những gì bạn vừa gõ sẽ không được lưu."
      cancelLabel="Ở lại"
      confirmLabel="Bỏ thay đổi"
      tone="danger"
      onCancel={() => {
        if (blocker.state === 'blocked') blocker.reset();
      }}
      onConfirm={() => {
        if (blocker.state === 'blocked') blocker.proceed();
      }}
    />
  );
}
