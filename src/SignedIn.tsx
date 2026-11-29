import { useState } from 'react'
import { BrowseHighlights } from './browse/BrowseHighlights.tsx'
import { CaptureFlow } from './capture/CaptureFlow.tsx'
import { SentryTestNotice } from './errors/SentryTestNotice.tsx'
import { Home } from './Home.tsx'
import { DailyReview } from './review/DailyReview.tsx'

type Screen = 'home' | 'returnedHome' | 'capture' | 'review' | 'browse'

// Everything behind sign-in, loaded as its own chunk (see signedInChunk.ts),
// so the sign-in screen doesn't download it.
//
// Lives only while signed in, so signing out (or a session expiring
// mid-capture) always starts the next session from home.
export default function SignedIn() {
  const [screen, setScreen] = useState<Screen>('home')
  const toHome = () => setScreen('returnedHome')

  return (
    <main>
      <SentryTestNotice />
      {screen === 'capture' && <CaptureFlow onExit={toHome} />}
      {screen === 'review' && <DailyReview onExit={toHome} />}
      {screen === 'browse' && (
        <BrowseHighlights
          onCapture={() => setScreen('capture')}
          onExit={toHome}
        />
      )}
      {(screen === 'home' || screen === 'returnedHome') && (
        <Home
          onCapture={() => setScreen('capture')}
          onReview={() => setScreen('review')}
          onBrowse={() => setScreen('browse')}
          focusOnMount={screen === 'returnedHome'}
        />
      )}
    </main>
  )
}
