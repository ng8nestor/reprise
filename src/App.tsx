import { lazy, Suspense } from 'react'
import { AccountBar } from './auth/AccountBar.tsx'
import { LoginForm } from './auth/LoginForm.tsx'
import { useAuth } from './auth/useAuth.ts'
import { Wordmark } from './brand/Wordmark.tsx'
import { loadSignedIn } from './signedInChunk.ts'

const SignedIn = lazy(loadSignedIn)

function App() {
  const auth = useAuth()

  // The wordmark renders in every state at the same spot, so loading is
  // just the wordmark on a calm page and the rest appears below it without
  // a jump.
  return (
    <div className="page" aria-busy={auth.status === 'loading'}>
      <header className="page-header">
        <Wordmark />
        {auth.status === 'signedIn' && (
          <AccountBar email={auth.session.user.email} />
        )}
      </header>

      {auth.status === 'signedOut' && (
        <main>
          <LoginForm />
        </main>
      )}

      {auth.status === 'signedIn' && (
        // Nothing while the chunk loads (usually preloaded already); the
        // header stays put.
        <Suspense fallback={null}>
          <SignedIn />
        </Suspense>
      )}
    </div>
  )
}

export default App
