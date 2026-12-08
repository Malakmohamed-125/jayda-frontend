/**
 * Decouples the API client from the auth layer (avoids a circular dependency):
 * the client publishes, the auth provider subscribes.
 */
type Listener = () => void;
const listeners = new Set<Listener>();

export const sessionEvents = {
  onUnauthenticated(listener: Listener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  emitUnauthenticated(): void {
    listeners.forEach((listener) => {
      listener();
    });
  },
};
