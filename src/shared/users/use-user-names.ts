import { useQuery } from '@tanstack/react-query';
import { useCan } from '@/shared/auth/permissions';
import { usersRepo } from './users-repo';

const FIVE_MINUTES = 5 * 60 * 1000;

export type UserOption = { id: string; name: string };

/** Users-scoped, so site reloads (which invalidate `['site']`) do not refetch it. */
export const userNamesKey = ['users', 'names'] as const;

const toNames = (users: UserOption[]) => new Map(users.map((u) => [u.id, u.name]));
const toOptions = (users: UserOption[]) =>
  [...users].sort((a, b) => a.name.localeCompare(b.name, 'vi'));

/** One cached list; `useUserNames` and `useUserOptions` derive their views with `select`. */
function useUserList<T>(select: (users: UserOption[]) => T): T | undefined {
  const canRead = useCan('user.read');
  const { data } = useQuery({
    queryKey: userNamesKey,
    queryFn: async () =>
      (await usersRepo.list()).items.map((u): UserOption => ({ id: u.id, name: u.name })),
    enabled: canRead,
    staleTime: FIVE_MINUTES,
    select,
  });
  return data;
}

/** Map of user id to display name; stays empty unless the viewer has `user.read`. */
export function useUserNames(): Map<string, string> {
  return useUserList(toNames) ?? new Map<string, string>();
}

/** Users sorted by name for pickers; `null` while unavailable (no `user.read`, or not loaded). */
export function useUserOptions(): UserOption[] | null {
  return useUserList(toOptions) ?? null;
}
