import { useId, useState } from 'react'
import { supabase } from '../lib/supabase.ts'
import { SIGN_OUT_FAILED } from './signInError.ts'
import './auth.css'

interface AccountBarProps {
  email: string | undefined
}

export function AccountBar({ email }: AccountBarProps) {
  const errorId = useId()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSignOut() {
    if (pending) return
    setPending(true)
    setError(null)
    // 'local' signs out this browser only, not every device. supabase-js
    // keeps the session when the sign-out request fails (offline, 5xx), so
    // without a message the tap would look like it did nothing.
    let failed: boolean
    try {
      const { error: signOutError } = await supabase.auth.signOut({
        scope: 'local',
      })
      failed = signOutError !== null
    } catch {
      failed = true
    }
    // On success onAuthStateChange swaps this out; on failure allow a retry.
    if (failed) {
      setError(SIGN_OUT_FAILED)
      setPending(false)
    }
  }

  return (
    <div className="account-bar">
      <p className="account-email">{email}</p>
      <button
        type="button"
        className="button button-secondary"
        aria-disabled={pending}
        aria-describedby={error ? errorId : undefined}
        onClick={() => void handleSignOut()}
      >
        Sign out
      </button>
      {/* Always rendered so screen readers announce the text when it
          appears; takes no room while empty. */}
      <p id={errorId} className="form-error account-error" role="alert">
        {error}
      </p>
    </div>
  )
}
