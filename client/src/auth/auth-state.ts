type AuthStateListener = (authenticated: boolean) => void;

const listeners = new Set<AuthStateListener>();

export function subscribeAuthState(listener: AuthStateListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function publishAuthState(authenticated: boolean): void {
  for (const listener of listeners) listener(authenticated);
}
