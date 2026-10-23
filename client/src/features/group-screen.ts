import type { Session } from '../auth/session';
import type { GroupSummary } from '../api/groups';

export type GroupScreenState =
  | { status: 'loading' | 'session-error' | 'signed-out' }
  | { status: 'groups-loading' | 'groups-error'; session: Session }
  | { status: 'ready'; session: Session; groups: GroupSummary[] };

export async function readGroupScreen(deps: {
  getSession: () => Promise<Session | null>;
  listGroups: () => Promise<GroupSummary[]>;
}): Promise<GroupScreenState> {
  let session: Session | null;
  try { session = await deps.getSession(); }
  catch { return { status: 'session-error' }; }
  if (!session) return { status: 'signed-out' };
  try {
    return { status: 'ready', session, groups: await deps.listGroups() };
  } catch {
    // A rejected refresh may clear the session. Network/server errors must not
    // be interpreted as logout, including when storage cannot be read again.
    try {
      const latest = await deps.getSession();
      if (!latest) return { status: 'signed-out' };
      session = latest;
    } catch { /* Retain the session already read successfully. */ }
    return { status: 'groups-error', session };
  }
}
