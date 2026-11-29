// The signed-in screens (Home, Capture, Review, Browse, and the zod checks
// they use) are one lazily loaded chunk. One chunk, not one per screen, so
// moving between screens on a phone never waits on the network.
//
// The browser caches the module after the first call, so calling this
// early is free: LoginForm calls it when I focus a field, and the
// chunk is usually there before the sign-in request returns.
export const loadSignedIn = () => import('./SignedIn.tsx')

export function preloadSignedIn(): void {
  // If this fails, React.lazy imports again when the screen renders; if
  // that fails too, the error boundary shows ErrorFallback ("Reload").
  loadSignedIn().catch(() => {})
}
